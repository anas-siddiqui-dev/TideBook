import { redirect } from "next/navigation";
import { getCurrentAuthContext } from "@/lib/services/auth.service";
import { getVendorDashboardData } from "@/lib/services/vendor.service";
import { VendorNav } from "@/components/vendor/VendorNav";
import { VendorBookingsClient } from "@/components/vendor/VendorBookingsClient";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Customer Requests | Operator",
};

export default async function VendorBookingsPage() {
  const auth = await getCurrentAuthContext();
  if (!auth) redirect("/login?next=/vendor/bookings");

  const data = await getVendorDashboardData(auth.userId);
  if (!data?.vendor) redirect("/vendor/register");

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 pb-24 space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-950">
          Booking Requests & Enquiries
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Approve or decline incoming coastal requests based on fleet readiness and sea conditions.
        </p>
      </div>

      <VendorNav />
      <VendorBookingsClient bookings={data.bookings} />
    </div>
  );
}
