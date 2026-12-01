import { NextResponse } from "next/server";
import { requireRole, writeAuditLog } from "@/lib/services/auth.service";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { userRoleUpdateSchema } from "@/lib/validators/admin";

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
  const parsed = userRoleUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid user update" },
      { status: 400 }
    );
  }

  if (id === auth.context.userId && parsed.data.role && parsed.data.role !== "admin") {
    return NextResponse.json(
      { error: "Administrators cannot demote their own active admin session." },
      { status: 400 }
    );
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Supabase service role not configured" }, { status: 503 });
  }

  const updateFields: Record<string, unknown> = {};
  if (parsed.data.role !== undefined) updateFields.role = parsed.data.role;
  if (parsed.data.is_suspended !== undefined) updateFields.is_suspended = parsed.data.is_suspended;

  const { data: user, error } = await admin
    .from("profiles")
    .update(updateFields)
    .eq("id", id)
    .select("*")
    .single();

  if (error || !user) {
    return NextResponse.json({ error: error?.message || "User not found" }, { status: 404 });
  }

  await writeAuditLog({
    actorId: auth.context.userId,
    actorEmail: auth.context.email,
    actorRole: auth.context.profile.role,
    action: "user.role_or_status_update",
    entityType: "profile",
    entityId: id,
    details: updateFields,
  });

  return NextResponse.json({ user });
}
