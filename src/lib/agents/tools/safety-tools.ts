// ============================================================================
// src/lib/agents/tools/safety-tools.ts
// Tool definitions + implementations for the Safety Intelligence Agent.
// Fetches verified data only — never fabricates marine readings.
// ============================================================================
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  evaluateSeaConditions,
  fetchOpenMeteoReading,
} from "@/lib/services/safety.service";
import type { ListingCategory } from "@/types/database";

export const safetyAgentToolDeclarations = [
  {
    functionDeclarations: [
      {
        name: "get_current_safety_status",
        description:
          "Retrieve the current platform-computed GO/CAUTION/NO-GO safety status for a destination and activity category. Includes database-stored wind, wave, swell readings and source verification.",
        parameters: {
          type: "object" as const,
          properties: {
            destination_id: {
              type: "string" as const,
              description: "Destination UUID",
            },
            category: {
              type: "string" as const,
              enum: ["boat", "beach_hut", "jet_ski", "coastal_gear"],
            },
          },
          required: ["destination_id", "category"],
        },
      },
      {
        name: "fetch_live_marine_conditions",
        description:
          "Fetch live marine weather for an active TideBook destination using only its database-verified coordinates, then evaluate the reading against the selected category's safety thresholds. Missing or stale measurements remain UNAVAILABLE.",
        parameters: {
          type: "object" as const,
          properties: {
            destination_id: {
              type: "string" as const,
              description: "UUID of an active TideBook destination",
            },
            category: {
              type: "string" as const,
              enum: ["boat", "beach_hut", "jet_ski", "coastal_gear"],
              description: "Activity category whose safety thresholds should be applied",
            },
          },
          required: ["destination_id", "category"],
        },
      },
      {
        name: "get_safety_rules",
        description:
          "Retrieve the platform's configured safety thresholds for a category (caution and NO-GO wind, wave, swell limits). Used to explain how safety grades are calculated.",
        parameters: {
          type: "object" as const,
          properties: {
            category: {
              type: "string" as const,
              enum: ["boat", "beach_hut", "jet_ski", "coastal_gear", "all"],
              description: "Activity category",
            },
          },
          required: [],
        },
      },
      {
        name: "get_all_destinations",
        description:
          "List all active destinations with their GPS coordinates, so you can find which destination a user is asking about and get its coordinates for live marine data.",
        parameters: {
          type: "object" as const,
          properties: {},
          required: [],
        },
      },
      {
        name: "get_safety_history",
        description:
          "Retrieve recent safety status history for a destination and category, showing trend over time.",
        parameters: {
          type: "object" as const,
          properties: {
            destination_id: {
              type: "string" as const,
            },
            category: {
              type: "string" as const,
              enum: ["boat", "beach_hut", "jet_ski", "coastal_gear"],
            },
            limit: {
              type: "number" as const,
              description: "Number of recent records (default 5, max 20)",
            },
          },
          required: ["destination_id", "category"],
        },
      },
    ],
  },
];

