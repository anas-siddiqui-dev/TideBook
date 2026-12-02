import { Suspense } from "react";
import { searchListings } from "@/lib/services/matching.service";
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

  const catRaw = getStr("category") ?? "all";
  const category = (
    ["all", "beach_hut", "boat", "jet_ski", "coastal_gear"].includes(catRaw) ? catRaw : "all"
  ) as ListingCategory | "all";

  const safetyRaw = getStr("safety") ?? "ALL";
  const safety = (
    ["ALL", "GO", "CAUTION"].includes(safetyRaw) ? safetyRaw : "ALL"
  ) as "ALL" | "GO" | "CAUTION";

  const sortRaw = getStr("sort") ?? "recommended";
  const sort = (
    ["recommended", "price_asc", "price_desc", "rating"].includes(sortRaw)
      ? sortRaw
      : "recommended"
  ) as "recommended" | "price_asc" | "price_desc" | "rating";
  const nearLat = Number(getStr("nearLat"));
  const nearLon = Number(getStr("nearLon"));
  const radiusKm = Number(getStr("radiusKm"));
  const validNearPoint =
    Number.isFinite(nearLat) &&
    Number.isFinite(nearLon) &&
    nearLat >= -90 &&
    nearLat <= 90 &&
    nearLon >= -180 &&
    nearLon <= 180;
  const validRadius = Number.isFinite(radiusKm) && radiusKm >= 1 && radiusKm <= 500;
  const validNearSearch = validNearPoint && validRadius;
  const rawMaxPrice = getStr("maxPrice");
  const parsedMaxPrice = rawMaxPrice === undefined ? undefined : Number(rawMaxPrice);
  const rawCurrency = getStr("currency")?.trim();
  const currency =
    rawCurrency && /^[A-Za-z]{3}$/.test(rawCurrency) ? rawCurrency.toUpperCase() : undefined;

  const [integrationStatus, results] = await Promise.all([
    Promise.resolve(getIntegrationStatus()),
    searchListings({
      query: getStr("q"),
      destinationId: getStr("destinationId"),
      category,
      safety,
      guests: getStr("guests") ? Number(getStr("guests")) : undefined,
      maxPrice:
        Number.isFinite(parsedMaxPrice) && parsedMaxPrice! >= 0 && currency
          ? parsedMaxPrice
          : undefined,
      currency,
      latitude: validNearSearch ? nearLat : undefined,
      longitude: validNearSearch ? nearLon : undefined,
      radiusKm: validNearSearch ? radiusKm : undefined,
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
          Filter approved beach huts, boats, and jet skis by destination, capacity, budget, and live Sea Gate status.
        </p>
      </div>

      <SetupBanner status={integrationStatus} />

      <Suspense fallback={<div className="h-48 rounded-3xl bg-slate-100 animate-pulse" />}>
        <ExploreClient
          initialItems={results.items}
          initialTotal={results.total}
          initialPage={results.page}
          initialTotalPages={results.totalPages}
          destinations={results.destinations}
          configured={results.configured}
          searchError={results.error}
        />
      </Suspense>
    </div>
  );
}
