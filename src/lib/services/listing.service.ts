import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Listing, SafetyStatus } from "@/types/database";

export async function getListingDetailByIdOrSlug(idOrSlug: string) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { configured: false, listing: null, reviews: [], blockedDates: [] };

  const isUuid =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(idOrSlug);

  const query = supabase
    .from("listings")
    .select("*, destination:destinations(*), vendor:vendors(*), images:listing_images(*)");

  const { data: listing } = await (isUuid
    ? query.eq("id", idOrSlug).maybeSingle<Listing>()
    : query.eq("slug", idOrSlug).maybeSingle<Listing>());

  if (!listing) {
    return { configured: true, listing: null, reviews: [], blockedDates: [] };
  }

  const [{ data: safety }, { data: reviews }, { data: blockedDates }] = await Promise.all([
    supabase
      .from("current_safety_statuses")
      .select("*")
      .eq("destination_id", listing.destination_id)
      .eq("category", listing.category)
      .maybeSingle<SafetyStatus>(),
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
      .gte("blocked_date", new Date().toISOString().slice(0, 10)),
  ]);

  return {
    configured: true,
    listing: { ...listing, safety: safety ?? null },
    reviews: reviews ?? [],
    blockedDates: blockedDates ?? [],
  };
}
