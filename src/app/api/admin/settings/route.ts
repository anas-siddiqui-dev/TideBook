import { NextResponse } from "next/server";
import { requireRole, writeAuditLog } from "@/lib/services/auth.service";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { platformSettingUpdateSchema } from "@/lib/validators/admin";

export async function PATCH(request: Request) {
  const auth = await requireRole(["admin"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const body = await request.json().catch(() => null);
  const parsed = platformSettingUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid setting payload" }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Supabase service role not configured" }, { status: 503 });
  }

  const { data: setting, error } = await admin
    .from("platform_settings")
    .update({
      value: parsed.data.value,
      updated_by: auth.context.userId,
      updated_at: new Date().toISOString(),
    })
    .eq("key", parsed.data.key)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  await writeAuditLog({
    actorId: auth.context.userId,
    actorEmail: auth.context.email,
    actorRole: auth.context.profile.role,
    action: "platform_setting.update",
    entityType: "platform_setting",
    entityId: parsed.data.key,
    details: { value: parsed.data.value },
  });

  return NextResponse.json({ setting });
}
