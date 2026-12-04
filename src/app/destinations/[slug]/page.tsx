import Link from "next/link";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { MapPin, Calendar } from "lucide-react";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { searchListings } from "@/lib/services/matching.service";
import { SafetyBadge } from "@/components/ui/SafetyBadge";
import { ListingCard } from "@/components/listings/ListingCard";
import { formatCategoryLabel } from "@/lib/utils";
import type { Destination, SafetyStatus } from "@/types/database";
import { getCustomerSearchArea } from "@/lib/services/customer-location.service";

export const dynamic = "force-dynamic";

export default async function DestinationPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const supabase = await createSupabaseServerClient();
  const localArea = getCustomerSearchArea(await headers());

  if (!supabase) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 text-center">
        <h1 className="font-display text-2xl font-bold">Database Not Configured</h1>
        <p className="text-sm text-slate-600 mt-2">
          Connect Supabase to view destination details.
        </p>
      </div>
    );
  }

  const { data: destination } = await supabase
    .from("destinations")
    .select("*")
    .eq("slug", slug)
    .maybeSingle<Destination>();

  if (!destination) notFound();

  const [{ data: statuses }, listingsResult] = await Promise.all([
    supabase
      .from("current_safety_statuses")
      .select("*")
      .eq("destination_id", destination.id),
    searchListings({ destinationId: destination.id, localArea, pageSize: 12 }),
  ]);

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 pb-24 space-y-8">
      <div className="rounded-3xl bg-gradient-to-br from-[#0A2540] to-[#0f4c5c] text-white p-6 sm:p-10 space-y-4">
        <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-200">
          <MapPin className="h-4 w-4" />
          {destination.region}, {destination.country}
        </div>
        <h1 className="font-display text-3xl sm:text-4xl font-bold">{destination.name}</h1>
        <p className="text-sm sm:text-base text-slate-200 max-w-3xl leading-relaxed">
          {destination.description}
        </p>
        <div className="flex flex-wrap items-center gap-3 pt-2">
          {destination.best_season && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs">
              <Calendar className="h-3.5 w-3.5" />
              Best season: {destination.best_season}
            </span>
          )}
          {destination.highlights.map((h) => (
            <span key={h} className="rounded-full bg-teal-500/20 px-3 py-1 text-xs text-teal-100">
              {h}
            </span>
          ))}
        </div>
      </div>

      {/* Category Sea Gate */}
      <section className="space-y-3">
        <h2 className="font-display text-xl font-bold text-slate-950">
          Current Sea-Condition Gate
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {((statuses ?? []) as SafetyStatus[]).map((st) => (
            <div key={st.id} className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase text-slate-700">
                  {formatCategoryLabel(st.category)}
                </span>
                <SafetyBadge status={st.status} isLiveVerified={st.is_live_verified} compact />
              </div>
              <p className="text-xs text-slate-600">{st.explanation}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Listings */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-bold text-slate-950">
            Trips in {destination.name}
          </h2>
          <Link
            href="/explore"
            className="text-sm font-semibold text-teal-700 hover:underline"
          >
            Filter all →
          </Link>
        </div>

        {listingsResult.error ? (
          <p role="alert" className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
            {listingsResult.error}
          </p>
        ) : listingsResult.items.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {listingsResult.items.map((item) => (
              <ListingCard key={item.id} listing={item} />
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600">
            {listingsResult.locationRequired
              ? "Set your local area in Explore before viewing nearby listings."
              : `No approved listings in ${destination.name} match your current local area.`}
          </div>
        )}
      </section>
    </div>
  );
}
