import { headers } from "next/headers";
import { KarachiHutsSearch } from "@/components/search/KarachiHutsSearch";
import { getCalendarDateInTimeZone } from "@/lib/utils";
import { getCustomerSearchArea } from "@/lib/services/customer-location.service";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Beach Huts Near You",
  description: "Search approved local beach huts by currency, capacity, facilities, and dates.",
};

export default async function KarachiBeachHutsPage() {
  const localArea = getCustomerSearchArea(await headers());
  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 pb-24 sm:px-6 lg:px-8">
      <header className="space-y-2">
        <p className="text-xs font-bold uppercase tracking-wider text-teal-700">
          Local stays and experiences
        </p>
        <h1 className="font-display text-2xl font-bold text-slate-950 sm:text-3xl">
          Beach Huts Near You
        </h1>
        <p className="max-w-3xl text-sm text-slate-600">
          Search admin-approved huts in your current local marketplace area. Each listing shows safety
          only when weather can be evaluated at its verified coordinates.
        </p>
      </header>
      <KarachiHutsSearch
        today={getCalendarDateInTimeZone("UTC")}
        locationAvailable={Boolean(localArea)}
        locationSource={localArea?.source ?? null}
      />
    </div>
  );
}
