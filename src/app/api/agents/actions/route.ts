import { NextResponse } from "next/server";
import { getCurrentAuthContext } from "@/lib/services/auth.service";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  getCustomerSearchArea,
  LOCAL_SEARCH_RADIUS_METERS,
} from "@/lib/services/customer-location.service";

export async function POST(request: Request) {
  const auth = await getCurrentAuthContext();
  if (!auth) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }
  const localArea = getCustomerSearchArea(request.headers);
  if (!localArea) {
    return NextResponse.json({ error: "Set your current local area before requesting a booking." }, { status: 428 });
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
    .from("public_listings")
    .select("id, title")
    .eq("id", listingId)
    .eq("is_available", true)
    .maybeSingle();

  if (!listing) {
    return NextResponse.json({ error: "Listing not found or unavailable" }, { status: 404 });
  }
  const { data: localMatch, error: localMatchError } = await admin.rpc(
    "search_local_listings",
    {
      p_latitude: localArea.latitude,
      p_longitude: localArea.longitude,
      p_radius_m: LOCAL_SEARCH_RADIUS_METERS,
      p_listing_id: listingId,
      p_page_size: 1,
    }
  );
  if (localMatchError) {
    return NextResponse.json({ error: "Could not verify local listing availability." }, { status: 503 });
  }
  if (!localMatch?.length) {
    return NextResponse.json({ error: "Listing is outside your local marketplace area." }, { status: 404 });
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
