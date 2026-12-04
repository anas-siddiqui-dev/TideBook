import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Booking, Listing, Vendor } from "@/types/database";

export async function getVendorDashboardData(ownerId: string) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;

  const { data: vendor } = await supabase
    .from("vendors")
    .select("*")
    .eq("owner_id", ownerId)
    .maybeSingle<Vendor>();

  if (!vendor) {
    return { vendor: null, listings: [], bookings: [], stats: null };
  }

  const [{ data: listings }, { data: bookings }] = await Promise.all([
    supabase
      .from("listings")
      .select("*, destination:destinations(name), images:listing_images(*)")
      .eq("vendor_id", vendor.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("bookings")
      .select(
        "*, listing:listings(title, category), customer:profiles!bookings_customer_id_fkey(id, full_name, email, phone, experience_level)"
      )
      .eq("vendor_id", vendor.id)
      .order("created_at", { ascending: false }),
  ]);

  const listingList = (listings ?? []) as Listing[];
  const bookingList = (bookings ?? []) as Booking[];

  const bookingIds = [...new Set(bookingList.map((b) => b.id))];
  const { data: historyRows } = bookingIds.length
    ? await supabase
        .from("booking_status_history")
        .select("*")
        .in("booking_id", bookingIds)
        .order("created_at", { ascending: true })
    : { data: [] };

  const historyByBooking = new Map<string, NonNullable<Booking["status_history"]>>();
  for (const event of historyRows ?? []) {
    const list = historyByBooking.get(event.booking_id) ?? [];
    list.push(event);
    historyByBooking.set(event.booking_id, list);
  }

  const enrichedBookings = bookingList.map((b) => ({
    ...b,
    status_history: historyByBooking.get(b.id) ?? [],
  }));

  return {
    vendor,
    listings: listingList,
    bookings: enrichedBookings,
    stats: {
      totalListings: listingList.length,
      approvedListings: listingList.filter((l) => l.approval_status === "approved").length,
      pendingRequests: bookingList.filter((b) => b.status === "pending_approval").length,
      approvedBookings: bookingList.filter((b) => b.status === "approved").length,
    },
  };
}
