import Link from "next/link";
import { redirect } from "next/navigation";
import { Plus } from "lucide-react";
import { getCurrentAuthContext } from "@/lib/services/auth.service";
import { getVendorDashboardData } from "@/lib/services/vendor.service";
import { VendorNav } from "@/components/vendor/VendorNav";
import { VendorListingsClient } from "@/components/vendor/VendorListingsClient";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "My Listings | Operator",
};

export default async function VendorListingsPage() {
  const auth = await getCurrentAuthContext();
  if (!auth) redirect("/login?next=/vendor/listings");

  const data = await getVendorDashboardData(auth.userId);
  if (!data?.vendor) redirect("/vendor/register");

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 pb-24 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-950">
            Operator Listings
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Create, edit, upload photos, and block maintenance dates for your listings.
          </p>
        </div>
        <Link
          href="/vendor/listings/new"
          className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#0A2540] px-4 text-sm font-semibold text-white hover:bg-[#113a63]"
        >
          <Plus className="h-4 w-4" />
          New Listing
        </Link>
      </div>

      <VendorNav />
      <VendorListingsClient listings={data.listings} />
    </div>
  );
}
