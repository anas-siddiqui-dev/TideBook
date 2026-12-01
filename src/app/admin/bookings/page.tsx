import { requireAdminPage } from "@/lib/services/admin-guard";
import { getAdminOverviewData } from "@/lib/services/admin.service";
import { AdminNav } from "@/components/admin/AdminNav";
import { SafetyBadge } from "@/components/ui/SafetyBadge";
import { formatCurrency } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function AdminBookingsPage() {
  const guard = await requireAdminPage("/admin/bookings");
  if (!guard.configured || guard.forbidden) return null;
  const data = await getAdminOverviewData();

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 pb-24 space-y-6">
      <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-950">
        Bookings & Enquiries Oversight
      </h1>
      <AdminNav />
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">
            <tr>
              <th className="px-4 py-3">Ref</th>
              <th className="px-4 py-3">Listing / Operator</th>
              <th className="px-4 py-3">Traveler</th>
              <th className="px-4 py-3">Trip Date</th>
              <th className="px-4 py-3">Sea Gate</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {(data?.bookings ?? []).map((b) => (
              <tr key={b.id}>
                <td className="px-4 py-3 font-mono text-xs font-bold">{b.reference_code}</td>
                <td className="px-4 py-3">
                  <p className="font-semibold text-slate-900">{b.listing?.title}</p>
                  <p className="text-xs text-slate-500">
                    {b.vendor?.business_name} · {formatCurrency(Number(b.total_amount), b.currency)}
                  </p>
                </td>
                <td className="px-4 py-3 text-xs text-slate-700">
                  {b.customer?.full_name || b.customer?.email}
                </td>
                <td className="px-4 py-3 text-xs text-slate-700">{b.trip_date}</td>
                <td className="px-4 py-3">
                  <SafetyBadge status={b.safety_status_at_booking} compact />
                </td>
                <td className="px-4 py-3 text-xs font-semibold capitalize text-slate-800">
                  {b.status.replace("_", " ")}
                </td>
              </tr>
            ))}
            {(data?.bookings ?? []).length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                  No bookings recorded yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
