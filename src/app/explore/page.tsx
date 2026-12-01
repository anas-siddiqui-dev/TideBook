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

  const [integrationStatus, results] = await Promise.all([
    Promise.resolve(getIntegrationStatus()),
    searchListings({
      query: getStr("q"),
      destinationId: getStr("destinationId"),
      category,
      safety,
      guests: getStr("guests") ? Number(getStr("guests")) : undefined,
      maxPrice: getStr("maxPrice") ? Number(getStr("maxPrice")) : undefined,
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
        />
      </Suspense>
    </div>
  );
}
