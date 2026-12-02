import { NextResponse } from "next/server";
import { getCurrentAuthContext } from "@/lib/services/auth.service";
import { createGuidedBooking } from "@/lib/services/booking.service";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createBookingSchema } from "@/lib/validators/booking";
import { checkRateLimit } from "@/lib/rate-limit";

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
  const [listingsResult, vendorsResult] = await Promise.all([
    listingIds.length
      ? supabase.from("public_listings").select("id,title,slug,category,time_zone").in("id", listingIds)
      : Promise.resolve({ data: [] }),
    vendorIds.length
      ? supabase.from("public_vendors").select("*").in("id", vendorIds)
      : Promise.resolve({ data: [] }),
  ]);
  const listingMap = new Map((listingsResult.data ?? []).map((listing) => [listing.id, listing]));
  const vendorMap = new Map((vendorsResult.data ?? []).map((vendor) => [vendor.id, vendor]));
  const bookings = (bookingRows ?? []).map((booking) => ({
    ...booking,
    listing: listingMap.get(booking.listing_id) ?? undefined,
    vendor: vendorMap.get(booking.vendor_id) ?? undefined,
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
    parsed.data
  );

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json({ booking: result.booking }, { status: 201 });
}
