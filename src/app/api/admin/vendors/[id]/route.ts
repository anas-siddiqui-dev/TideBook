import { NextResponse } from "next/server";
import { requireRole, writeAuditLog } from "@/lib/services/auth.service";
import { dispatchNotification } from "@/lib/services/notification.service";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { vendorModerationSchema } from "@/lib/validators/admin";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(["admin"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = vendorModerationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid moderation payload" },
      { status: 400 }
    );
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Supabase service role not configured" }, { status: 503 });
  }

  const { data: currentVendor, error: currentVendorError } = await admin
    .from("vendors")
    .select("latitude, longitude")
    .eq("id", id)
    .maybeSingle();

  if (currentVendorError || !currentVendor) {
    return NextResponse.json({ error: "Vendor not found" }, { status: 404 });
  }

  const hasCoordinates =
    currentVendor.latitude != null && currentVendor.longitude != null;
  if (parsed.data.status === "approved" && hasCoordinates && !parsed.data.location_verified) {
    return NextResponse.json(
      { error: "Review the map location and confirm it before approving this operator." },
      { status: 400 }
    );
  }

  const { data: vendor, error } = await admin
    .from("vendors")
    .update({
      status: parsed.data.status,
      location_verified:
        parsed.data.status === "approved" &&
        hasCoordinates &&
        parsed.data.location_verified === true,
      rejection_reason:
        parsed.data.status === "rejected" || parsed.data.status === "suspended"
          ? parsed.data.rejection_reason ?? null
          : null,
      approved_by: parsed.data.status === "approved" ? auth.context.userId : null,
      approved_at: parsed.data.status === "approved" ? new Date().toISOString() : null,
    })
    .eq("id", id)
    .select("*")
    .single();

  if (error || !vendor) {
    return NextResponse.json({ error: error?.message || "Vendor not found" }, { status: 404 });
  }

  await Promise.all([
    dispatchNotification({
      recipientId: vendor.owner_id,
      type: "vendor_alert",
      title: `Operator status updated: ${vendor.status.toUpperCase()}`,
      body:
        vendor.status === "approved"
          ? `Your operator account "${vendor.business_name}" is approved and ready to publish listings.`
          : `Your operator account "${vendor.business_name}" status is now ${vendor.status}.${
              vendor.rejection_reason ? ` Reason: ${vendor.rejection_reason}` : ""
            }`,
      actionUrl: "/vendor",
      sendEmail: true,
      recipientEmail: vendor.contact_email,
    }),
    writeAuditLog({
      actorId: auth.context.userId,
      actorEmail: auth.context.email,
      actorRole: auth.context.profile.role,
      action: `vendor.${parsed.data.status}`,
      entityType: "vendor",
      entityId: id,
      details: {
        business_name: vendor.business_name,
        rejection_reason: parsed.data.rejection_reason ?? null,
      },
    }),
  ]);

  return NextResponse.json({ vendor });
}
