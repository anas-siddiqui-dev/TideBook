import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { searchListings } from "@/lib/services/matching.service";
import type { LocalSearchArea } from "@/lib/services/customer-location.service";
import type { Destination } from "@/types/database";
import type { ListingCategory } from "@/types/database";

export async function runSafetyTool(
  toolName: string,
  args: Record<string, unknown>,
  localArea: LocalSearchArea | null
): Promise<{ result: unknown; error?: string }> {
  if (!localArea) {
    return { result: null, error: "Set a current local area before requesting marketplace safety information." };
  }

  const admin = createSupabaseAdminClient();
  if (!admin) return { result: null, error: "Database not configured." };

  try {
    if (toolName === "get_safety_rules") {
      let query = admin.from("safety_rules").select("*").eq("is_active", true);
      if (args.category && args.category !== "all") {
        query = query.or(`category.eq.${String(args.category)},category.eq.all`);
      }
      const { data, error } = await query;
      if (error) return { result: null, error: error.message };
      return { result: { rules: data ?? [] } };
    }

    const category =
      typeof args.category === "string" &&
      ["boat", "beach_hut", "jet_ski", "coastal_gear"].includes(args.category)
        ? (args.category as ListingCategory)
        : undefined;
    const destinationId =
      typeof args.destination_id === "string" ? args.destination_id : undefined;
    const nearby = await searchListings({
      localArea,
      destinationId,
      category,
      pageSize: 24,
    });
    if (nearby.error) return { result: null, error: nearby.error };
    if (!nearby.configured) return { result: null, error: "Database not configured." };

    if (toolName === "get_all_destinations") {
      const destinationMap = new Map<string, Destination>();
      for (const listing of nearby.items) {
        const destination = listing.destination;
        if (destination?.is_active) destinationMap.set(destination.id, destination);
      }
      const destinations = [...destinationMap.values()];
      return { result: { destinations } };
    }

    if (!nearby.items.length) {
      return {
        result: {
          status: "UNAVAILABLE",
          explanation: "No eligible listing is available in your local area; no distant status was retrieved.",
          source_name: "No local listing",
          is_live_verified: false,
          retrieved_at: new Date().toISOString(),
        },
      };
    }

    if (toolName === "get_safety_history") {
      const firstListing = nearby.items[0];
      if (!firstListing) {
        return { result: { history: [] } };
      }
      const requestedLimit = Number(args.limit ?? 5);
      const limit = Number.isFinite(requestedLimit)
        ? Math.max(1, Math.min(20, Math.floor(requestedLimit)))
        : 5;
      const { data, error } = await admin
        .from("safety_statuses")
        .select("status, explanation, wind_knots, wave_meters, swell_meters, source_name, is_live_verified, created_at")
        .eq("destination_id", firstListing.destination_id)
        .eq("category", firstListing.category)
        .order("created_at", { ascending: false })
        .limit(limit);
      if (error) return { result: null, error: error.message };
      return { result: { history: data ?? [] } };
    }

    return {
      result: {
        listings: nearby.items.map((listing) => ({
          listing_id: listing.id,
          title: listing.title,
          category: listing.category,
          destination: listing.destination?.name ?? null,
          safety: listing.safety,
        })),
        retrieved_at: new Date().toISOString(),
      },
    };
  } catch (error) {
    return {
      result: null,
      error: error instanceof Error ? error.message : "Local safety tool failed.",
    };
  }
}
