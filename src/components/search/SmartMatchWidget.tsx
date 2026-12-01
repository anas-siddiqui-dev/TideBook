"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { MapPin, Users, CalendarDays, ChevronDown } from "lucide-react";
import type { ListingCategory } from "@/types/database";

interface SmartMatchWidgetProps {
  compact?: boolean;
}

export function SmartMatchWidget({ compact = false }: SmartMatchWidgetProps) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<ListingCategory | "all">("all");
  const [guests, setGuests] = useState("2");
  const [date, setDate] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (query.trim()) params.set("q", query.trim());
    if (category !== "all") params.set("category", category);
    if (guests && Number(guests) > 0) params.set("guests", guests);
    if (date) params.set("date", date);
    router.push(`/explore?${params.toString()}`);
  };

  return (
    <form
      onSubmit={handleSubmit}
      className={`relative rounded-3xl md:rounded-full bg-white shadow-[0_18px_50px_rgba(6,24,44,0.18)] ${
        compact ? "p-2" : "p-2"
      }`}
    >
      <div className="grid grid-cols-1 items-stretch md:grid-cols-[1.25fr_1fr_0.9fr_0.9fr_auto]">
        <div className="relative px-3 md:border-r md:border-slate-200">
          <label htmlFor="hero-search-q" className="sr-only">
            Search coastal trip or preference
          </label>
          <MapPin className="pointer-events-none absolute left-4 top-4 h-4 w-4 text-[#3B66F5]" />
          <input
            id="hero-search-q"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="City or coast"
            className="h-12 w-full rounded-full bg-transparent pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none"
          />
        </div>

        <div className="relative px-3 md:border-r md:border-slate-200">
          <label htmlFor="hero-cat" className="sr-only">
            Category
          </label>
          <ChevronDown className="pointer-events-none absolute right-4 top-4 h-4 w-4 text-slate-400" />
          <select
            id="hero-cat"
            value={category}
            onChange={(e) => setCategory(e.target.value as ListingCategory | "all")}
            className="h-12 w-full appearance-none rounded-full bg-transparent px-1 pr-7 text-sm text-slate-900 focus:outline-none"
          >
            <option value="all">All types</option>
            <option value="boat">Boats &amp; Yachts</option>
            <option value="beach_hut">Beach Huts</option>
            <option value="jet_ski">Jet Skis</option>
            <option value="coastal_gear">Coastal Gear</option>
          </select>
        </div>

        <div className="relative px-3 md:border-r md:border-slate-200">
          <label htmlFor="hero-date" className="sr-only">Date</label>
          <CalendarDays className="pointer-events-none absolute left-4 top-4 h-4 w-4 text-slate-400" />
          <input
            id="hero-date"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            aria-label="Date"
            className="h-12 w-full rounded-full bg-transparent pl-7 pr-2 text-sm text-slate-900 focus:outline-none"
          />
        </div>

        <div className="relative px-3 md:border-r md:border-slate-200">
          <label htmlFor="hero-guests" className="sr-only">Travelers / Persons</label>
          <Users className="pointer-events-none absolute left-4 top-4 h-4 w-4 text-slate-400" />
          <input
            id="hero-guests"
            type="number"
            min={1}
            max={50}
            value={guests}
            onChange={(e) => setGuests(e.target.value)}
            aria-label="Number of guests"
            className="h-12 w-full rounded-full bg-transparent pl-8 pr-2 text-sm text-slate-900 focus:outline-none"
          />
        </div>

        <div className="px-1">
          <button
            type="submit"
            className="h-12 w-full rounded-full bg-[#3B66F5] px-6 text-sm font-semibold text-white hover:bg-[#3158d8]"
          >
            Search
          </button>
        </div>
      </div>

      <div className="absolute left-2 top-[calc(100%+14px)] hidden flex-wrap gap-2 sm:flex">
        <a href="/explore?category=boat" className="inline-flex h-9 items-center rounded-full border border-white/70 bg-white/10 px-4 text-xs font-semibold text-white backdrop-blur-md">
          Boat &amp; Yacht Charters →
        </a>
        <a href="/explore?category=beach_hut" className="inline-flex h-9 items-center rounded-full border border-white/70 bg-white/10 px-4 text-xs font-semibold text-white backdrop-blur-md">
          Beach Huts →
        </a>
        <a href="/safety" className="inline-flex h-9 items-center rounded-full border border-white/70 bg-white/10 px-4 text-xs font-semibold text-white backdrop-blur-md">
          Live Sea Gate →
        </a>
      </div>
    </form>
  );
}
