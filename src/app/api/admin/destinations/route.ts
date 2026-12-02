import { NextResponse } from "next/server";
import { requireRole, writeAuditLog } from "@/lib/services/auth.service";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { slugify } from "@/lib/utils";
import { destinationCreateSchema } from "@/lib/validators/admin";

export async function POST(request: Request) {
  const auth = await requireRole(["admin"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const body = await request.json().catch(() => null);
  const parsed = destinationCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid destination" },
      { status: 400 }
    );
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Supabase service role not configured" }, { status: 503 });
  }

  const slug = slugify(parsed.data.name);
  const { data: destination, error } = await admin
    .from("destinations")
    .insert({
      name: parsed.data.name,
      slug,
      region: parsed.data.region,
      country: parsed.data.country,
      country_code: parsed.data.country_code ?? null,
      locality: parsed.data.locality ?? null,
      admin_area: parsed.data.admin_area ?? null,
      time_zone: parsed.data.time_zone ?? null,
      default_currency: parsed.data.default_currency ?? null,
      latitude: parsed.data.latitude,
      longitude: parsed.data.longitude,
      description: parsed.data.description,
      best_season: parsed.data.best_season ?? null,
      is_featured: parsed.data.is_featured,
      is_active: true,
    })
    .select("*")
    .single();

  if (error || !destination) {
    return NextResponse.json({ error: error?.message || "Failed to create destination" }, { status: 400 });
  }

  // Initialize UNAVAILABLE safety statuses honestly for the new destination
  const categories = ["beach_hut", "boat", "jet_ski", "coastal_gear"] as const;
  await admin.from("safety_statuses").insert(
    categories.map((cat) => ({
      destination_id: destination.id,
      category: cat,
      status: "UNAVAILABLE",
      explanation: "Newly added destination awaiting initial marine telemetry sync.",
      warnings: ["No telemetry synced yet"],
      recommended_action: "Run Open-Meteo sync from Admin Safety Console.",
      source_name: "Open-Meteo Marine & Coastal Weather",
      is_live_verified: false,
      updated_by: auth.context.userId,
    }))
  );

  await writeAuditLog({
    actorId: auth.context.userId,
    actorEmail: auth.context.email,
    actorRole: auth.context.profile.role,
    action: "destination.create",
    entityType: "destination",
    entityId: destination.id,
    details: { name: destination.name, slug },
  });

  return NextResponse.json({ destination }, { status: 201 });
}
