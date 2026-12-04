"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { LocateFixed, MapPin } from "lucide-react";
import { ListingCard } from "@/components/listings/ListingCard";
import type { Listing } from "@/types/database";

interface SearchResponse {
  error?: string;
  listings: Listing[];
  total: number;
  locationRequired?: boolean;
}

export function KarachiHutsSearch({
  today,
  locationAvailable,
  locationSource,
}: {
  today: string;
  locationAvailable: boolean;
  locationSource: "browser" | "network" | null;
}) {
  const router = useRouter();
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [currency, setCurrency] = useState("");
  const [guests, setGuests] = useState("15");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [amenities, setAmenities] = useState("");
  const [result, setResult] = useState<SearchResponse | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);
  const initialSearchStarted = useRef(false);

  const [locating, setLocating] = useState(false);

  const search = useCallback(async (targetPage = 1) => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (minPrice) params.set("minPrice", minPrice);
      if (maxPrice) params.set("maxPrice", maxPrice);
      if (currency.trim()) params.set("currency", currency.trim().toUpperCase());
      if (guests) params.set("guests", guests);
      if (startDate) params.set("startDate", startDate);
      if (endDate) params.set("endDate", endDate);
      for (const amenity of amenities.split(",").map((value) => value.trim()).filter(Boolean)) {
        params.append("amenity", amenity);
      }
      params.set("page", String(targetPage));
      const response = await fetch(`/api/local-huts?${params.toString()}`, { cache: "no-store" });
      const data = (await response.json()) as SearchResponse;
      if (!response.ok) throw new Error(data.error ?? "Nearby beach-hut search failed");
      setResult(data);
      setPage(targetPage);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Nearby beach-hut search failed");
      setResult(null);
    } finally {
      setLoading(false);
    }
  }, [amenities, currency, endDate, guests, maxPrice, minPrice, startDate]);

  useEffect(() => {
    if (!locationAvailable || initialSearchStarted.current) return;
    initialSearchStarted.current = true;
    void search(1);
  }, [locationAvailable, search]);

  const locateCustomer = () => {
    if (!navigator.geolocation) {
      setError("Location is unavailable. Use a saved area or trusted network estimate, if configured.");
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
          if (!response.ok) setError(data.error ?? "Could not save your local area.");
          else setError("");
          router.refresh();
        } catch {
          setError("Could not save your local area. Try again when online.");
        } finally {
          setLocating(false);
        }
      },
      () => {
        setError("Location permission was denied. A saved or trusted approximate area is used if available; otherwise listings stay hidden.");
        setLocating(false);
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 }
    );
  };

  return (
    <div className="space-y-5">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void search(1);
        }}
        className="space-y-4 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <label className="space-y-1 text-xs font-semibold text-slate-700">
            Minimum budget
            <input
              type="number"
              min={0}
              value={minPrice}
              onChange={(event) => setMinPrice(event.target.value)}
              className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm"
            />
          </label>
          <label className="space-y-1 text-xs font-semibold text-slate-700">
            Maximum budget
            <input
              type="number"
              min={0}
              value={maxPrice}
              onChange={(event) => setMaxPrice(event.target.value)}
              className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm"
            />
          </label>
          <label className="space-y-1 text-xs font-semibold text-slate-700">
            Currency (ISO code)
            <input
              type="text"
              maxLength={3}
              value={currency}
              onChange={(event) => setCurrency(event.target.value.toUpperCase())}
              placeholder="e.g. PKR"
              className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm uppercase"
            />
          </label>
          <label className="space-y-1 text-xs font-semibold text-slate-700">
            Minimum capacity
            <input
              type="number"
              min={1}
              max={100}
              value={guests}
              onChange={(event) => setGuests(event.target.value)}
              className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm"
            />
          </label>
          <label className="space-y-1 text-xs font-semibold text-slate-700">
            Check-in
            <input
              type="date"
              min={today}
              value={startDate}
              onChange={(event) => setStartDate(event.target.value)}
              className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm"
            />
          </label>
          <label className="space-y-1 text-xs font-semibold text-slate-700">
            Check-out
            <input
              type="date"
              min={startDate || today}
              value={endDate}
              onChange={(event) => setEndDate(event.target.value)}
              className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm"
            />
          </label>
        </div>

        <fieldset>
          <legend className="mb-2 text-xs font-semibold text-slate-700">Facilities</legend>
          <label className="block">
            <span className="sr-only">Facilities, separated by commas</span>
            <input
              value={amenities}
              onChange={(event) => setAmenities(event.target.value)}
              placeholder="Generator/Solar, Fresh Water, BBQ Area"
              aria-label="Filter by facilities"
              className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm"
            />
          </label>
        </fieldset>

        <button
          type="submit"
          disabled={loading || !locationAvailable}
          className="h-11 rounded-xl bg-[#0A2540] px-5 text-sm font-bold text-white disabled:opacity-50"
        >
          {loading ? "Searching..." : "Search nearby beach huts"}
        </button>
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3">
          <p className="flex items-center gap-2 text-xs text-slate-600" aria-live="polite">
            <MapPin className="h-4 w-4 text-teal-700" />
            {locationAvailable
              ? `Results are restricted to your local area (${locationSource === "browser" ? "saved device area" : "approximate network area"}).`
              : "Set your current local area. No worldwide listings are shown if location is unavailable."}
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

      {error && (
        <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          {error}
        </div>
      )}

      {result && (
        <>
          <p className="text-sm text-slate-600" aria-live="polite">
            {result.total} matching approved hut{result.total === 1 ? "" : "s"}
          </p>
          {result.listings.length ? (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {result.listings.map((listing) => (
                <ListingCard key={listing.id} listing={listing} />
              ))}
            </div>
          ) : (
            <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-600">
              No approved nearby huts match those currency, capacity, facility, and date filters.
            </div>
          )}
          {result.total > 12 && (
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                disabled={loading || page <= 1}
                onClick={() => void search(page - 1)}
                className="h-10 rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 disabled:opacity-40"
              >
                Previous
              </button>
              <span className="text-xs text-slate-600">
                Page {page} of {Math.ceil(result.total / 12)}
              </span>
              <button
                type="button"
                disabled={loading || page >= Math.ceil(result.total / 12)}
                onClick={() => void search(page + 1)}
                className="h-10 rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
