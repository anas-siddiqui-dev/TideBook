import { NextResponse } from "next/server";
import { requireRole, writeAuditLog } from "@/lib/services/auth.service";
import { syncAllDestinationsSafety } from "@/lib/services/safety.service";
import { checkRateLimit } from "@/lib/rate-limit";

export async function POST() {
  const auth = await requireRole(["admin"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const rl = checkRateLimit(`safety-sync:${auth.context.userId}`, 10, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Sync rate limit reached." }, { status: 429 });
  }

  const result = await syncAllDestinationsSafety(auth.context.userId);
  await writeAuditLog({
    actorId: auth.context.userId,
    actorEmail: auth.context.email,
    actorRole: auth.context.profile.role,
    action: "safety.sync_open_meteo",
    entityType: "safety_statuses",
    details: { ok: result.ok, syncedCount: result.syncedCount, error: result.error ?? null },
  });

  if (!result.ok) {
    return NextResponse.json(result, { status: 502 });
  }
  return NextResponse.json(result);
}
