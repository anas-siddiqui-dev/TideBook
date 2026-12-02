import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { generateReferenceCode } from "@/lib/utils";
import { dispatchNotification } from "@/lib/services/notification.service";
import type { CreateBookingInput } from "@/lib/validators/booking";
import type { Listing, SafetyStatus } from "@/types/database";

export async function createGuidedBooking(
  customerId: string,
  customerEmail: string,
  customerName: string,
  input: CreateBookingInput
) {
  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  if (!supabase || !admin) {
    return { ok: false, status: 503, error: "Database service is not configured." };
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
  const { data: blocked } = await admin
    .from("listing_availability")
    .select("id, reason")
    .eq("listing_id", listing.id)
    .gte("blocked_date", input.trip_date)
    .lte("blocked_date", input.end_date ?? input.trip_date)
    .limit(1)
    .maybeSingle();

  if (blocked) {
    return {
      ok: false,
      status: 409,
      error: `Selected date is unavailable: ${blocked.reason}`,
    };
  }

  // Check live sea-condition gating
  const [{ data: safety }, { data: blockNogoSetting }] = await Promise.all([
    admin
      .from("current_safety_statuses")
      .select("*")
      .eq("destination_id", listing.destination_id)
      .eq("category", listing.category)
      .maybeSingle<SafetyStatus>(),
    admin
      .from("platform_settings")
      .select("value")
      .eq("key", "block_nogo_booking")
      .maybeSingle(),
  ]);

  const safetyGrade = safety?.status ?? "UNAVAILABLE";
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
  await Promise.all([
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
      title: `Request ${created.reference_code} awaiting operator approval`,
      body: `Your request for "${listing.title}" on ${input.trip_date} has been sent to ${approvedVendor.business_name}.`,
      actionUrl: "/bookings",
    }),
  ]);

  return { ok: true, status: 201, booking: created };
}
