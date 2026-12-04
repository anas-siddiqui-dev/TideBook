import Link from "next/link";
import { headers } from "next/headers";
import {
  Anchor,
  ArrowRight,
  Compass,
  ShieldAlert,
  ShieldCheck,
  ShieldX,
  Umbrella,
  Waves,
  MapPin,
} from "lucide-react";
import { getIntegrationStatus } from "@/lib/env";
import { searchListings } from "@/lib/services/matching.service";
import { getSafetyOverviewData } from "@/lib/services/safety.service";
import { SetupBanner } from "@/components/ui/SetupBanner";
import { SafetyBadge } from "@/components/ui/SafetyBadge";
import { HeroCarousel } from "@/components/home/HeroCarousel";
import { ListingCard } from "@/components/listings/ListingCard";
import { formatTimestamp } from "@/lib/utils";
import { getCustomerSearchArea } from "@/lib/services/customer-location.service";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const integrationStatus = getIntegrationStatus();
  const localArea = getCustomerSearchArea(await headers());
  const [safetyOverview, searchResult] = await Promise.all([
    getSafetyOverviewData(),
    searchListings({ page: 1, pageSize: 6, localArea }),
  ]);

  const featuredDestinations = safetyOverview.destinations.filter((d) => d.is_featured);
  const statusByDest = new Map<string, (typeof safetyOverview.statuses)[number]>();
  for (const s of safetyOverview.statuses) {
    if (!statusByDest.has(s.destination_id) || s.category === "boat") {
      statusByDest.set(s.destination_id, s);
    }
  }
  return (
    <div className="space-y-14 pb-20">
      {/* Hero Section */}
      <section className="px-3 sm:px-6 lg:px-8 pt-5">
        <HeroCarousel
          destinations={safetyOverview.destinations}
          statuses={safetyOverview.statuses}
          featuredAsset={searchResult.items[0] ?? null}
        />
      </section>

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-14">
        <SetupBanner status={integrationStatus} />
        {searchResult.error && (
          <p role="alert" className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
            {searchResult.error}
          </p>
        )}

        {/* Popular Categories */}
        <section aria-labelledby="categories-heading" className="space-y-5">
          <div className="flex items-end justify-between gap-4">
            <div>
              <h2 id="categories-heading" className="font-display text-2xl font-bold text-slate-950">
                Choose your coastal experience
              </h2>
              <p className="text-sm text-slate-600 mt-1">
                Every category is evaluated against dedicated wind, wave, and swell safety thresholds.
              </p>
            </div>
            <Link
              href="/explore"
              className="hidden sm:inline-flex items-center gap-1.5 text-sm font-semibold text-teal-700 hover:text-teal-900"
            >
              View all <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {[
              {
                category: "beach_hut",
                title: "Beach Huts & Cabanas",
                desc: "Shaded shoreline retreats with wind-gust comfort gating and family amenities.",
                icon: Umbrella,
                accent: "border-slate-200 bg-white",
                iconBg: "bg-amber-100 text-amber-800",
              },
              {
                category: "boat",
                title: "Boats & Day Charters",
                desc: "Captained pontoons and coastal cruisers matched to wave height and party size.",
                icon: Anchor,
                accent: "border-slate-200 bg-white",
                iconBg: "bg-sky-100 text-sky-800",
              },
              {
                category: "jet_ski",
                title: "Jet Skis & Watercraft",
                desc: "Guided coastal rides with strict swell limits and mandatory PFD safety checks.",
                icon: Waves,
                accent: "border-slate-200 bg-white",
                iconBg: "bg-teal-100 text-teal-800",
              },
            ].map((cat) => {
              const Icon = cat.icon;
              return (
                <Link
                  key={cat.category}
                  href={`/explore?category=${cat.category}`}
                >
                  <div className={`inline-flex h-12 w-12 items-center justify-center rounded-2xl ${cat.iconBg}`}>
                    <Icon className="h-6 w-6" />
                  </div>
                  <h3 className="mt-4 font-display text-lg font-bold text-slate-950 group-hover:text-teal-800">
                    {cat.title}
                  </h3>
                  <p className="mt-1.5 text-sm text-slate-700 leading-relaxed">{cat.desc}</p>
                  <span className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-slate-900">
                    Explore {cat.title.split(" ")[0]} <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </Link>
              );
            })}
          </div>
        </section>

        {/* Sea-Condition Gating Explanation */}
        <section
          aria-labelledby="safety-system-heading"
          className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm space-y-6"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 id="safety-system-heading" className="font-display text-2xl font-bold text-slate-950">
                Transparent Sea-Condition Gating
              </h2>
              <p className="text-sm text-slate-600 mt-1">
                Powered by configurable admin rules and verified telemetry—never guessed or randomly generated.
              </p>
            </div>
            <Link
              href="/safety"
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 text-sm font-semibold text-slate-900 hover:bg-slate-100"
            >
              Open Sea Gate Monitor
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-2">
              <div className="flex items-center gap-2 font-bold text-emerald-900">
                <ShieldCheck className="h-5 w-5 text-emerald-600" />
                GO — Safe to Book
              </div>
              <p className="text-sm text-emerald-950/80 leading-relaxed">
                Wind, wave height, and swell are verified within safe operating thresholds for that listing category.
              </p>
            </div>

            <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 space-y-2">
              <div className="flex items-center gap-2 font-bold text-amber-900">
                <ShieldAlert className="h-5 w-5 text-amber-600" />
                CAUTION — Extra Care
              </div>
              <p className="text-sm text-amber-950/80 leading-relaxed">
                Elevated chop or gusts detected. Travelers must review warnings and await explicit operator clearance.
              </p>
            </div>

            <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-4 space-y-2">
              <div className="flex items-center gap-2 font-bold text-rose-900">
                <ShieldX className="h-5 w-5 text-rose-600" />
                NO-GO — Booking Gated
              </div>
              <p className="text-sm text-rose-950/80 leading-relaxed">
                Unsafe sea thresholds exceeded. Standard bookings are blocked to protect travelers until seas calm.
              </p>
            </div>
          </div>
        </section>

        {/* Featured Coastal Destinations */}
        {featuredDestinations.length > 0 && (
          <section aria-labelledby="destinations-heading" className="space-y-5">
            <div className="flex items-end justify-between gap-4">
              <div>
                <h2 id="destinations-heading" className="font-display text-2xl font-bold text-slate-950">
                  Coastal Destinations
                </h2>
                <p className="text-sm text-slate-600 mt-1">
                  Live marine gating and local vetted operators across coastal hubs.
                </p>
              </div>
              <Link
                href="/safety"
                className="text-sm font-semibold text-teal-700 hover:text-teal-900"
              >
                All conditions →
              </Link>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {featuredDestinations.map((dest) => {
                const st = statusByDest.get(dest.id);
                return (
                  <Link
                    key={dest.id}
                    href={`/destinations/${dest.slug}`}
                    className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm hover:border-teal-300 hover:shadow-md transition-all flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500">
                          <MapPin className="h-3.5 w-3.5 text-teal-700" />
                          {dest.region}
                        </span>
                        <SafetyBadge
                          status={st?.status ?? "UNAVAILABLE"}
                          isLiveVerified={st?.is_live_verified}
                          compact
                        />
                      </div>
                      <h3 className="font-display text-lg font-bold text-slate-950 group-hover:text-teal-800">
                        {dest.name}
                      </h3>
                      <p className="text-xs text-slate-600 line-clamp-3 leading-relaxed">
                        {dest.description}
                      </p>
                    </div>
                    <div className="pt-3 border-t border-slate-100 text-[11px] text-slate-500 flex items-center justify-between">
                      <span>{st?.source_name ?? "No source"}</span>
                      <span>{formatTimestamp(st?.observed_at)}</span>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        )}

        {/* Approved Database Listings */}
        <section aria-labelledby="featured-trips-heading" className="space-y-5">
          <div className="flex items-end justify-between gap-4">
            <div>
              <h2 id="featured-trips-heading" className="font-display text-2xl font-bold text-slate-950">
                Available Coastal Trips
              </h2>
              <p className="text-sm text-slate-600 mt-1">
                Approved listings from verified local operators.
              </p>
            </div>
            <Link
              href="/explore"
              className="inline-flex items-center gap-1 text-sm font-semibold text-teal-700 hover:text-teal-900"
            >
              Browse all <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          {searchResult.items.length > 0 ? (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {searchResult.items.map((listing) => (
                <ListingCard key={listing.id} listing={listing} />
              ))}
            </div>
          ) : (
            <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-8 text-center space-y-3">
              <Compass className="mx-auto h-10 w-10 text-slate-400" />
              <h3 className="font-display text-lg font-bold text-slate-900">
                {searchResult.configured
                  ? "No approved listings published yet"
                  : "Connect Supabase to load coastal listings"}
              </h3>
              <p className="text-sm text-slate-600 max-w-md mx-auto">
                {searchResult.configured && searchResult.locationRequired
                  ? "Set your current location in Explore to see listings near you. TideBook never falls back to a worldwide marketplace."
                  : searchResult.configured
                  ? "Operators can register in the Vendor Portal and submit beach huts, boats, or jet skis for admin approval."
                  : "Once your Supabase project and migrations are connected, approved beach huts, boats, and jet skis appear here automatically."}
              </p>
              <div className="pt-2 flex flex-wrap justify-center gap-3">
                <Link
                  href="/vendor/register"
                  className="inline-flex h-11 items-center rounded-xl bg-[#0A2540] px-4 text-sm font-semibold text-white hover:bg-[#113a63]"
                >
                  Register as an Operator
                </Link>
                <Link
                  href="/explore"
                  className="inline-flex h-11 items-center rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Open Search
                </Link>
              </div>
            </div>
          )}
        </section>

        {/* Operator CTA */}
        <section className="rounded-3xl bg-[#0A2540] text-white p-6 sm:p-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <h2 className="font-display text-2xl font-bold">
              Manage beach huts, boats, or jet skis on TideBook
            </h2>
            <p className="text-sm sm:text-base text-slate-200 leading-relaxed">
              Publish your fleet, block maintenance dates, and approve traveler requests with built-in sea-condition gating protecting your guests and equipment.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 shrink-0">
            <Link
              href="/vendor/register"
              className="inline-flex h-12 items-center rounded-2xl bg-teal-500 px-5 text-sm font-bold text-slate-950 hover:bg-teal-400 transition-colors"
            >
              Operator Onboarding
            </Link>
            <Link
              href="/install"
              className="inline-flex h-12 items-center rounded-2xl border border-white/25 px-5 text-sm font-semibold text-white hover:bg-white/10 transition-colors"
            >
              Install Android PWA
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