export async function runSafetyTool(
  toolName: string,
  args: Record<string, unknown>
): Promise<{ result: unknown; error?: string }> {
  const admin = createSupabaseAdminClient();
  if (!admin) return { result: null, error: "Database not configured" };

  try {
    switch (toolName) {
      case "get_current_safety_status": {
        const { data, error } = await admin
          .from("current_safety_statuses")
          .select("*, destination:destinations(name, region, country, latitude, longitude)")
          .eq("destination_id", String(args.destination_id))
          .eq("category", String(args.category))
          .maybeSingle();

        if (error) return { result: null, error: error.message };
        if (!data) {
          return {
            result: {
              status: "UNAVAILABLE",
              explanation: "No safety status recorded for this destination/category.",
              is_live_verified: false,
              retrieved_at: new Date().toISOString(),
            },
          };
        }
        return { result: { ...data, retrieved_at: new Date().toISOString() } };
      }

      case "fetch_live_marine_conditions": {
        const destinationId = String(args.destination_id ?? "");
        const category = String(args.category ?? "") as ListingCategory;
        if (
          !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(destinationId) ||
          !["boat", "beach_hut", "jet_ski", "coastal_gear"].includes(category)
        ) {
          return { result: null, error: "Select an active destination and supported category." };
        }

        const [{ data: destination, error: destinationError }, { data: rules, error: rulesError }] =
          await Promise.all([
            admin
              .from("destinations")
              .select("id,name,region,country,country_code,latitude,longitude,time_zone")
              .eq("id", destinationId)
              .eq("is_active", true)
              .maybeSingle(),
            admin
              .from("safety_rules")
              .select("*")
              .eq("is_active", true)
              .in("category", [category, "all"]),
          ]);
        if (destinationError || rulesError) {
          return { result: null, error: "Could not load verified destination safety settings." };
        }
        if (!destination) {
          return { result: null, error: "Active destination not found." };
        }
        const rule = rules?.find((item) => item.category === category) ?? rules?.find((item) => item.category === "all");
        if (!rule) {
          return {
            result: {
              status: "UNAVAILABLE",
              explanation: "No active safety rule is configured for this activity.",
              is_live_verified: false,
              destination,
            },
          };
        }

        const weather = await fetchOpenMeteoReading(
          Number(destination.latitude),
          Number(destination.longitude)
        );
        if (!weather.reading) {
          return {
            result: {
              status: "UNAVAILABLE",
              explanation: weather.error ?? "Open-Meteo did not return a usable reading.",
              is_live_verified: false,
              destination: {
                id: destination.id,
                name: destination.name,
                region: destination.region,
                country: destination.country,
              },
            },
          };
        }
        const reading = weather.reading;
        const evaluation = evaluateSeaConditions(reading, rule, category);

        return {
          result: {
            status: evaluation.status,
            explanation: evaluation.explanation,
            warnings: evaluation.warnings,
            recommended_action: evaluation.recommendedAction,
            is_live_verified: evaluation.status !== "UNAVAILABLE",
            source: "Open-Meteo Marine API (open-meteo.com)",
            destination,
            wind_knots: reading.windKnots,
            wave_meters: reading.waveMeters,
            swell_meters: reading.swellMeters,
            water_temp_c: reading.waterTempC,
            observed_at: reading.observedAt,
            retrieved_at: new Date().toISOString(),
          },
        };
      }

      case "get_safety_rules": {
        let q = admin.from("safety_rules").select("*").eq("is_active", true);
        if (args.category && args.category !== "all") {
          q = q.or(`category.eq.${args.category},category.eq.all`);
        }
        const { data, error } = await q;
        if (error) return { result: null, error: error.message };
        return { result: { rules: data ?? [] } };
      }

      case "get_all_destinations": {
        const { data, error } = await admin
          .from("destinations")
          .select("id, name, region, country, country_code, locality, admin_area, time_zone, default_currency, latitude, longitude, is_featured")
          .eq("is_active", true)
          .order("name");

        if (error) return { result: null, error: error.message };
        return { result: { destinations: data ?? [] } };
      }

      case "get_safety_history": {
        const requestedLimit = Number(args.limit ?? 5);
        const limit = Number.isFinite(requestedLimit)
          ? Math.max(1, Math.min(20, Math.floor(requestedLimit)))
          : 5;
        const { data, error } = await admin
          .from("safety_statuses")
          .select("status, explanation, wind_knots, wave_meters, swell_meters, source_name, is_live_verified, created_at")
          .eq("destination_id", String(args.destination_id))
          .eq("category", String(args.category))
          .order("created_at", { ascending: false })
          .limit(limit);

        if (error) return { result: null, error: error.message };
        return { result: { history: data ?? [] } };
      }

      default:
        return { result: null, error: `Unknown tool: ${toolName}` };
    }
  } catch (err) {
    return { result: null, error: err instanceof Error ? err.message : "Unknown error" };
  }
}
