import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  LOCAL_SEARCH_RADIUS_METERS,
  type LocalSearchArea,
} from "@/lib/services/customer-location.service";
import { getLiveListingSafetyStatus } from "@/lib/services/safety.service";
import type { Listing, PublicVendor } from "@/types/database";

export async function getListingDetailByIdOrSlug(
  idOrSlug: string,
  localArea: LocalSearchArea | null
) {
  const supabase = createSupabaseAdminClient();
  if (!supabase) {
    return {
      configured: false,
      locationRequired: !localArea,
      listing: null,
      reviews: [],
      blockedDates: [],
    };
  }
  if (!localArea) {
    return { configured: true, locationRequired: true, listing: null, reviews: [], blockedDates: [] };
  }

  const isUuid =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(idOrSlug);

  const query = supabase
    .from("public_listings")
    .select("*, destination:destinations(*), images:listing_images(*)")
    .eq("is_available", true);

  const { data: listing } = await (isUuid
    ? query.eq("id", idOrSlug).maybeSingle<Listing>()
    : query.eq("slug", idOrSlug).maybeSingle<Listing>());

  if (!listing) {
    return { configured: true, locationRequired: false, listing: null, reviews: [], blockedDates: [] };
  }

  const { data: localMatch, error: localMatchError } = await supabase.rpc(
    "search_local_listings",
    {
      p_latitude: localArea.latitude,
      p_longitude: localArea.longitude,
      p_radius_m: LOCAL_SEARCH_RADIUS_METERS,
      p_listing_id: listing.id,
      p_page_size: 1,
    }
  );
  if (localMatchError || !localMatch?.length) {
    if (localMatchError) {
      console.error("Listing local-area check failed", { code: localMatchError.code });
    }
    return { configured: true, locationRequired: false, listing: null, reviews: [], blockedDates: [] };
  }

  const [
    { data: listingCoordinates },
    { data: reviews },
    { data: blockedDates },
    { data: vendor },
  ] = await Promise.all([
    supabase
      .from("listings")
      .select("latitude, longitude, location_verified")
      .eq("id", listing.id)
      .maybeSingle(),
    supabase
      .from("reviews")
      .select("*, author:profiles(full_name)")
      .eq("listing_id", listing.id)
      .eq("is_hidden", false)
      .order("created_at", { ascending: false }),
    supabase
      .from("listing_availability")
      .select("blocked_date, reason")
      .eq("listing_id", listing.id)
      .eq("availability_status", "blocked")
      .gte("blocked_date", new Date().toISOString().slice(0, 10)),
    supabase
      .from("public_vendors")
      .select("*")
      .eq("id", listing.vendor_id)
      .maybeSingle(),
  ]);

  const safety = await getLiveListingSafetyStatus({
    id: listing.id,
    destination_id: listing.destination_id,
    category: listing.category,
    latitude: listingCoordinates?.latitude ?? null,
    longitude: listingCoordinates?.longitude ?? null,
    location_verified: listingCoordinates?.location_verified ?? false,
  });

  return {
    configured: true,
    locationRequired: false,
    listing: {
      ...listing,
      vendor: (vendor ?? undefined) as PublicVendor | undefined,
      safety,
    },
    reviews: reviews ?? [],
    blockedDates: blockedDates ?? [],
  };
}
