import { Suspense } from "react";
import { headers } from "next/headers";
import { searchListings } from "@/lib/services/matching.service";
import { getCustomerSearchArea } from "@/lib/services/customer-location.service";
import { getIntegrationStatus } from "@/lib/env";
import { SetupBanner } from "@/components/ui/SetupBanner";
import { ExploreClient } from "@/components/search/ExploreClient";
import type { ListingCategory } from "@/types/database";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Explore Coastal Trips",
};

export default async function ExplorePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const getStr = (k: string) => (typeof sp[k] === "string" ? sp[k] : undefined);
  const requestHeaders = await headers();
  const localArea = getCustomerSearchArea(requestHeaders);

  const catRaw = getStr("category") ?? "all";
  const category = (
    ["all", "beach_hut", "boat", "jet_ski", "coastal_gear"].includes(catRaw) ? catRaw : "all"
  ) as ListingCategory | "all";

  const sortRaw = getStr("sort") ?? "recommended";
  const sort = (
    ["recommended", "price_asc", "price_desc", "rating"].includes(sortRaw)
      ? sortRaw
      : "recommended"
  ) as "recommended" | "price_asc" | "price_desc" | "rating";
  const rawMinPrice = getStr("minPrice");
  const parsedMinPrice = rawMinPrice === undefined ? undefined : Number(rawMinPrice);
  const rawMaxPrice = getStr("maxPrice");
  const parsedMaxPrice = rawMaxPrice === undefined ? undefined : Number(rawMaxPrice);
  const rawCurrency = getStr("currency")?.trim();
  const currency =
    rawCurrency && /^[A-Za-z]{3}$/.test(rawCurrency) ? rawCurrency.toUpperCase() : undefined;

  const [integrationStatus, results] = await Promise.all([
    Promise.resolve(getIntegrationStatus()),
    searchListings({
      query: getStr("q"),
      category,
      guests: getStr("guests") ? Number(getStr("guests")) : undefined,
      minPrice:
        Number.isFinite(parsedMinPrice) && parsedMinPrice! >= 0 && currency
          ? parsedMinPrice
          : undefined,
      maxPrice:
        Number.isFinite(parsedMaxPrice) && parsedMaxPrice! >= 0 && currency
          ? parsedMaxPrice
          : undefined,
      currency,
      amenities: Array.isArray(sp.facility)
        ? sp.facility
        : typeof sp.facility === "string"
          ? [sp.facility]
          : [],
      startDate: getStr("startDate"),
      endDate: getStr("endDate"),
      localArea,
      sort,
      page: getStr("page") ? Number(getStr("page")) : 1,
      pageSize: 9,
    }),
  ]);

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 pb-24 space-y-6">
      <div className="space-y-1">
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-950">
          Explore Coastal Trips & Rentals
        </h1>
        <p className="text-sm text-slate-600">
          Discover approved listings near your current area. Location is used privately to keep results local.
        </p>
      </div>

      <SetupBanner status={integrationStatus} />

      <Suspense fallback={<div className="h-48 rounded-3xl bg-slate-100 animate-pulse" />}>
        <ExploreClient
          initialItems={results.items}
          initialTotal={results.total}
          initialPage={results.page}
          initialTotalPages={results.totalPages}
          configured={results.configured}
          searchError={results.error}
          locationAvailable={!results.locationRequired}
          locationSource={localArea?.source ?? null}
        />
      </Suspense>
    </div>
  );
}
