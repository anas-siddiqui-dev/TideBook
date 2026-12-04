import { NextResponse } from "next/server";
import { requireRole } from "@/lib/services/auth.service";
import { dispatchNotification } from "@/lib/services/notification.service";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { listingSchema } from "@/lib/validators/listing";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(["vendor", "admin"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = listingSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid listing update" },
      { status: 400 }
    );
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Supabase service role not configured" }, { status: 503 });
  }

  const { data: existing } = await admin
    .from("listings")
    .select("*, vendor:vendors(owner_id)")
    .eq("id", id)
    .maybeSingle();

  if (!existing) {
    return NextResponse.json({ error: "Listing not found" }, { status: 404 });
  }

  const isAdmin = auth.context.profile.role === "admin";
  if (!isAdmin && existing.vendor?.owner_id !== auth.context.userId) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { data: destination, error: destinationError } = await admin
    .from("destinations")
    .select("is_active")
    .eq("id", parsed.data.destination_id)
    .maybeSingle();
  if (destinationError) {
    return NextResponse.json({ error: "Could not verify the listing destination." }, { status: 503 });
  }
  if (!destination?.is_active) {
    return NextResponse.json({ error: "Select an existing active destination." }, { status: 400 });
  }

  const locationChanged =
    existing.latitude !== (parsed.data.latitude ?? null) ||
    existing.longitude !== (parsed.data.longitude ?? null) ||
    existing.country_code !== (parsed.data.country_code ?? null) ||
    existing.locality !== (parsed.data.locality ?? null) ||
    existing.admin_area !== (parsed.data.admin_area ?? null);
  const destinationChanged =
    existing.destination_id !== parsed.data.destination_id ||
    existing.category !== parsed.data.category;
  const sendForReview =
    !isAdmin &&
    existing.approval_status === "approved" &&
    (locationChanged || destinationChanged);
  const { data: listing, error } = await admin
    .from("listings")
    .update({
      destination_id: parsed.data.destination_id,
      title: parsed.data.title,
      category: parsed.data.category,
      summary: parsed.data.summary,
      description: parsed.data.description,
      price_amount: parsed.data.price_amount,
      price_unit: parsed.data.price_unit,
      currency: parsed.data.currency,
      capacity: parsed.data.capacity,
      min_experience_level: parsed.data.min_experience_level,
      amenities: parsed.data.amenities,
      safety_equipment: parsed.data.safety_equipment,
      cancellation_policy: parsed.data.cancellation_policy,
      meeting_point: parsed.data.meeting_point,
      is_available: parsed.data.is_available,
      country_code: parsed.data.country_code ?? null,
      locality: parsed.data.locality ?? null,
      admin_area: parsed.data.admin_area ?? null,
      latitude: parsed.data.latitude ?? null,
      longitude: parsed.data.longitude ?? null,
      time_zone: parsed.data.time_zone ?? null,
      ...(locationChanged ? { location_verified: false } : {}),
      ...(sendForReview
        ? { approval_status: "pending" }
        : {}),
    })
    .eq("id", id)
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  if (sendForReview && listing) {
    const [{ data: admins }, { data: vendor }] = await Promise.all([
      admin.from("profiles").select("id").eq("role", "admin"),
      admin
        .from("vendors")
        .select("owner_id, contact_email, business_name")
        .eq("id", existing.vendor_id)
        .maybeSingle(),
    ]);
    for (const administrator of admins ?? []) {
      await dispatchNotification({
        recipientId: administrator.id,
        type: "admin_alert",
        title: `Listing Pending Approval: ${listing.title}`,
        body: `${vendor?.business_name ?? "An operator"} updated a listing that now requires admin review.`,
        actionUrl: "/admin/listings",
      });
    }
    if (vendor) {
      await dispatchNotification({
        recipientId: vendor.owner_id,
        type: "system",
        title: `Listing submitted for review: ${listing.title}`,
        body: "Your listing changes are under admin review and will not appear in public search until approved.",
        actionUrl: `/vendor/listings/${listing.id}/edit`,
        sendEmail: true,
        recipientEmail: vendor.contact_email,
      });
    }
  }

  return NextResponse.json({ listing });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(["vendor", "admin"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id } = await context.params;
  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Supabase service role not configured" }, { status: 503 });
  }

  const { data: existing } = await admin
    .from("listings")
    .select("id, vendor:vendors(owner_id)")
    .eq("id", id)
    .maybeSingle();

  if (!existing) {
    return NextResponse.json({ error: "Listing not found" }, { status: 404 });
  }

  const isAdmin = auth.context.profile.role === "admin";
  const ownerId = (existing.vendor as unknown as { owner_id?: string } | null)?.owner_id;
  if (!isAdmin && ownerId !== auth.context.userId) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { error } = await admin.from("listings").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  return NextResponse.json({ deleted: true });
}
