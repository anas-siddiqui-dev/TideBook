// ============================================================================
// src/lib/agents/tools/safety-tools.ts
// Tool definitions + implementations for the Safety Intelligence Agent.
// Fetches verified data only — never fabricates marine readings.
// ============================================================================
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { fetchOpenMeteoReading } from "@/lib/services/safety.service";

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
              enum: ["boat", "beach_hut", "jet_ski"],
            },
          },
          required: ["destination_id", "category"],
        },
      },
      {
        name: "fetch_live_marine_conditions",
        description:
          "Fetch live marine weather directly from the Open-Meteo Marine API for a destination's GPS coordinates. Returns real wind speed, wave height, swell height, and water temperature. Data is marked as LIVE and timestamped. Only call when destination coordinates are known.",
        parameters: {
          type: "object" as const,
          properties: {
            latitude: {
              type: "number" as const,
              description: "Decimal latitude of the destination",
            },
            longitude: {
              type: "number" as const,
              description: "Decimal longitude of the destination",
            },
            destination_name: {
              type: "string" as const,
              description: "Human-readable destination name for context",
            },
          },
          required: ["latitude", "longitude"],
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
              enum: ["boat", "beach_hut", "jet_ski", "all"],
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
              enum: ["boat", "beach_hut", "jet_ski"],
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
        const lat = Number(args.latitude);
        const lng = Number(args.longitude);
        if (isNaN(lat) || isNaN(lng)) {
          return { result: null, error: "Invalid coordinates" };
        }

        const weather = await fetchOpenMeteoReading(lat, lng);
        if (!weather.reading) {
          return {
            result: {
              status: "API_ERROR",
              message: weather.error ?? "Open-Meteo Marine API did not return data. Conditions unverified.",
              is_live: false,
            },
          };
        }
        const reading = weather.reading;

        return {
          result: {
            is_live: true,
            source: "Open-Meteo Marine API (open-meteo.com)",
            destination_name: args.destination_name ?? "Unknown",
            latitude: lat,
            longitude: lng,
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
          .select("id, name, region, country, latitude, longitude, is_featured")
          .eq("is_active", true)
          .order("name");

        if (error) return { result: null, error: error.message };
        return { result: { destinations: data ?? [] } };
      }

      case "get_safety_history": {
        const limit = Math.min(20, Number(args.limit ?? 5));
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
