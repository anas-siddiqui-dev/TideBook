import { NextResponse } from "next/server";
import { requireRole, writeAuditLog } from "@/lib/services/auth.service";
import { dispatchNotification } from "@/lib/services/notification.service";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { listingModerationSchema } from "@/lib/validators/admin";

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
  const parsed = listingModerationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid listing moderation payload" },
      { status: 400 }
    );
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Supabase service role not configured" }, { status: 503 });
  }

  const { data: currentListing, error: currentListingError } = await admin
    .from("listings")
    .select("latitude, longitude")
    .eq("id", id)
    .maybeSingle();

  if (currentListingError || !currentListing) {
    return NextResponse.json({ error: "Listing not found" }, { status: 404 });
  }

  const hasCoordinates =
    currentListing.latitude != null && currentListing.longitude != null;
  if (
    parsed.data.approval_status === "approved" &&
    hasCoordinates &&
    !parsed.data.location_verified
  ) {
    return NextResponse.json(
      { error: "Review the map location and confirm it before approving this listing." },
      { status: 400 }
    );
  }

  const { data: listing, error } = await admin
    .from("listings")
    .update({
      approval_status: parsed.data.approval_status,
      location_verified:
        parsed.data.approval_status === "approved" &&
        hasCoordinates &&
        parsed.data.location_verified === true,
      rejection_reason:
        parsed.data.approval_status === "rejected"
          ? parsed.data.rejection_reason ?? null
          : null,
    })
    .eq("id", id)
    .select("*, vendor:vendors(owner_id, business_name)")
    .single();

  if (error || !listing) {
    return NextResponse.json({ error: error?.message || "Listing not found" }, { status: 404 });
  }

  const ownerId = (listing.vendor as unknown as { owner_id?: string } | null)?.owner_id;
  if (ownerId) {
    await dispatchNotification({
      recipientId: ownerId,
      type: "vendor_alert",
      title: `Listing "${listing.title}" ${listing.approval_status}`,
      body: `An administrator updated "${listing.title}" to ${listing.approval_status}.${
        listing.rejection_reason ? ` Note: ${listing.rejection_reason}` : ""
      }`,
      actionUrl: "/vendor/listings",
    });
  }

  await writeAuditLog({
    actorId: auth.context.userId,
    actorEmail: auth.context.email,
    actorRole: auth.context.profile.role,
    action: `listing.${parsed.data.approval_status}`,
    entityType: "listing",
    entityId: id,
    details: { title: listing.title, rejection_reason: parsed.data.rejection_reason ?? null },
  });

  return NextResponse.json({ listing });
}
