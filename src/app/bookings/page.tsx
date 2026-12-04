import { redirect } from "next/navigation";
import { getCurrentAuthContext } from "@/lib/services/auth.service";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getIntegrationStatus } from "@/lib/env";
import { SetupBanner } from "@/components/ui/SetupBanner";
import { CustomerBookingsClient } from "@/components/account/CustomerBookingsClient";
import type { Booking } from "@/types/database";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "My Trips & Bookings",
};

export default async function BookingsPage() {
  const status = getIntegrationStatus();
  if (!status.supabaseConfigured) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-10 pb-24 space-y-6">
        <h1 className="font-display text-2xl font-bold">My Trips & Bookings</h1>
        <SetupBanner status={status} />
      </div>
    );
  }

  const auth = await getCurrentAuthContext();
  if (!auth) {
    redirect("/login?next=/bookings");
  }

  const supabase = await createSupabaseServerClient();
  const { data: bookingRows } = supabase
    ? await supabase
        .from("bookings")
        .select("*")
        .eq("customer_id", auth.userId)
        .order("created_at", { ascending: false })
    : { data: [] };
  const bookingIds = [...new Set((bookingRows ?? []).map((booking) => booking.id))];
  const { data: historyRows, error: historyError } =
    supabase && bookingIds.length
      ? await supabase
          .from("booking_status_history")
          .select("*")
          .in("booking_id", bookingIds)
          .order("created_at", { ascending: true })
      : { data: [], error: null };
  if (historyError) {
    console.error("Could not load booking status history", { code: historyError.code });
  }
  const historyByBooking = new Map<string, NonNullable<Booking["status_history"]>>();
  for (const event of historyRows ?? []) {
    const list = historyByBooking.get(event.booking_id) ?? [];
    list.push(event);
    historyByBooking.set(event.booking_id, list);
  }
  const vendorIds = [...new Set((bookingRows ?? []).map((booking) => booking.vendor_id))];
  const listingIds = [...new Set((bookingRows ?? []).map((booking) => booking.listing_id))];
  const admin = createSupabaseAdminClient();
  const [listingResult, vendorResult] = supabase && admin
    ? await Promise.all([
        listingIds.length
          ? admin.from("public_listings").select("id,title,slug,category,time_zone").in("id", listingIds)
          : Promise.resolve({ data: [] }),
        vendorIds.length
          ? admin.from("public_vendors").select("*").in("id", vendorIds)
          : Promise.resolve({ data: [] }),
      ])
    : [{ data: [] }, { data: [] }];

  const listingMap = new Map((listingResult.data ?? []).map((listing) => [listing.id, listing]));
  const vendorMap = new Map((vendorResult.data ?? []).map((vendor) => [vendor.id, vendor]));
  const bookings = (bookingRows ?? []).map((booking) => ({
    ...booking,
    listing: listingMap.get(booking.listing_id) ?? undefined,
    vendor: vendorMap.get(booking.vendor_id) ?? undefined,
    status_history: historyByBooking.get(booking.id) ?? [],
  }));

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-8 pb-24 space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-950">
          My Trips & Enquiries
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Track operator approvals, sea-condition statuses at booking, and manage cancellations.
        </p>
      </div>

      {historyError && (
        <p role="status" className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
          Booking status history is unavailable. Apply the pending TideBook booking-history migration to enable the timeline.
        </p>
      )}

      <CustomerBookingsClient bookings={bookings as Booking[]} />
    </div>
  );
}
