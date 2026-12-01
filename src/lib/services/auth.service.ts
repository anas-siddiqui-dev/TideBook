import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { Profile, UserRole, Vendor } from "@/types/database";

export interface AuthContext {
  userId: string;
  email: string;
  profile: Profile;
  vendor: Vendor | null;
}

export async function getCurrentAuthContext(): Promise<AuthContext | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .single<Profile>();

  if (!profile || profile.is_suspended) return null;

  const { data: vendor } = await supabase
    .from("vendors")
    .select("*")
    .eq("owner_id", user.id)
    .maybeSingle<Vendor>();

  return {
    userId: user.id,
    email: user.email || profile.email,
    profile,
    vendor: vendor ?? null,
  };
}

export async function requireRole(
  allowedRoles: UserRole[]
): Promise<{ context: AuthContext } | { error: string; status: number }> {
  const context = await getCurrentAuthContext();
  if (!context) {
    return { error: "Authentication required", status: 401 };
  }
  if (!allowedRoles.includes(context.profile.role)) {
    return { error: "Insufficient permissions for this action", status: 403 };
  }
  return { context };
}

export async function writeAuditLog(entry: {
  actorId: string | null;
  actorEmail: string | null;
  actorRole: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  details?: Record<string, unknown>;
}) {
  const admin = createSupabaseAdminClient();
  if (!admin) return;

  await admin.from("audit_logs").insert({
    actor_id: entry.actorId,
    actor_email: entry.actorEmail,
    actor_role: entry.actorRole,
    action: entry.action,
    entity_type: entry.entityType,
    entity_id: entry.entityId ?? null,
    details: entry.details ?? {},
  });
}
