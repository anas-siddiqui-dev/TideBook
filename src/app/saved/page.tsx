import Link from "next/link";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { Heart } from "lucide-react";
import { getCurrentAuthContext } from "@/lib/services/auth.service";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getIntegrationStatus } from "@/lib/env";
import { SetupBanner } from "@/components/ui/SetupBanner";
import { ListingCard } from "@/components/listings/ListingCard";
import { getCustomerSearchArea } from "@/lib/services/customer-location.service";
import { searchListings } from "@/lib/services/matching.service";
import type { Listing } from "@/types/database";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Saved Trips",
};

export default async function SavedPage() {
  const status = getIntegrationStatus();
  if (!status.supabaseConfigured) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-10 pb-24 space-y-6">
        <h1 className="font-display text-2xl font-bold">Saved Trips</h1>
        <SetupBanner status={status} />
      </div>
    );
  }

  const auth = await getCurrentAuthContext();
  if (!auth) {
    redirect("/login?next=/saved");
  }

  const supabase = await createSupabaseServerClient();
  const [savedRowsResult] = supabase
    ? await Promise.all([
        supabase
          .from("saved_items")
          .select("id, listing_id")
          .eq("user_id", auth.userId)
          .order("created_at", { ascending: false }),
      ])
    : [{ data: [] }];
  const savedRows = savedRowsResult.data;
  const localArea = getCustomerSearchArea(await headers());
  const localResults = localArea
    ? await Promise.all(
        (savedRows ?? []).map((row) =>
          searchListings({ localArea, listingId: row.listing_id, pageSize: 1 })
        )
      )
    : [];
  const listings = localResults.flatMap((result) => result.items) as Listing[];

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 pb-24 space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-950">Saved Trips</h1>
        <p className="text-sm text-slate-600 mt-1">
          Your shortlisted beach huts, boats, and jet skis with current sea-condition badges.
        </p>
      </div>

      {listings.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {listings.map((l) => (
            <ListingCard key={l.id} listing={l} />
          ))}
        </div>
      ) : (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center space-y-3">
          <Heart className="mx-auto h-10 w-10 text-slate-400" />
          <h2 className="font-display text-lg font-bold text-slate-900">
            {localArea ? "No saved local trips yet" : "Set your local area"}
          </h2>
          <p className="text-sm text-slate-600">
            {localArea
              ? "Save a nearby coastal listing to keep track of it here."
              : "Saved listings are shown only when they match your current local marketplace area."}
          </p>
          <Link
            href="/explore"
            className="inline-flex h-11 items-center rounded-xl bg-[#0A2540] px-4 text-sm font-semibold text-white"
          >
            Browse Coastal Trips
          </Link>
        </div>
      )}
    </div>
  );
}
