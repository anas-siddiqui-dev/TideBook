"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Search, SlidersHorizontal, Sparkles, X, Compass, LocateFixed } from "lucide-react";
import { ListingCard } from "@/components/listings/ListingCard";
import { ClientLocationMap } from "@/components/location/ClientLocationMap";
import { useToast } from "@/components/ui/ToastProvider";
import type { MatchedListing } from "@/lib/services/matching.service";
import type { Destination, Listing, ListingCategory } from "@/types/database";

interface ExploreClientProps {
  initialItems: Listing[];
  initialTotal: number;
  initialPage: number;
  initialTotalPages: number;
  destinations: Destination[];
  configured: boolean;
  searchError: string | null;
}

export function ExploreClient({
  initialItems,
  initialTotal,
  initialPage,
  initialTotalPages,
  destinations,
  configured,
  searchError,
}: ExploreClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { notify } = useToast();

  const [q, setQ] = useState(searchParams.get("q") ?? "");
  const [destinationId, setDestinationId] = useState(
    searchParams.get("destinationId") ?? "all"
  );
  const [category, setCategory] = useState<ListingCategory | "all">(
    (searchParams.get("category") as ListingCategory | "all") ?? "all"
  );
  const [safety, setSafety] = useState<"ALL" | "GO" | "CAUTION">(
    (searchParams.get("safety") as "ALL" | "GO" | "CAUTION") ?? "ALL"
  );
  const [guests, setGuests] = useState(searchParams.get("guests") ?? "");
  const [maxPrice, setMaxPrice] = useState(searchParams.get("maxPrice") ?? "");
  const [currency, setCurrency] = useState(searchParams.get("currency") ?? "");
  const [latitude, setLatitude] = useState<number | undefined>(() => {
    const value = Number(searchParams.get("nearLat"));
    return searchParams.has("nearLat") && Number.isFinite(value) ? value : undefined;
  });
  const [longitude, setLongitude] = useState<number | undefined>(() => {
    const value = Number(searchParams.get("nearLon"));
    return searchParams.has("nearLon") && Number.isFinite(value) ? value : undefined;
  });
  const [radiusKm, setRadiusKm] = useState(searchParams.get("radiusKm") ?? "25");
  const [mapOpen, setMapOpen] = useState(
    searchParams.has("nearLat") && searchParams.has("nearLon")
  );
  const [locating, setLocating] = useState(false);
  const [sort, setSort] = useState(searchParams.get("sort") ?? "recommended");
  const [smartMode, setSmartMode] = useState(false);
  const [smartResults, setSmartResults] = useState<MatchedListing[] | null>(null);
  const [smartAiEnhanced, setSmartAiEnhanced] = useState(false);
  const [loadingSmart, setLoadingSmart] = useState(false);

  const applyFilters = (nextPage = 1) => {
    if (currency.trim() && !/^[A-Za-z]{3}$/.test(currency.trim())) {
      notify("Currency must be a three-letter ISO code.", "error");
      return;
    }
    if (maxPrice && !/^[A-Za-z]{3}$/.test(currency.trim())) {
      notify("Enter a three-letter currency code for the maximum price.", "error");
      return;
    }
    setSmartMode(false);
    setSmartResults(null);
    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q.trim());
    if (destinationId !== "all") params.set("destinationId", destinationId);
    if (category !== "all") params.set("category", category);
    if (safety !== "ALL") params.set("safety", safety);
    if (guests) params.set("guests", guests);
    if (maxPrice) {
      params.set("maxPrice", maxPrice);
    }
    if (/^[A-Za-z]{3}$/.test(currency.trim())) {
      params.set("currency", currency.trim().toUpperCase());
    }
    if (latitude !== undefined && longitude !== undefined) {
      params.set("nearLat", String(latitude));
      params.set("nearLon", String(longitude));
      params.set("radiusKm", radiusKm);
    }
    if (sort !== "recommended") params.set("sort", sort);
    if (nextPage > 1) params.set("page", String(nextPage));
    router.push(`/explore?${params.toString()}`);
  };

  const clearFilters = () => {
    setQ("");
    setDestinationId("all");
    setCategory("all");
    setSafety("ALL");
    setGuests("");
    setMaxPrice("");
    setCurrency("");
    setLatitude(undefined);
    setLongitude(undefined);
    setRadiusKm("25");
    setSort("recommended");
    setSmartMode(false);
    setSmartResults(null);
    router.push("/explore");
  };

  const runSmartMatch = async () => {
    setLoadingSmart(true);
    try {
      const res = await fetch("/api/smart-match", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          intentText: q,
          destinationId,
          category,
          guests: guests ? Number(guests) : undefined,
          maxBudget: maxPrice ? Number(maxPrice) : undefined,
          currency: /^[A-Za-z]{3}$/.test(currency.trim())
            ? currency.trim().toUpperCase()
            : undefined,
          latitude,
          longitude,
          radiusKm: latitude !== undefined && longitude !== undefined ? Number(radiusKm) : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || "Smart match failed", "error");
        return;
      }
      setSmartMode(true);
      setSmartResults(data.matches ?? []);
      setSmartAiEnhanced(Boolean(data.aiEnhanced));
      notify(
        `Matched ${(data.matches ?? []).length} coastal options${
          data.aiEnhanced ? " (Gemini-assisted)" : " (rules-based)"
        }`,
        "success"
      );
    } catch {
      notify("Network error running Smart Match", "error");
    } finally {
      setLoadingSmart(false);
    }
  };

  const displayedItems = smartMode && smartResults ? smartResults : initialItems;
  const selectedDestination = destinations.find((destination) => destination.id === destinationId);
  const mapLatitude = latitude ?? selectedDestination?.latitude ?? destinations[0]?.latitude ?? 0;
  const mapLongitude = longitude ?? selectedDestination?.longitude ?? destinations[0]?.longitude ?? 0;

  const locateCustomer = () => {
    if (!navigator.geolocation) {
      notify("Location access is not available in this browser.", "error");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLatitude(Number(position.coords.latitude.toFixed(6)));
        setLongitude(Number(position.coords.longitude.toFixed(6)));
        setLocating(false);
      },
      () => {
        notify("Could not read your location. Choose a point on the map instead.", "error");
        setLocating(false);
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 }
    );
  };

  return (
    <div className="space-y-6">
      {/* Filter Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          applyFilters(1);
        }}
        className="rounded-3xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm space-y-4"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div className="lg:col-span-2 relative">
            <Search className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search destination, vessel, or trip vibe..."
              aria-label="Search listings"
              className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-3 text-sm focus:border-teal-600 focus:bg-white focus:outline-none"
            />
          </div>

          <select
            value={destinationId}
            onChange={(e) => setDestinationId(e.target.value)}
            aria-label="Filter by destination"
            className="h-11 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm focus:border-teal-600 focus:bg-white focus:outline-none"
          >
            <option value="all">All destinations</option>
            {destinations.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>

          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as ListingCategory | "all")}
            aria-label="Filter by category"
            className="h-11 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm focus:border-teal-600 focus:bg-white focus:outline-none"
          >
            <option value="all">All categories</option>
            <option value="beach_hut">Beach Huts</option>
            <option value="boat">Boats</option>
            <option value="jet_ski">Jet Skis</option>
            <option value="coastal_gear">Coastal Gear</option>
          </select>

          <select
            value={safety}
            onChange={(e) => setSafety(e.target.value as "ALL" | "GO" | "CAUTION")}
            aria-label="Filter by sea gate status"
            className="h-11 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm focus:border-teal-600 focus:bg-white focus:outline-none"
          >
            <option value="ALL">Any Sea Gate</option>
            <option value="GO">GO conditions only</option>
            <option value="CAUTION">GO + CAUTION</option>
          </select>

          <select
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            aria-label="Sort results"
            className="h-11 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm focus:border-teal-600 focus:bg-white focus:outline-none"
          >
            <option value="recommended">Recommended (Safest first)</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="rating">Highest Rated</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 text-xs text-slate-600">
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>Guests:</span>
              <input
                type="number"
                min={1}
                max={50}
                value={guests}
                onChange={(e) => setGuests(e.target.value)}
                placeholder="Any"
                aria-label="Minimum guests"
                className="h-9 w-16 rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs"
              />
            </div>
            <div className="flex items-center gap-1.5 text-xs text-slate-600">
              <span>Max price:</span>
              <input
                type="number"
                min={10}
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value)}
                placeholder="Any"
                aria-label={`Maximum price${currency ? ` in ${currency}` : ""}`}
                className="h-9 w-20 rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs"
              />
              <label>
                <span className="sr-only">Currency filter and budget currency code</span>
                <input
                  type="text"
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value.toUpperCase())}
                  maxLength={3}
                  placeholder="All"
                  aria-label="Currency filter and budget currency code"
                  className="h-9 w-14 rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs uppercase"
                />
              </label>
            </div>
            <p className="text-[11px] text-slate-500">
              Price sorting is grouped by currency. Budgets require a matching ISO code; no FX conversion is applied.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex h-10 items-center gap-1 rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
              Clear filters
            </button>
            <button
              type="button"
              onClick={runSmartMatch}
              disabled={loadingSmart}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-teal-600 px-4 text-xs font-semibold text-white hover:bg-teal-700 cursor-pointer disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {loadingSmart ? "Matching..." : "Smart Match"}
            </button>
            <button
              type="submit"
              className="inline-flex h-10 items-center rounded-xl bg-[#0A2540] px-4 text-xs font-semibold text-white hover:bg-[#113a63] cursor-pointer"
            >
              Apply Filters
            </button>
          </div>
        </div>

        <details
          open={mapOpen}
          onToggle={(event) => setMapOpen(event.currentTarget.open)}
          className="rounded-2xl border border-slate-200 p-3"
        >
          <summary className="cursor-pointer text-xs font-semibold text-slate-700">
            Search by map radius (optional)
          </summary>
          {mapOpen && <div className="mt-3 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={locateCustomer}
                disabled={locating}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 disabled:opacity-50"
              >
                <LocateFixed className="h-3.5 w-3.5" />
                {locating ? "Locating..." : "Use my location"}
              </button>
              <label className="flex items-center gap-2 text-xs text-slate-600">
                Radius
                <select
                  value={radiusKm}
                  onChange={(event) => setRadiusKm(event.target.value)}
                  className="h-9 rounded-lg border border-slate-200 bg-slate-50 px-2"
                >
                  {[5, 10, 25, 50, 100, 250, 500].map((radius) => (
                    <option key={radius} value={radius}>{radius} km</option>
                  ))}
                </select>
              </label>
              {latitude !== undefined && longitude !== undefined && (
                <button
                  type="button"
                  onClick={() => {
                    setLatitude(undefined);
                    setLongitude(undefined);
                  }}
                  className="h-9 rounded-lg px-3 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                >
                  Clear map point
                </button>
              )}
            </div>
            <ClientLocationMap
              latitude={mapLatitude}
              longitude={mapLongitude}
              label="Choose a search center on the map"
              height={240}
              onChange={(nextLatitude, nextLongitude) => {
                setLatitude(Number(nextLatitude.toFixed(6)));
                setLongitude(Number(nextLongitude.toFixed(6)));
              }}
            />
            <p className="text-xs text-slate-500">
              Your current location is used only for this search and is not saved. Radius search only includes operator locations reviewed by TideBook.
            </p>
          </div>}
        </details>
      </form>

      {/* Result Summary */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-600">
        <p>
          {smartMode ? (
            <span>
              Showing <strong>{displayedItems.length}</strong> Smart Match results{" "}
              <span className="text-xs text-teal-700 font-medium">
                ({smartAiEnhanced ? "Gemini-assisted" : "Deterministic safety-first scoring"})
              </span>
            </span>
          ) : (
            <span>
              Showing <strong>{displayedItems.length}</strong> of <strong>{initialTotal}</strong>{" "}
              verified coastal listings
            </span>
          )}
        </p>
      </div>

      {/* Results Grid or Honest Empty State */}
      {displayedItems.length > 0 ? (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {displayedItems.map((item) => {
            const matched = "matchScore" in item ? (item as MatchedListing) : null;
            return (
              <ListingCard
                key={item.id}
                listing={item}
                matchScore={matched?.matchScore}
                matchReasons={matched?.matchReasons}
              />
            );
          })}
        </div>
      ) : (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center space-y-3">
          <Compass className="mx-auto h-10 w-10 text-slate-400" />
          <h2 className="font-display text-lg font-bold text-slate-900">
            {searchError
              ? "Marketplace temporarily unavailable"
              : configured
                ? "No trips match those filters"
                : "Database not connected"}
          </h2>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            {searchError ||
              (configured
                ? "Try clearing filters, expanding your guest capacity, or switching Sea Gate filter to Any."
                : "Configure Supabase environment variables to search live database listings.")}
          </p>
          <button
            type="button"
            onClick={clearFilters}
            className="inline-flex h-11 items-center rounded-xl bg-[#0A2540] px-4 text-sm font-semibold text-white hover:bg-[#113a63] cursor-pointer"
          >
            Reset all filters
          </button>
        </div>
      )}

      {/* Pagination */}
      {!smartMode && initialTotalPages > 1 && (
        <div className="flex items-center justify-center gap-2 pt-2">
          <button
            type="button"
            disabled={initialPage <= 1}
            onClick={() => applyFilters(initialPage - 1)}
            className="h-10 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 disabled:opacity-40 hover:bg-slate-50 cursor-pointer"
          >
            Previous
          </button>
          <span className="text-sm text-slate-600 px-2">
            Page {initialPage} of {initialTotalPages}
          </span>
          <button
            type="button"
            disabled={initialPage >= initialTotalPages}
            onClick={() => applyFilters(initialPage + 1)}
            className="h-10 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 disabled:opacity-40 hover:bg-slate-50 cursor-pointer"
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
