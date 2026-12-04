import { NextResponse } from "next/server";
import { getCurrentAuthContext, writeAuditLog } from "@/lib/services/auth.service";
import { dispatchNotification } from "@/lib/services/notification.service";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { bookingActionSchema } from "@/lib/validators/booking";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await getCurrentAuthContext();
  if (!auth) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = bookingActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid booking action" },
      { status: 400 }
    );
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Supabase service role not configured" }, { status: 503 });
  }

  const { data: booking } = await admin
    .from("bookings")
    .select("*, vendor:vendors(*), listing:listings(title)")
    .eq("id", id)
    .maybeSingle();

  if (!booking) {
    return NextResponse.json({ error: "Booking not found" }, { status: 404 });
  }

  const isAdmin = auth.profile.role === "admin";
  const isOwnerCustomer = booking.customer_id === auth.userId;
  const isOwningVendor = booking.vendor?.owner_id === auth.userId;
  const action = parsed.data.action;

  if (action === "cancel") {
    if (!isOwnerCustomer && !isAdmin) {
      return NextResponse.json({ error: "Only the customer or admin can cancel" }, { status: 403 });
    }
    if (booking.status !== "pending_approval" && booking.status !== "approved") {
      return NextResponse.json({ error: "Booking cannot be cancelled in its current state" }, { status: 400 });
    }

    const { data: updated, error } = await admin
      .from("bookings")
      .update({
        status: "cancelled",
        cancelled_at: new Date().toISOString(),
        cancellation_reason: parsed.data.notes || "Cancelled by customer",
      })
      .eq("id", id)
      .eq("status", booking.status)
      .select("*")
      .maybeSingle();

    if (error || !updated) {
      return NextResponse.json(
        { error: error?.message ?? "Booking status changed. Refresh and try again." },
        { status: 409 }
      );
    }

    if (booking.vendor?.owner_id) {
      await dispatchNotification({
        recipientId: booking.vendor.owner_id,
        type: "booking_update",
        title: `Booking ${booking.reference_code} cancelled`,
        body: `Customer cancelled request for "${booking.listing?.title ?? "listing"}" on ${booking.trip_date}.`,
        actionUrl: "/vendor/bookings",
      });
    }

    return NextResponse.json({ booking: updated });
  }

  // Approve, decline, complete -> operator (vendor) or admin only
  if (!isOwningVendor && !isAdmin) {
    return NextResponse.json(
      { error: "Only the listing operator or admin can review this booking" },
      { status: 403 }
    );
  }

  if (
    (action === "approve" || action === "decline") &&
    booking.status !== "pending_approval"
  ) {
    return NextResponse.json({ error: "Only pending requests can be approved or declined." }, { status: 409 });
  }
  if (action === "complete" && booking.status !== "approved") {
    return NextResponse.json({ error: "Only approved bookings can be completed." }, { status: 409 });
  }

  const nextStatus =
    action === "approve"
      ? "approved"
      : action === "decline"
        ? "declined"
        : "completed";

  const { data: updated, error } = await admin
    .from("bookings")
    .update({
      status: nextStatus,
      vendor_response_notes: parsed.data.notes ?? booking.vendor_response_notes,
      reviewed_by: auth.userId,
      reviewed_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("status", booking.status)
    .select("*")
    .maybeSingle();

  if (error || !updated) {
    return NextResponse.json(
      { error: error?.message ?? "Booking status changed. Refresh and try again." },
      { status: 409 }
    );
  }

  const { data: customerProfile } =
    nextStatus === "approved"
      ? await admin.from("profiles").select("email").eq("id", booking.customer_id).maybeSingle()
      : { data: null };
  await dispatchNotification({
    recipientId: booking.customer_id,
    type: "booking_update",
    title:
      nextStatus === "approved"
        ? `Booking confirmed: ${booking.reference_code}`
        : `Booking ${booking.reference_code} ${nextStatus}`,
    body: `${
      nextStatus === "approved" ? "The operator confirmed" : `The operator ${nextStatus}`
    } your request for "${booking.listing?.title ?? "trip"}" on ${booking.trip_date}.${
      parsed.data.notes ? ` Note: ${parsed.data.notes}` : ""
    }`,
    actionUrl: "/bookings",
    sendEmail: nextStatus === "approved",
    recipientEmail: customerProfile?.email ?? undefined,
  });

  if (isAdmin) {
    await writeAuditLog({
      actorId: auth.userId,
      actorEmail: auth.email,
      actorRole: auth.profile.role,
      action: `booking.${action}`,
      entityType: "booking",
      entityId: id,
      details: { reference_code: booking.reference_code, notes: parsed.data.notes ?? null },
    });
  }

  return NextResponse.json({ booking: updated });
}
