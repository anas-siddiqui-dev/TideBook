import { redirect } from "next/navigation";
import { getCurrentAuthContext } from "@/lib/services/auth.service";
import { createSupabaseServerClient } from "@/lib/supabase/server";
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
  const vendorIds = [...new Set((bookingRows ?? []).map((booking) => booking.vendor_id))];
  const listingIds = [...new Set((bookingRows ?? []).map((booking) => booking.listing_id))];
  const [listingResult, vendorResult] = supabase
    ? await Promise.all([
        listingIds.length
          ? supabase.from("public_listings").select("id,title,slug,category,time_zone").in("id", listingIds)
          : Promise.resolve({ data: [] }),
        vendorIds.length
          ? supabase.from("public_vendors").select("*").in("id", vendorIds)
          : Promise.resolve({ data: [] }),
      ])
    : [{ data: [] }, { data: [] }];

  const listingMap = new Map((listingResult.data ?? []).map((listing) => [listing.id, listing]));
  const vendorMap = new Map((vendorResult.data ?? []).map((vendor) => [vendor.id, vendor]));
  const bookings = (bookingRows ?? []).map((booking) => ({
    ...booking,
    listing: listingMap.get(booking.listing_id) ?? undefined,
    vendor: vendorMap.get(booking.vendor_id) ?? undefined,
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

      <CustomerBookingsClient bookings={bookings as Booking[]} />
    </div>
  );
}
