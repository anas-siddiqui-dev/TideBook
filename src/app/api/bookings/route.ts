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

  const { data } = await supabase
    .from("bookings")
    .select(
      "*, listing:listings(id, title, slug, category, price_amount, price_unit), destination:destinations(id, name, slug), vendor:vendors(id, business_name, contact_phone)"
    )
    .eq("customer_id", auth.userId)
    .order("created_at", { ascending: false });

  return NextResponse.json({ bookings: data ?? [] });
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
