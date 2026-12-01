import { redirect } from "next/navigation";
import { requireRole } from "@/lib/services/auth.service";
import { getIntegrationStatus } from "@/lib/env";

export async function requireAdminPage(path: string) {
  const envStatus = getIntegrationStatus();
  if (!envStatus.supabaseConfigured) {
    return { configured: false as const, envStatus };
  }

  const check = await requireRole(["admin"]);
  if ("error" in check) {
    if (check.status === 401) {
      redirect(`/login?next=${encodeURIComponent(path)}`);
    }
    return { configured: true as const, forbidden: true as const, envStatus };
  }

  return {
    configured: true as const,
    forbidden: false as const,
    context: check.context,
    envStatus,
  };
}
