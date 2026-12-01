import { requireAdminPage } from "@/lib/services/admin-guard";
import { getAdminOverviewData } from "@/lib/services/admin.service";
import { AdminNav } from "@/components/admin/AdminNav";
import { AdminSettingsClient } from "@/components/admin/AdminSettingsClient";

export const dynamic = "force-dynamic";

export default async function AdminSettingsPage() {
  const guard = await requireAdminPage("/admin/settings");
  if (!guard.configured || guard.forbidden) return null;
  const data = await getAdminOverviewData();

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-8 pb-24 space-y-6">
      <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-950">
        Platform Settings & Integrations
      </h1>
      <AdminNav />

      <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-2 text-xs">
        <p className="font-bold text-sm text-slate-950">Detected Environment Integrations</p>
        <p>Supabase Auth & Postgres: {guard.envStatus.supabaseConfigured ? "Configured" : "Missing"}</p>
        <p>Gemini AI Smart Match: {guard.envStatus.geminiConfigured ? "Configured" : "Not configured (using deterministic matching)"}</p>
        <p>Stripe Payments: {guard.envStatus.stripeConfigured ? "Configured" : "Not configured (operator-approval hold active)"}</p>
        <p>Resend Email: {guard.envStatus.resendConfigured ? "Configured" : "Not configured (in-app notifications active)"}</p>
      </div>

      <AdminSettingsClient settings={data?.settings ?? []} />
    </div>
  );
}
