import { requireAdminPage } from "@/lib/services/admin-guard";
import { getAdminOverviewData } from "@/lib/services/admin.service";
import { AdminNav } from "@/components/admin/AdminNav";
import { formatTimestamp } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function AdminAuditPage() {
  const guard = await requireAdminPage("/admin/audit");
  if (!guard.configured || guard.forbidden) return null;
  const data = await getAdminOverviewData();

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 pb-24 space-y-6">
      <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-950">
        Administrative Audit Logs
      </h1>
      <AdminNav />
      <div className="space-y-2">
        {(data?.auditLogs ?? []).map((log) => (
          <div
            key={log.id}
            className="rounded-2xl border border-slate-200 bg-white p-4 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2"
          >
            <div className="space-y-0.5">
              <p className="font-mono font-bold text-slate-900">
                {log.action}{" "}
                <span className="font-normal text-slate-500">
                  ({log.entity_type} {log.entity_id ?? ""})
                </span>
              </p>
              <p className="text-slate-600">
                Actor: {log.actor_email || log.actor_id || "system"} ({log.actor_role || "system"})
              </p>
            </div>
            <span className="text-slate-400 shrink-0">{formatTimestamp(log.created_at)}</span>
          </div>
        ))}
        {(data?.auditLogs ?? []).length === 0 && (
          <p className="text-sm text-slate-500">No administrative actions logged yet.</p>
        )}
      </div>
    </div>
  );
}
