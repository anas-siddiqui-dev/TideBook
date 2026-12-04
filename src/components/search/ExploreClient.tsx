"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Search, SlidersHorizontal, Sparkles, X, Compass, LocateFixed, MapPin } from "lucide-react";
import { ListingCard } from "@/components/listings/ListingCard";
import { useToast } from "@/components/ui/ToastProvider";
import type { MatchedListing } from "@/lib/services/matching.service";
import type { Listing, ListingCategory } from "@/types/database";

interface ExploreClientProps {
  initialItems: Listing[];
  initialTotal: number;
  initialPage: number;
  initialTotalPages: number;
  configured: boolean;
  searchError: string | null;
  locationAvailable: boolean;
  locationSource: "browser" | "network" | null;
}

export function ExploreClient({
  initialItems,
  initialTotal,
  initialPage,
  initialTotalPages,
  configured,
  searchError,
  locationAvailable,
  locationSource,
}: ExploreClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { notify } = useToast();

  const [q, setQ] = useState(searchParams.get("q") ?? "");
  const [category, setCategory] = useState<ListingCategory | "all">(
    (searchParams.get("category") as ListingCategory | "all") ?? "all"
  );
  const [guests, setGuests] = useState(searchParams.get("guests") ?? "");
  const [minPrice, setMinPrice] = useState(searchParams.get("minPrice") ?? "");
  const [maxPrice, setMaxPrice] = useState(searchParams.get("maxPrice") ?? "");
  const [currency, setCurrency] = useState(searchParams.get("currency") ?? "");
  const [facilities, setFacilities] = useState(searchParams.getAll("facility").join(", "));
  const [startDate, setStartDate] = useState(searchParams.get("startDate") ?? "");
  const [endDate, setEndDate] = useState(searchParams.get("endDate") ?? "");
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
    if ((minPrice || maxPrice) && !/^[A-Za-z]{3}$/.test(currency.trim())) {
      notify("Enter a three-letter currency code for the budget.", "error");
      return;
    }
    if (Boolean(startDate) !== Boolean(endDate)) {
      notify("Choose both the start and end dates.", "error");
      return;
    }
    if (minPrice && maxPrice && Number(minPrice) > Number(maxPrice)) {
      notify("Minimum budget cannot exceed maximum budget.", "error");
      return;
    }
    setSmartMode(false);
    setSmartResults(null);
    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q.trim());
    if (category !== "all") params.set("category", category);
    if (guests) params.set("guests", guests);
    if (minPrice) params.set("minPrice", minPrice);
    if (maxPrice) {
      params.set("maxPrice", maxPrice);
    }
    if (/^[A-Za-z]{3}$/.test(currency.trim())) {
      params.set("currency", currency.trim().toUpperCase());
    }
    for (const facility of facilities.split(",").map((value) => value.trim()).filter(Boolean)) {
      params.append("facility", facility);
    }
    if (startDate) params.set("startDate", startDate);
    if (endDate) params.set("endDate", endDate);
    if (sort !== "recommended") params.set("sort", sort);
    if (nextPage > 1) params.set("page", String(nextPage));
    router.push(`/explore?${params.toString()}`);
  };

  const clearFilters = () => {
    setQ("");
    setCategory("all");
    setGuests("");
    setMinPrice("");
    setMaxPrice("");
    setCurrency("");
    setFacilities("");
    setStartDate("");
    setEndDate("");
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
          category,
          guests: guests ? Number(guests) : undefined,
          maxBudget: maxPrice ? Number(maxPrice) : undefined,
          currency: /^[A-Za-z]{3}$/.test(currency.trim())
            ? currency.trim().toUpperCase()
            : undefined,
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
  const locateCustomer = async () => {
    if (!navigator.geolocation) {
      notify("Location is unavailable. TideBook will use a saved or trusted approximate area, if available.", "error");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        try {
          const response = await fetch("/api/customer-location", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              latitude: position.coords.latitude,
              longitude: position.coords.longitude,
            }),
          });
          const data = await response.json();
          if (!response.ok) {
            notify(
              data.error ||
                "Could not save your location. TideBook will use a saved or approximate area, if available.",
              "error"
            );
          } else {
            notify("Your local area is set. Precise coordinates are not shown to vendors.", "success");
          }
          router.refresh();
        } catch {
          notify("Could not save your location. Try again when your connection is available.", "error");
        }
        setLocating(false);
      },
      () => {
        notify(
          "Location permission was denied or unavailable. TideBook will use a previously saved or trusted approximate area; without one, listings remain hidden.",
          "error"
        );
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
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="lg:col-span-2 relative">
            <Search className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search nearby listings..."
              aria-label="Search listings"
              className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-3 text-sm focus:border-teal-600 focus:bg-white focus:outline-none"
            />
          </div>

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
              <span>Budget:</span>
              <input
                type="number"
                min={0}
                value={minPrice}
                onChange={(e) => setMinPrice(e.target.value)}
                placeholder="Min"
                aria-label={`Minimum price${currency ? ` in ${currency}` : ""}`}
                className="h-9 w-20 rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs"
              />
              <input
                type="number"
                min={0}
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value)}
                placeholder="Max"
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
              Listings keep their local currency. Enter a three-letter ISO code for budget filters; no FX conversion is applied.
            </p>
          </div>

          <div className="grid w-full grid-cols-1 gap-2 sm:grid-cols-4">
            <label className="space-y-1 text-xs text-slate-600">
              <span>Facilities (comma-separated)</span>
              <input
                value={facilities}
                onChange={(event) => setFacilities(event.target.value)}
                placeholder="Fresh water, BBQ"
                aria-label="Filter by facilities"
                className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs"
              />
            </label>
            <label className="space-y-1 text-xs text-slate-600">
              <span>Available from</span>
              <input
                type="date"
                value={startDate}
                onChange={(event) => setStartDate(event.target.value)}
                aria-label="Availability start date"
                className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs"
              />
            </label>
            <label className="space-y-1 text-xs text-slate-600">
              <span>Available through</span>
              <input
                type="date"
                value={endDate}
                onChange={(event) => setEndDate(event.target.value)}
                aria-label="Availability end date"
                className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs"
              />
            </label>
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
              disabled={loadingSmart || !locationAvailable}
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

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3">
          <p className="flex items-center gap-2 text-xs text-slate-600" aria-live="polite">
            <MapPin className="h-4 w-4 text-teal-700" />
            {locationAvailable
              ? `Showing nearby listings using ${locationSource === "browser" ? "your saved device area" : "an approximate network area"}. Coordinates stay private.`
              : "Location is required. If GPS is denied, TideBook uses a saved area or trusted network estimate; otherwise no listings are shown."}
          </p>
          <button
            type="button"
            onClick={locateCustomer}
            disabled={locating}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 disabled:opacity-50"
          >
            <LocateFixed className="h-3.5 w-3.5" />
            {locating ? "Locating..." : "Use my location"}
          </button>
        </div>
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
              ? locationAvailable
                ? "No trips match those filters"
                : "Set your local area to explore"
                : "Database not connected"}
          </h2>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            {searchError ||
              (configured
                ? locationAvailable
                  ? "Try clearing filters or adjusting your guest capacity, budget, facilities, or dates."
                  : "Use device location or configure a trusted network location provider. TideBook will not fall back to worldwide listings."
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
