// ============================================================================
// src/lib/agents/tools/travel-planner-tools.ts
// Tool definitions + implementations for the Travel Planning Agent.
// Public-facing agent reads use privacy-filtered database views.
// ============================================================================
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { Destination, PublicVendor } from "@/types/database";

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
            country_code: {
              type: "string" as const,
              description: "Two-letter ISO country code",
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
        "Search approved, available listings by destination, city, country, category, guest capacity, and amount in a specified currency. Never compare prices across currencies.",
        parameters: {
          type: "object" as const,
          properties: {
            destination_id: {
              type: "string" as const,
              description: "Filter by destination UUID",
            },
            category: {
              type: "string" as const,
              enum: ["boat", "beach_hut", "jet_ski", "coastal_gear", "all"],
              description: "Type of coastal asset",
            },
            guests: {
              type: "number" as const,
              description: "Minimum guest capacity required",
            },
            max_price: {
              type: "number" as const,
              description: "Maximum numeric listing price per its stated unit",
            },
            currency: {
              type: "string" as const,
              description: "ISO 4217 currency code required when max_price is provided",
            },
            locality: {
              type: "string" as const,
              description: "City or coastal locality",
            },
            country_code: {
              type: "string" as const,
              description: "Two-letter ISO country code",
            },
            query: {
              type: "string" as const,
              description: "Free-text search within the listing title",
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
              enum: ["boat", "beach_hut", "jet_ski", "coastal_gear"],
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
        const query = typeof args.query === "string" ? args.query.trim().slice(0, 100) : "";
        const country = typeof args.country === "string" ? args.country.trim().slice(0, 100) : "";
        const countryCode =
          typeof args.country_code === "string" &&
          /^[A-Za-z]{2}$/.test(args.country_code)
            ? args.country_code.toUpperCase()
            : null;
        const queryDestinations = (column?: "name" | "region" | "country") => {
          let q = admin
            .from("destinations")
            .select("id, slug, name, region, country, country_code, locality, admin_area, time_zone, default_currency, description, highlights, best_season, is_featured, latitude, longitude")
            .eq("is_active", true)
            .order("is_featured", { ascending: false })
            .order("name")
            .limit(8);
          if (column && query) q = q.ilike(column, `%${query}%`);
          if (country) q = q.ilike("country", `%${country}%`);
          if (countryCode) q = q.eq("country_code", countryCode);
          if (args.featured_only) q = q.eq("is_featured", true);
          return q;
        };
        const destinationResults = query
          ? await Promise.all([
              queryDestinations("name"),
              queryDestinations("region"),
              queryDestinations("country"),
            ])
          : [await queryDestinations()];
        const error = destinationResults.find((result) => result.error)?.error;
        if (error) return { result: null, error: error.message };
        const uniqueDestinations = new Map(
          destinationResults.flatMap((result) => result.data ?? []).map((destination) => [
            destination.id,
            destination,
          ])
        );
        const data = [...uniqueDestinations.values()]
          .sort((a, b) => Number(b.is_featured) - Number(a.is_featured) || a.name.localeCompare(b.name))
          .slice(0, 8);
        return {
          result: {
            destinations: (data as Destination[]) ?? [],
            count: data?.length ?? 0,
          },
        };
      }

      case "search_listings": {
        const requestedLimit = Number(args.limit ?? 5);
        const limit = Number.isFinite(requestedLimit)
          ? Math.max(1, Math.min(10, Math.floor(requestedLimit)))
          : 5;
        const guests = args.guests === undefined ? undefined : Number(args.guests);
        const maxPrice = args.max_price === undefined ? undefined : Number(args.max_price);
        if (
          guests !== undefined &&
          (!Number.isInteger(guests) || guests < 1 || guests > 100)
        ) {
          return { result: null, error: "Guest capacity must be between 1 and 100." };
        }
        if (
          maxPrice !== undefined &&
          (!Number.isFinite(maxPrice) || maxPrice < 0 || maxPrice > 50000)
        ) {
          return { result: null, error: "Maximum price must be a non-negative amount." };
        }
        if (
          maxPrice !== undefined &&
          (typeof args.currency !== "string" || !/^[A-Za-z]{3}$/.test(args.currency))
        ) {
          return {
            result: null,
            error: "Provide an ISO currency code when filtering by maximum price.",
          };
        }
        let q = admin
          .from("public_listings")
          .select(
            "id, title, slug, category, description, price_amount, price_unit, currency, capacity, min_experience_level, is_available, approval_status, destination_id, vendor_id, country_code, locality, time_zone"
          )
          .eq("is_available", true)
          .limit(limit);

        if (args.destination_id) q = q.eq("destination_id", String(args.destination_id));
        if (
          args.category &&
          ["boat", "beach_hut", "jet_ski", "coastal_gear"].includes(String(args.category))
        ) {
          q = q.eq("category", String(args.category));
        }
        if (guests !== undefined) q = q.gte("capacity", guests);
        if (maxPrice !== undefined) {
          q = q
            .eq("currency", String(args.currency).toUpperCase())
            .lte("price_amount", maxPrice);
        }
        if (typeof args.locality === "string" && args.locality.trim()) {
          q = q.ilike("locality", `%${args.locality.trim().slice(0, 100)}%`);
        }
        if (
          typeof args.country_code === "string" &&
          /^[A-Za-z]{2}$/.test(args.country_code)
        ) {
          q = q.eq("country_code", args.country_code.toUpperCase());
        }
        if (typeof args.query === "string" && args.query.trim()) {
          q = q.ilike("title", `%${args.query.trim().slice(0, 100)}%`);
        }

        const { data, error } = await q;
        if (error) return { result: null, error: error.message };

        const rows = data ?? [];
        const vendorIds = [...new Set(rows.map((listing) => listing.vendor_id))];
        const destinationIds = [...new Set(rows.map((listing) => listing.destination_id))];
        const [{ data: vendors, error: vendorError }, { data: statuses, error: safetyError }] =
          await Promise.all([
            vendorIds.length
              ? admin.from("public_vendors").select("*").in("id", vendorIds)
              : Promise.resolve({ data: [], error: null }),
            destinationIds.length
              ? admin
                  .from("current_safety_statuses")
                  .select("*")
                  .in("destination_id", destinationIds)
              : Promise.resolve({ data: [], error: null }),
          ]);
        if (vendorError || safetyError) {
          return { result: null, error: "Could not load listing safety or public operator details." };
        }
        const vendorMap = new Map(
          ((vendors ?? []) as PublicVendor[]).map((vendor) => [vendor.id, vendor])
        );
        const safetyMap = new Map(
          (statuses ?? []).map((status) => [`${status.destination_id}:${status.category}`, status])
        );

        return {
          result: {
            listings: rows.map((listing) => ({
              ...listing,
              vendor: vendorMap.get(listing.vendor_id) ?? null,
              safety: safetyMap.get(`${listing.destination_id}:${listing.category}`) ?? {
                status: "UNAVAILABLE",
                is_live_verified: false,
              },
            })),
            count: rows.length,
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
          .from("public_listings")
          .select("*, destination:destinations(*), images:listing_images(public_url, alt_text, is_cover)")
          .eq("id", String(args.listing_id))
          .maybeSingle();

        if (error) return { result: null, error: error.message };
        if (!data) return { result: null, error: "Listing not found" };
        const [{ data: vendor }, { data: safety }] = await Promise.all([
          admin.from("public_vendors").select("*").eq("id", data.vendor_id).maybeSingle(),
          admin
            .from("current_safety_statuses")
            .select("*")
            .eq("destination_id", data.destination_id)
            .eq("category", data.category)
            .maybeSingle(),
        ]);
        return { result: { ...data, vendor, safety: safety ?? null } };
      }

      default:
        return { result: null, error: `Unknown tool: ${toolName}` };
    }
  } catch (err) {
    return { result: null, error: err instanceof Error ? err.message : "Unknown error" };
  }
}
