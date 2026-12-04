import { NextResponse } from "next/server";
import { getCurrentAuthContext } from "@/lib/services/auth.service";
import { createGuidedBooking } from "@/lib/services/booking.service";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createBookingSchema } from "@/lib/validators/booking";
import { checkRateLimit } from "@/lib/rate-limit";
import { getCustomerSearchArea } from "@/lib/services/customer-location.service";
import type { Booking } from "@/types/database";

export async function GET() {
  const auth = await getCurrentAuthContext();
  if (!auth) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return NextResponse.json({ bookings: [] });

  const { data: bookingRows } = await supabase
    .from("bookings")
    .select("*")
    .eq("customer_id", auth.userId)
    .order("created_at", { ascending: false });

  const listingIds = [...new Set((bookingRows ?? []).map((booking) => booking.listing_id))];
  const vendorIds = [...new Set((bookingRows ?? []).map((booking) => booking.vendor_id))];
  const bookingIds = [...new Set((bookingRows ?? []).map((booking) => booking.id))];
  const { data: historyRows, error: historyError } = bookingIds.length
    ? await supabase
        .from("booking_status_history")
        .select("*")
        .in("booking_id", bookingIds)
        .order("created_at", { ascending: true })
    : { data: [], error: null };
  if (historyError) {
    console.error("Could not load booking status history", { code: historyError.code });
    return NextResponse.json({ error: "Booking status history is unavailable." }, { status: 503 });
  }
  const historyByBooking = new Map<string, NonNullable<Booking["status_history"]>>();
  for (const event of historyRows ?? []) {
    const list = historyByBooking.get(event.booking_id) ?? [];
    list.push(event);
    historyByBooking.set(event.booking_id, list);
  }
  const admin = createSupabaseAdminClient();
  const [listingsResult, vendorsResult] = await Promise.all([
    listingIds.length && admin
      ? admin.from("public_listings").select("id,title,slug,category,time_zone").in("id", listingIds)
      : Promise.resolve({ data: [] }),
    vendorIds.length && admin
      ? admin.from("public_vendors").select("*").in("id", vendorIds)
      : Promise.resolve({ data: [] }),
  ]);
  const listingMap = new Map((listingsResult.data ?? []).map((listing) => [listing.id, listing]));
  const vendorMap = new Map((vendorsResult.data ?? []).map((vendor) => [vendor.id, vendor]));
  const bookings = (bookingRows ?? []).map((booking) => ({
    ...booking,
    listing: listingMap.get(booking.listing_id) ?? undefined,
    vendor: vendorMap.get(booking.vendor_id) ?? undefined,
    status_history: historyByBooking.get(booking.id) ?? [],
  }));

  return NextResponse.json({ bookings });
}

export async function POST(request: Request) {
  const auth = await getCurrentAuthContext();
  if (!auth) {
    return NextResponse.json({ error: "Sign in to submit a booking request" }, { status: 401 });
  }

  const rl = checkRateLimit(`booking-create:${auth.userId}`, 15, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many booking requests. Try again shortly." }, { status: 429 });
  }

  const body = await request.json().catch(() => null);
  const parsed = createBookingSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid booking request" },
      { status: 400 }
    );
  }

  const result = await createGuidedBooking(
    auth.userId,
    auth.email,
    auth.profile.full_name,
    parsed.data,
    getCustomerSearchArea(request.headers)
  );

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json(
    { booking: result.booking, emailStatus: result.emailStatus },
    { status: 201 }
  );
}
