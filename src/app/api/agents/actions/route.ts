import { NextResponse } from "next/server";
import { getCurrentAuthContext } from "@/lib/services/auth.service";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  const auth = await getCurrentAuthContext();
  if (!auth) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const listingId = typeof body?.listingId === "string" ? body.listingId.trim() : "";
  const tripDate = typeof body?.tripDate === "string" ? body.tripDate.trim() : "";
  const guestCount = Number(body?.guestCount);
  const requestType = body?.requestType === "enquiry" ? "enquiry" : "booking";

  if (!listingId || !/^\d{4}-\d{2}-\d{2}$/.test(tripDate) || !Number.isInteger(guestCount) || guestCount < 1) {
    return NextResponse.json({ error: "Valid listing, trip date, and guest count are required" }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Database service unavailable" }, { status: 503 });
  }

  const { data: listing } = await admin
    .from("listings")
    .select("id, title")
    .eq("id", listingId)
    .eq("approval_status", "approved")
    .eq("is_available", true)
    .maybeSingle();

  if (!listing) {
    return NextResponse.json({ error: "Listing not found or unavailable" }, { status: 404 });
  }

  const payload = {
    listing_id: listingId,
    trip_date: tripDate,
    guest_count: guestCount,
    request_type: requestType,
  };
  const summary = `${requestType === "enquiry" ? "Enquiry" : "Booking"} for ${listing.title} on ${tripDate} for ${guestCount} guest(s)`;

  await admin
    .from("agent_pending_actions")
    .update({ status: "expired" })
    .eq("user_id", auth.userId)
    .eq("status", "pending_confirmation");

  const { data, error } = await admin
    .from("agent_pending_actions")
    .insert({
      user_id: auth.userId,
      action_type: requestType,
      summary,
      payload,
    })
    .select("id, summary, expires_at")
    .single();

  if (error || !data) {
    return NextResponse.json({ error: "Could not create confirmation action" }, { status: 500 });
  }

  return NextResponse.json({
    pendingActionId: data.id,
    summary: data.summary,
    expiresAt: data.expires_at,
  });
}
