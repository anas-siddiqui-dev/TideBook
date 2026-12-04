import { NextResponse } from "next/server";
import { requireRole } from "@/lib/services/auth.service";
import { dispatchNotification } from "@/lib/services/notification.service";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { slugify } from "@/lib/utils";
import { listingSchema } from "@/lib/validators/listing";

export async function POST(request: Request) {
  const auth = await requireRole(["vendor", "admin"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const vendor = auth.context.vendor;
  if (!vendor) {
    return NextResponse.json({ error: "Complete operator onboarding first" }, { status: 400 });
  }
  if (vendor.status === "suspended" || vendor.status === "rejected") {
    return NextResponse.json(
      { error: "Suspended or rejected operators cannot create listings" },
      { status: 403 }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = listingSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid listing fields" },
      { status: 400 }
    );
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Supabase service role not configured" }, { status: 503 });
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

  const approvalStatus =
    auth.context.profile.role === "admin" ? "approved" : "pending";
  const slug = `${slugify(parsed.data.title)}-${Date.now().toString(36).slice(-5)}`;

  const { data: listing, error } = await admin
    .from("listings")
    .insert({
      vendor_id: vendor.id,
      destination_id: parsed.data.destination_id,
      slug,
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
      location_verified: false,
      approval_status: approvalStatus,
    })
    .select("*")
    .single();

  if (error || !listing) {
    return NextResponse.json({ error: error?.message || "Failed to create listing" }, { status: 400 });
  }

  if (approvalStatus === "pending") {
    const { data: admins } = await admin.from("profiles").select("id").eq("role", "admin");
    for (const adm of admins ?? []) {
      await dispatchNotification({
        recipientId: adm.id,
        type: "admin_alert",
        title: `Listing Pending Approval: ${listing.title}`,
        body: `${vendor.business_name} submitted a new ${listing.category} listing.`,
        actionUrl: "/admin/listings",
      });
    }
  }

  await dispatchNotification({
    recipientId: auth.context.userId,
    type: "system",
    title:
      approvalStatus === "pending"
        ? `Listing submitted for review: ${listing.title}`
        : `Listing is live: ${listing.title}`,
    body:
      approvalStatus === "pending"
        ? `Your listing was submitted and is under admin review. It will not appear in public search until approved.`
        : `Your listing was created and is approved for customer requests.`,
    actionUrl: `/vendor/listings/${listing.id}/edit`,
    sendEmail: true,
    recipientEmail: vendor.contact_email,
  });

  return NextResponse.json({ listing }, { status: 201 });
}
