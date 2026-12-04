import { getListingDetailByIdOrSlug } from "@/lib/services/listing.service";
import { searchListings } from "@/lib/services/matching.service";
import type { LocalSearchArea } from "@/lib/services/customer-location.service";
import type { Destination, ListingCategory } from "@/types/database";

export async function runTravelPlannerTool(
  toolName: string,
  args: Record<string, unknown>,
  localArea: LocalSearchArea | null
): Promise<{ result: unknown; error?: string }> {
  if (!localArea) {
    return { result: null, error: "Set a current local area before searching nearby TideBook listings." };
  }

  try {
    if (toolName === "get_listing_detail") {
      const detail = await getListingDetailByIdOrSlug(String(args.listing_id ?? ""), localArea);
      if (!detail.configured) return { result: null, error: "Database not configured." };
      if (!detail.listing) return { result: null, error: "Listing not found in your local area." };
      return { result: detail.listing };
    }

    const category = ["boat", "beach_hut", "jet_ski", "coastal_gear"].includes(
      String(args.category)
    )
      ? (String(args.category) as ListingCategory)
      : "all";
    const maxPrice = args.max_price === undefined ? undefined : Number(args.max_price);
    if (
      maxPrice !== undefined &&
      (!Number.isFinite(maxPrice) ||
        maxPrice < 0 ||
        typeof args.currency !== "string" ||
        !/^[A-Za-z]{3}$/.test(args.currency))
    ) {
      return { result: null, error: "Provide a non-negative budget with its ISO currency code." };
    }

    const result = await searchListings({
      localArea,
      query: typeof args.query === "string" ? args.query.trim().slice(0, 100) : undefined,
      destinationId: typeof args.destination_id === "string" ? args.destination_id : undefined,
      category,
      guests: args.guests === undefined ? undefined : Number(args.guests),
      maxPrice,
      currency: typeof args.currency === "string" ? args.currency : undefined,
      pageSize: 24,
    });
    if (!result.configured) return { result: null, error: "Database not configured." };
    if (result.error) return { result: null, error: result.error };

    const locality = typeof args.locality === "string" ? args.locality.trim().toLowerCase() : "";
    const country = typeof args.country_code === "string" ? args.country_code.toUpperCase() : "";
    const listings = result.items
      .filter((listing) => !locality || listing.locality?.toLowerCase().includes(locality))
      .filter((listing) => !country || listing.country_code === country);

    if (toolName === "search_listings") {
      const requestedLimit = Number(args.limit ?? 5);
      const limit = Number.isFinite(requestedLimit)
        ? Math.max(1, Math.min(10, Math.floor(requestedLimit)))
        : 5;
      return { result: { listings: listings.slice(0, limit), count: Math.min(listings.length, limit) } };
    }

    if (toolName === "search_destinations") {
      const countryName = typeof args.country === "string" ? args.country.trim().toLowerCase() : "";
      const query = typeof args.query === "string" ? args.query.trim().toLowerCase() : "";
      const destinations = new Map<string, Destination>();
      for (const listing of result.items) {
        const destination = listing.destination;
        if (
          !destination?.is_active ||
          (countryName && !destination.country.toLowerCase().includes(countryName)) ||
          (country && destination.country_code !== country) ||
          (args.featured_only && !destination.is_featured) ||
          (query &&
            !`${destination.name} ${destination.region} ${destination.country} ${destination.locality ?? ""}`
              .toLowerCase()
              .includes(query))
        ) {
          continue;
        }
        destinations.set(destination.id, destination);
      }
      const destinationList = [...destinations.values()].slice(0, 8);
      return { result: { destinations: destinationList, count: destinationList.length } };
    }

    if (toolName === "get_safety_summary") {
      const destinationListings = listings.filter(
        (listing) => listing.destination_id === String(args.destination_id)
      );
      if (!destinationListings.length) {
        return {
          result: {
            status: "UNAVAILABLE",
            explanation: "No matching listing is available in your local area; no distant status was retrieved.",
            source_name: "No local listing",
            is_live_verified: false,
          },
        };
      }
      return {
        result: {
          listings: destinationListings.map((listing) => ({
            id: listing.id,
            title: listing.title,
            safety: listing.safety,
          })),
        },
      };
    }

    return { result: null, error: `Unknown tool: ${toolName}` };
  } catch (error) {
    return {
      result: null,
      error: error instanceof Error ? error.message : "Local travel-planning tool failed.",
    };
  }
}
