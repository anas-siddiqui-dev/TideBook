import { NextResponse } from "next/server";
import { requireRole, writeAuditLog } from "@/lib/services/auth.service";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { manualSafetyOverrideSchema } from "@/lib/validators/safety";

export async function POST(request: Request) {
  const auth = await requireRole(["admin"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const body = await request.json().catch(() => null);
  const parsed = manualSafetyOverrideSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid override payload" },
      { status: 400 }
    );
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Supabase service role not configured" }, { status: 503 });
  }

  const { data: manualSource } = await admin
    .from("safety_sources")
    .select("id, name")
    .eq("provider_type", "manual_operator")
    .maybeSingle();

  const nowIso = new Date().toISOString();

  const { data: statusRow, error } = await admin
    .from("safety_statuses")
    .insert({
      destination_id: parsed.data.destination_id,
      category: parsed.data.category,
      status: parsed.data.status,
      explanation: parsed.data.explanation,
      warnings: parsed.data.warnings,
      recommended_action: parsed.data.recommended_action,
      source_id: manualSource?.id ?? null,
      source_name: manualSource?.name ?? "Harbor Master / Admin Manual Override",
      is_live_verified: parsed.data.status !== "UNAVAILABLE",
      wind_knots: parsed.data.wind_knots ?? null,
      wave_meters: parsed.data.wave_meters ?? null,
      swell_meters: parsed.data.swell_meters ?? null,
      observed_at: nowIso,
      updated_by: auth.context.userId,
    })
    .select("*")
    .single();

  if (error || !statusRow) {
    return NextResponse.json({ error: error?.message || "Failed to apply override" }, { status: 400 });
  }

  await writeAuditLog({
    actorId: auth.context.userId,
    actorEmail: auth.context.email,
    actorRole: auth.context.profile.role,
    action: "safety_status.manual_override",
    entityType: "safety_status",
    entityId: statusRow.id,
    details: parsed.data,
  });

  return NextResponse.json({ status: statusRow }, { status: 201 });
}
