import { requireAdminPage } from "@/lib/services/admin-guard";
import { getSafetyOverviewData } from "@/lib/services/safety.service";
import { AdminNav } from "@/components/admin/AdminNav";
import { AdminSafetyClient } from "@/components/admin/AdminSafetyClient";

export const dynamic = "force-dynamic";

export default async function AdminSafetyPage() {
  const guard = await requireAdminPage("/admin/safety");
  if (!guard.configured || guard.forbidden) return null;
  const overview = await getSafetyOverviewData();

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 pb-24 space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-950">
          Sea Safety Engine & Telemetry Sources
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Manage Open-Meteo Marine sync, configurable safety rules, destinations, and manual harbor overrides.
        </p>
      </div>
      <AdminNav />
      <AdminSafetyClient
        destinations={overview.destinations}
        rules={overview.rules}
        history={overview.history}
      />
    </div>
  );
}
