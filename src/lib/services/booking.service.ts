import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { generateReferenceCode, getCalendarDateInTimeZone } from "@/lib/utils";
import { dispatchNotification } from "@/lib/services/notification.service";
import { getLiveListingSafetyStatus } from "@/lib/services/safety.service";
import type { CreateBookingInput } from "@/lib/validators/booking";
import type { Listing, SafetyGrade } from "@/types/database";
import {
  LOCAL_SEARCH_RADIUS_METERS,
  type LocalSearchArea,
} from "@/lib/services/customer-location.service";

export async function createGuidedBooking(
  customerId: string,
  customerEmail: string,
  customerName: string,
  input: CreateBookingInput,
  localArea: LocalSearchArea | null
) {
  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  if (!supabase || !admin) {
    return { ok: false, status: 503, error: "Database service is not configured." };
  }
  if (!localArea) {
    return {
      ok: false,
      status: 428,
      error: "Set your current local area before submitting a booking request.",
    };
  }

  const { data: localMatch, error: localMatchError } = await admin.rpc(
    "search_local_listings",
    {
      p_latitude: localArea.latitude,
      p_longitude: localArea.longitude,
      p_radius_m: LOCAL_SEARCH_RADIUS_METERS,
      p_listing_id: input.listing_id,
      p_page_size: 1,
    }
  );
  if (localMatchError) {
    console.error("Booking local-area check failed", { code: localMatchError.code });
    return { ok: false, status: 503, error: "Could not verify this listing's local availability." };
  }
  if (!localMatch?.length) {
    return { ok: false, status: 404, error: "This listing is not available in your local marketplace area." };
  }

  // Verify listing exists, is approved, and belongs to an approved vendor
  const { data: listing } = await admin
    .from("listings")
    .select("*, vendor:vendors(*), destination:destinations(*)")
    .eq("id", input.listing_id)
    .maybeSingle<Listing>();

  if (!listing || listing.approval_status !== "approved" || !listing.is_available) {
    return { ok: false, status: 404, error: "Listing is unavailable or not approved." };
  }
  const timeZone = listing.time_zone || listing.destination?.time_zone || "UTC";
  if (input.trip_date < getCalendarDateInTimeZone(timeZone)) {
    return { ok: false, status: 400, error: "Past dates cannot be booked." };
  }

  const approvedVendor = listing.vendor;
  if (
    !approvedVendor ||
    !("owner_id" in approvedVendor) ||
    approvedVendor.status !== "approved"
  ) {
    return { ok: false, status: 400, error: "Operator is not currently approved." };
  }

  if (input.guest_count > listing.capacity) {
    return {
      ok: false,
      status: 400,
      error: `Guest count exceeds listing capacity of ${listing.capacity}.`,
    };
  }

  // Check every date in the requested stay. A database trigger serializes
  // concurrent booking inserts and remains the final overlap guard.
  const { data: availabilityRows, error: availabilityError } = await admin
    .from("listing_availability")
    .select("blocked_date, reason, availability_status")
    .eq("listing_id", listing.id)
    .gte("blocked_date", input.trip_date)
    .lte("blocked_date", input.end_date ?? input.trip_date)
    .order("blocked_date");

  if (availabilityError) {
    return {
      ok: false,
      status: 503,
      error: "Could not verify the listing availability calendar.",
    };
  }

  const blocked = availabilityRows?.find((row) => row.availability_status === "blocked");
  if (blocked) {
    return {
      ok: false,
      status: 409,
      error: `Selected date is unavailable: ${blocked.reason}`,
    };
  }

  const { data: hasExplicitSchedule, error: scheduleError } = await admin
    .from("listing_availability")
    .select("id")
    .eq("listing_id", listing.id)
    .eq("availability_status", "available")
    .limit(1)
    .maybeSingle();
  if (scheduleError) {
    return { ok: false, status: 503, error: "Could not verify the listing schedule." };
  }
  if (
    hasExplicitSchedule &&
    !dateRange(input.trip_date, input.end_date ?? input.trip_date).every((date) =>
      availabilityRows?.some(
        (row) => row.availability_status === "available" && row.blocked_date === date
      )
    )
  ) {
    return {
      ok: false,
      status: 409,
      error: "The operator has not opened all selected dates for booking.",
    };
  }

  // Check live sea-condition gating
  const [{ data: blockNogoSetting }, safety] = await Promise.all([
    admin
      .from("platform_settings")
      .select("value")
      .eq("key", "block_nogo_booking")
      .maybeSingle(),
    getLiveListingSafetyStatus({
      id: listing.id,
      destination_id: listing.destination_id,
      category: listing.category,
      latitude: listing.latitude ?? null,
      longitude: listing.longitude ?? null,
      location_verified: listing.location_verified ?? false,
    }),
  ]);

  const safetyGrade: SafetyGrade = safety.status;
  const blockNogo = blockNogoSetting?.value !== false;

  if (safetyGrade === "NO-GO" && blockNogo && input.request_type === "booking") {
    return {
      ok: false,
      status: 422,
      error:
        "Sea-condition gate is currently NO-GO for this category. Guided bookings are blocked until conditions improve, or submit a future-date enquiry.",
    };
  }

  if ((safetyGrade === "CAUTION" || safetyGrade === "UNAVAILABLE") && !input.safety_acknowledged) {
    return {
      ok: false,
      status: 422,
      error:
        "Please acknowledge the current sea-condition advisory before submitting your request.",
    };
  }

  const paymentMode = process.env.STRIPE_SECRET_KEY?.trim()
    ? "stripe"
    : "operator_approval_hold";

  const { data: created, error: insertError } = await admin
    .from("bookings")
    .insert({
      reference_code: generateReferenceCode(),
      customer_id: customerId,
      listing_id: listing.id,
      vendor_id: listing.vendor_id,
      destination_id: listing.destination_id,
      request_type: input.request_type,
      trip_date: input.trip_date,
      end_date: input.end_date ?? null,
      guest_count: input.guest_count,
      total_amount: Number(listing.price_amount),
      currency: listing.currency,
      status: "pending_approval",
      safety_status_at_booking: safetyGrade,
      safety_acknowledged: input.safety_acknowledged,
      customer_notes: input.customer_notes ?? null,
      payment_mode: paymentMode,
    })
    .select("*")
    .single();

  if (insertError || !created) {
    if (insertError?.code === "23P01") {
      return {
        ok: false,
        status: 409,
        error: "The listing is already reserved for some or all of those dates.",
      };
    }
    return { ok: false, status: 500, error: insertError?.message || "Failed to create booking." };
  }

  // Notify vendor & customer
  const [vendorNotification, customerNotification] = await Promise.all([
    dispatchNotification({
      recipientId: approvedVendor.owner_id,
      type: "vendor_alert",
      title: `New ${input.request_type === "enquiry" ? "Enquiry" : "Booking Request"} (${created.reference_code})`,
      body: `${customerName || customerEmail} requested "${listing.title}" for ${input.trip_date} (${input.guest_count} guests). Sea Gate: ${safetyGrade}.`,
      actionUrl: "/vendor/bookings",
      sendEmail: true,
      recipientEmail: approvedVendor.contact_email,
    }),
    dispatchNotification({
      recipientId: customerId,
      type: "booking_update",
      title: `Request received: ${created.reference_code}`,
      body: `Your ${input.request_type} for "${listing.title}" on ${input.trip_date} was received and is awaiting operator approval from ${approvedVendor.business_name}.`,
      actionUrl: "/bookings",
      sendEmail: true,
      recipientEmail: customerEmail,
    }),
  ]);

  return {
    ok: true,
    status: 201,
    booking: created,
    emailStatus: {
      customer: customerNotification.emailStatus,
      vendor: vendorNotification.emailStatus,
    },
  };
}

function dateRange(start: string, end: string): string[] {
  const dates: string[] = [];
  const cursor = new Date(`${start}T00:00:00.000Z`);
  const last = new Date(`${end}T00:00:00.000Z`);
  while (cursor <= last) {
    dates.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return dates;
}
