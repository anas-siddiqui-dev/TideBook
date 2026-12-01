// ============================================================================
// src/lib/agents/tools/travel-planner-tools.ts
// Tool definitions + implementations for the Travel Planning Agent.
// All database reads use the server client so RLS is respected.
// ============================================================================
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { Destination, Listing } from "@/types/database";

// ---- Gemini tool declarations ------------------------------------------------

export const travelPlannerToolDeclarations = [
  {
    functionDeclarations: [
      {
        name: "search_destinations",
        description:
          "Search TideBook coastal destinations by name, region, or country. Returns destination IDs, names, regions, coordinates, descriptions, and highlights.",
        parameters: {
          type: "object" as const,
          properties: {
            query: {
              type: "string" as const,
              description: "Free-text search term (destination name, region, or country)",
            },
            country: {
              type: "string" as const,
              description: "Filter by country (e.g. 'United Kingdom', 'Pakistan')",
            },
            featured_only: {
              type: "boolean" as const,
              description: "If true, only return featured destinations",
            },
          },
          required: [],
        },
      },
      {
        name: "search_listings",
        description:
          "Search available listings (boats, beach huts, jet skis) by destination, category, guests, and budget. Returns listing details with pricing, capacity, and current safety status.",
        parameters: {
          type: "object" as const,
          properties: {
            destination_id: {
              type: "string" as const,
              description: "Filter by destination UUID",
            },
            category: {
              type: "string" as const,
              enum: ["boat", "beach_hut", "jet_ski", "all"],
              description: "Type of coastal asset",
            },
            guests: {
              type: "number" as const,
              description: "Minimum guest capacity required",
            },
            max_price_per_day: {
              type: "number" as const,
              description: "Maximum price per day in GBP",
            },
            query: {
              type: "string" as const,
              description: "Free-text search within listing title or description",
            },
            limit: {
              type: "number" as const,
              description: "Maximum results to return (default 5, max 10)",
            },
          },
          required: [],
        },
      },
      {
        name: "get_safety_summary",
        description:
          "Get the current sea-condition safety status (GO / CAUTION / NO-GO / UNAVAILABLE) for a destination and activity category. Includes wind, wave, and swell data with source and timestamp.",
        parameters: {
          type: "object" as const,
          properties: {
            destination_id: {
              type: "string" as const,
              description: "Destination UUID to check",
            },
            category: {
              type: "string" as const,
              enum: ["boat", "beach_hut", "jet_ski"],
              description: "Activity category to check",
            },
          },
          required: ["destination_id", "category"],
        },
      },
      {
        name: "get_listing_detail",
        description:
          "Get complete details of a single listing including description, images, vendor information, pricing, and availability.",
        parameters: {
          type: "object" as const,
          properties: {
            listing_id: {
              type: "string" as const,
              description: "Listing UUID",
            },
          },
          required: ["listing_id"],
        },
      },
    ],
  },
];

// ---- Tool implementations ---------------------------------------------------

export async function runTravelPlannerTool(
  toolName: string,
  args: Record<string, unknown>
): Promise<{ result: unknown; error?: string }> {
  const admin = createSupabaseAdminClient();
  if (!admin) {
    return { result: null, error: "Database not configured" };
  }

  try {
    switch (toolName) {
      case "search_destinations": {
        let q = admin
          .from("destinations")
          .select("id, slug, name, region, country, description, highlights, best_season, is_featured, latitude, longitude")
          .eq("is_active", true)
          .order("is_featured", { ascending: false })
          .order("name")
          .limit(8);

        if (args.query) {
          q = q.or(`name.ilike.%${args.query}%,region.ilike.%${args.query}%,country.ilike.%${args.query}%`);
        }
        if (args.country) {
          q = q.ilike("country", `%${String(args.country)}%`);
        }
        if (args.featured_only) {
          q = q.eq("is_featured", true);
        }

        const { data, error } = await q;
        if (error) return { result: null, error: error.message };
        return {
          result: {
            destinations: (data as Destination[]) ?? [],
            count: data?.length ?? 0,
          },
        };
      }

      case "search_listings": {
        const limit = Math.min(10, Number(args.limit ?? 5));
        let q = admin
          .from("listings")
          .select(
            "id, title, slug, category, description, price_per_unit, pricing_unit, capacity, min_experience_level, is_available, approval_status, destination_id, vendor_id, destination:destinations(name, region), vendor:vendors(business_name, status)"
          )
          .eq("approval_status", "approved")
          .eq("is_available", true)
          .limit(limit);

        if (args.destination_id) q = q.eq("destination_id", String(args.destination_id));
        if (args.category && args.category !== "all") q = q.eq("category", String(args.category));
        if (args.guests) q = q.gte("capacity", Number(args.guests));
        if (args.max_price_per_day) q = q.lte("price_per_unit", Number(args.max_price_per_day));
        if (args.query) {
          q = q.or(`title.ilike.%${args.query}%,description.ilike.%${args.query}%`);
        }

        const { data, error } = await q;
        if (error) return { result: null, error: error.message };

        return {
          result: {
            listings: data ?? [],
            count: data?.length ?? 0,
          },
        };
      }

      case "get_safety_summary": {
        const { data, error } = await admin
          .from("current_safety_statuses")
          .select("*")
          .eq("destination_id", String(args.destination_id))
          .eq("category", String(args.category))
          .maybeSingle();

        if (error) return { result: null, error: error.message };
        if (!data) {
          return {
            result: {
              status: "UNAVAILABLE",
              explanation: "No safety status has been recorded for this destination and category.",
              source_name: "none",
              is_live_verified: false,
            },
          };
        }
        return { result: data };
      }

      case "get_listing_detail": {
        const { data, error } = await admin
          .from("listings")
          .select(
            "*, destination:destinations(*), vendor:vendors(business_name, description, contact_email, status), images:listing_images(public_url, alt_text, is_cover)"
          )
          .eq("id", String(args.listing_id))
          .maybeSingle<Listing>();

        if (error) return { result: null, error: error.message };
        if (!data) return { result: null, error: "Listing not found" };
        return { result: data };
      }

      default:
        return { result: null, error: `Unknown tool: ${toolName}` };
    }
  } catch (err) {
    return { result: null, error: err instanceof Error ? err.message : "Unknown error" };
  }
}
