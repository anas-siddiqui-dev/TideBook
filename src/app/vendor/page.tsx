import Link from "next/link";
import { redirect } from "next/navigation";
import { Plus, AlertTriangle } from "lucide-react";
import { getCurrentAuthContext } from "@/lib/services/auth.service";
import { getVendorDashboardData } from "@/lib/services/vendor.service";
import { getIntegrationStatus } from "@/lib/env";
import { SetupBanner } from "@/components/ui/SetupBanner";
import { VendorNav } from "@/components/vendor/VendorNav";
import { VendorBookingsClient } from "@/components/vendor/VendorBookingsClient";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Operator Dashboard",
};

export default async function VendorDashboardPage() {
  const status = getIntegrationStatus();
  if (!status.supabaseConfigured) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-10 pb-24 space-y-6">
        <h1 className="font-display text-2xl font-bold">Operator Portal</h1>
        <SetupBanner status={status} />
      </div>
    );
  }

  const auth = await getCurrentAuthContext();
  if (!auth) redirect("/login?next=/vendor");

  const data = await getVendorDashboardData(auth.userId);
  if (!data?.vendor) {
    redirect("/vendor/register");
  }

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 pb-24 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-teal-700">
            Operator Portal · {data.vendor.status.toUpperCase()}
          </span>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-950">
            {data.vendor.business_name}
          </h1>
        </div>
        <Link
          href="/vendor/listings/new"
          className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#0A2540] px-4 text-sm font-semibold text-white hover:bg-[#113a63]"
        >
          <Plus className="h-4 w-4" />
          New Listing
        </Link>
      </div>

      <VendorNav />

      {data.vendor.status !== "approved" && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950 flex items-start gap-3">
          <AlertTriangle className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">Operator Status: {data.vendor.status.toUpperCase()}</p>
            <p className="text-xs mt-0.5">
              {data.vendor.status === "pending"
                ? "Your operator application is awaiting admin review. You can draft listings now; they become publicly bookable once approved."
                : data.vendor.rejection_reason || "Contact an administrator for account review."}
            </p>
          </div>
        </div>
      )}

      {/* Real DB-backed stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Total Listings</p>
          <p className="text-2xl font-bold text-slate-950 mt-1">{data.stats?.totalListings ?? 0}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Approved Listings</p>
          <p className="text-2xl font-bold text-emerald-700 mt-1">
            {data.stats?.approvedListings ?? 0}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Pending Requests</p>
          <p className="text-2xl font-bold text-amber-700 mt-1">
            {data.stats?.pendingRequests ?? 0}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Approved Trips</p>
          <p className="text-2xl font-bold text-teal-700 mt-1">
            {data.stats?.approvedBookings ?? 0}
          </p>
        </div>
      </div>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-bold text-slate-950">
            Recent Customer Requests
          </h2>
          <Link href="/vendor/bookings" className="text-xs font-semibold text-teal-700 hover:underline">
            View all →
          </Link>
        </div>
        <VendorBookingsClient bookings={data.bookings.slice(0, 5)} />
      </section>
    </div>
  );
}
