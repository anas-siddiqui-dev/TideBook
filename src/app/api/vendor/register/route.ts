import { NextResponse } from "next/server";
import { getCurrentAuthContext } from "@/lib/services/auth.service";
import { dispatchNotification } from "@/lib/services/notification.service";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { slugify } from "@/lib/utils";
import { vendorRegistrationSchema } from "@/lib/validators/vendor";

export async function POST(request: Request) {
  const auth = await getCurrentAuthContext();
  if (!auth) {
    return NextResponse.json({ error: "Sign in before registering as an operator" }, { status: 401 });
  }

  if (auth.vendor) {
    return NextResponse.json(
      { error: "You already have an operator profile on TideBook." },
      { status: 409 }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = vendorRegistrationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid operator registration fields" },
      { status: 400 }
    );
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Supabase service role not configured" }, { status: 503 });
  }

  const { data: approvalSetting } = await admin
    .from("platform_settings")
    .select("value")
    .eq("key", "require_vendor_approval")
    .maybeSingle();

  const requireApproval = approvalSetting?.value !== false;
  const initialStatus = requireApproval ? "pending" : "approved";
  const slug = `${slugify(parsed.data.business_name)}-${auth.userId.slice(0, 6)}`;

  const { data: vendor, error } = await admin
    .from("vendors")
    .insert({
      owner_id: auth.userId,
      business_name: parsed.data.business_name,
      slug,
      description: parsed.data.description,
      contact_email: parsed.data.contact_email,
      contact_phone: parsed.data.contact_phone,
      whatsapp_number: parsed.data.whatsapp_number ?? parsed.data.contact_phone,
      pickup_location: parsed.data.pickup_location ?? parsed.data.base_location,
      license_number: parsed.data.license_number ?? null,
      base_location: parsed.data.base_location,
      destination_id: parsed.data.destination_id,
      country_code: parsed.data.country_code ?? null,
      locality: parsed.data.locality ?? null,
      admin_area: parsed.data.admin_area ?? null,
      latitude: parsed.data.latitude ?? null,
      longitude: parsed.data.longitude ?? null,
      service_radius_m: parsed.data.service_radius_m,
      location_verified: false,
      contact_email_public: parsed.data.contact_email_public,
      contact_phone_public: parsed.data.contact_phone_public,
      whatsapp_public: parsed.data.whatsapp_public,
      pickup_location_public: parsed.data.pickup_location_public,
      status: initialStatus,
    })
    .select("*")
    .single();

  if (error || !vendor) {
    return NextResponse.json({ error: error?.message || "Failed to register operator" }, { status: 400 });
  }

  // Upgrade customer role -> vendor (never touches admin)
  if (auth.profile.role === "customer") {
    await admin.from("profiles").update({ role: "vendor" }).eq("id", auth.userId);
  }

  // Notify admins of new vendor application
  const { data: admins } = await admin
    .from("profiles")
    .select("id")
    .eq("role", "admin");

  for (const adm of admins ?? []) {
    await dispatchNotification({
      recipientId: adm.id,
      type: "admin_alert",
      title: `New Operator Application: ${vendor.business_name}`,
      body: `${vendor.business_name} (${vendor.base_location}) registered and is ${initialStatus}.`,
      actionUrl: "/admin/vendors",
    });
  }

  await dispatchNotification({
    recipientId: auth.userId,
    type: "system",
    title: "Welcome to TideBook Operator Portal",
    body:
      initialStatus === "pending"
        ? `Your operator profile for ${vendor.business_name} was submitted and is awaiting admin review.`
        : `Your operator profile for ${vendor.business_name} is active.`,
    actionUrl: "/vendor",
    sendEmail: true,
    recipientEmail: vendor.contact_email,
  });

  return NextResponse.json({ vendor }, { status: 201 });
}

export async function PATCH(request: Request) {
  const auth = await getCurrentAuthContext();
  if (!auth || !auth.vendor) {
    return NextResponse.json({ error: "Vendor profile required" }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const parsed = vendorRegistrationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid operator fields" },
      { status: 400 }
    );
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Supabase service role not configured" }, { status: 503 });
  }

  const locationChanged =
    auth.vendor.latitude !== (parsed.data.latitude ?? null) ||
    auth.vendor.longitude !== (parsed.data.longitude ?? null);
  const { data: vendor, error } = await admin
    .from("vendors")
    .update({
      business_name: parsed.data.business_name,
      description: parsed.data.description,
      contact_email: parsed.data.contact_email,
      contact_phone: parsed.data.contact_phone,
      whatsapp_number: parsed.data.whatsapp_number ?? parsed.data.contact_phone,
      pickup_location: parsed.data.pickup_location ?? parsed.data.base_location,
      license_number: parsed.data.license_number ?? null,
      base_location: parsed.data.base_location,
      destination_id: parsed.data.destination_id,
      country_code: parsed.data.country_code ?? null,
      locality: parsed.data.locality ?? null,
      admin_area: parsed.data.admin_area ?? null,
      latitude: parsed.data.latitude ?? null,
      longitude: parsed.data.longitude ?? null,
      service_radius_m: parsed.data.service_radius_m,
      ...(locationChanged ? { location_verified: false } : {}),
      contact_email_public: parsed.data.contact_email_public,
      contact_phone_public: parsed.data.contact_phone_public,
      whatsapp_public: parsed.data.whatsapp_public,
      pickup_location_public: parsed.data.pickup_location_public,
    })
    .eq("id", auth.vendor.id)
    .eq("owner_id", auth.userId)
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ vendor });
}
