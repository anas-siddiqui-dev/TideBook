import { NextResponse } from "next/server";
import { requireRole, writeAuditLog } from "@/lib/services/auth.service";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { safetyRuleSchema } from "@/lib/validators/safety";

export async function POST(request: Request) {
  const auth = await requireRole(["admin"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const body = await request.json().catch(() => null);
  const parsed = safetyRuleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid safety rule" },
      { status: 400 }
    );
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Supabase service role not configured" }, { status: 503 });
  }

  const payload = {
    name: parsed.data.name,
    category: parsed.data.category,
    caution_wind_knots: parsed.data.caution_wind_knots,
    nogo_wind_knots: parsed.data.nogo_wind_knots,
    caution_wave_meters: parsed.data.caution_wave_meters,
    nogo_wave_meters: parsed.data.nogo_wave_meters,
    caution_swell_meters: parsed.data.caution_swell_meters,
    nogo_swell_meters: parsed.data.nogo_swell_meters,
    max_data_age_minutes: parsed.data.max_data_age_minutes,
    is_active: parsed.data.is_active,
    updated_by: auth.context.userId,
  };

  const { data: rule, error } = parsed.data.id
    ? await admin.from("safety_rules").update(payload).eq("id", parsed.data.id).select("*").single()
    : await admin.from("safety_rules").insert(payload).select("*").single();

  if (error || !rule) {
    return NextResponse.json({ error: error?.message || "Failed to save rule" }, { status: 400 });
  }

  await writeAuditLog({
    actorId: auth.context.userId,
    actorEmail: auth.context.email,
    actorRole: auth.context.profile.role,
    action: parsed.data.id ? "safety_rule.update" : "safety_rule.create",
    entityType: "safety_rule",
    entityId: rule.id,
    details: payload,
  });

  return NextResponse.json({ rule });
}
