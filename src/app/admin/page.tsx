import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { requireAdminPage } from "@/lib/services/admin-guard";
import { getAdminOverviewData } from "@/lib/services/admin.service";
import { SetupBanner } from "@/components/ui/SetupBanner";
import { AdminNav } from "@/components/admin/AdminNav";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Admin Overview",
};

export default async function AdminOverviewPage() {
  const guard = await requireAdminPage("/admin");
  if (!guard.configured) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-10 pb-24 space-y-6">
        <h1 className="font-display text-2xl font-bold">Admin Console</h1>
        <SetupBanner status={guard.envStatus} />
      </div>
    );
  }
  if (guard.forbidden) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center space-y-3">
        <ShieldAlert className="mx-auto h-10 w-10 text-rose-600" />
        <h1 className="font-display text-2xl font-bold text-slate-950">403 · Admin Access Required</h1>
        <p className="text-sm text-slate-600">
          This area is restricted to TideBook administrators. Public admin registration is disabled.
        </p>
        <Link href="/" className="inline-block text-sm font-semibold text-teal-700 underline">
          Return home
        </Link>
      </div>
    );
  }

  const data = await getAdminOverviewData();
  const m = data?.metrics;

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 pb-24 space-y-6">
      <div>
        <span className="text-xs font-bold uppercase tracking-wider text-teal-700">
          TideBook Administration
        </span>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-950">
          Platform Overview & Safety Governance
        </h1>
      </div>

      <AdminNav />

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        {[
          { label: "Total Users", value: m?.totalUsers ?? 0 },
          { label: "Pending Operators", value: m?.pendingVendors ?? 0 },
          { label: "Approved Operators", value: m?.approvedVendors ?? 0 },
          { label: "Pending Listings", value: m?.pendingListings ?? 0 },
          { label: "Approved Listings", value: m?.approvedListings ?? 0 },
          { label: "Total Bookings", value: m?.totalBookings ?? 0 },
        ].map((card) => (
          <div key={card.label} className="rounded-2xl border border-slate-200 bg-white p-4">
            <p className="text-xs text-slate-500">{card.label}</p>
            <p className="text-2xl font-bold text-slate-950 mt-1">{card.value}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Link
          href="/admin/safety"
          className="rounded-2xl border border-teal-200 bg-teal-50 p-5 hover:bg-teal-100 transition-colors"
        >
          <p className="font-display text-lg font-bold text-teal-950">
            Sea-Condition Rules & Live Telemetry Sync →
          </p>
          <p className="text-xs text-teal-800 mt-1">
            Sync Open-Meteo Marine readings, adjust GO/CAUTION/NO-GO limits, or apply harbor master overrides.
          </p>
        </Link>
        <Link
          href="/admin/vendors"
          className="rounded-2xl border border-slate-200 bg-white p-5 hover:border-teal-300 transition-colors"
        >
          <p className="font-display text-lg font-bold text-slate-950">
            Operator & Listing Approvals →
          </p>
          <p className="text-xs text-slate-600 mt-1">
            {m?.pendingVendors ?? 0} pending operators and {m?.pendingListings ?? 0} pending listings awaiting review.
          </p>
        </Link>
      </div>
    </div>
  );
}
