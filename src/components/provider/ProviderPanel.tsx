"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ClipboardList, Plus, Store } from "lucide-react";
import { VendorBookingsClient } from "@/components/vendor/VendorBookingsClient";
import { useToast } from "@/components/ui/ToastProvider";
import { formatCategorySingular, formatCurrency } from "@/lib/utils";
import type { Booking, Listing, Vendor } from "@/types/database";

export function ProviderPanel({
  vendor,
  listings,
  bookings,
  stats,
}: {
  vendor: Vendor;
  listings: Listing[];
  bookings: Booking[];
  stats: {
    totalListings: number;
    approvedListings: number;
    pendingRequests: number;
    approvedBookings: number;
  } | null;
}) {
  const router = useRouter();
  const { notify } = useToast();
  const [busyListingId, setBusyListingId] = useState<string | null>(null);

  const toggleAvailability = async (listing: Listing) => {
    setBusyListingId(listing.id);
    try {
      const response = await fetch(`/api/provider/listings/${listing.id}/availability`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_available: !listing.is_available }),
      });
      const result = await response.json();
      if (!response.ok) {
        notify(result.error || "Could not update listing availability.", "error");
        return;
      }

      notify(
        `${listing.title} is now ${result.listing.is_available ? "available" : "unavailable"}.`,
        "success"
      );
      router.refresh();
    } catch {
      notify("The availability update could not be completed. Please try again.", "error");
    } finally {
      setBusyListingId(null);
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-7 px-4 py-8 pb-24 sm:px-6 lg:px-8">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-teal-700">
            Provider workspace · {vendor.status}
          </span>
          <h1 className="mt-1 font-display text-2xl font-bold text-slate-950 sm:text-3xl">
            {vendor.business_name}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage your coastal rentals, availability, and incoming customer requests.
          </p>
        </div>
        <Link
          href="/vendor/listings/new"
          className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#0A2540] px-4 text-sm font-semibold text-white hover:bg-[#113a63]"
        >
          <Plus className="h-4 w-4" />
          Create listing
        </Link>
      </header>

      {vendor.status !== "approved" && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
          <p className="font-bold">Provider review: {vendor.status}</p>
          <p className="mt-1 text-xs">
            {vendor.status === "pending"
              ? "Your provider application is awaiting review. Listings are not publicly bookable until your account and listings are approved."
              : vendor.rejection_reason || "Contact TideBook support for details about your provider account."}
          </p>
        </div>
      )}

      <section aria-label="Provider summary" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ["Listings", stats?.totalListings ?? listings.length],
          ["Approved", stats?.approvedListings ?? 0],
          ["Pending requests", stats?.pendingRequests ?? 0],
          ["Approved bookings", stats?.approvedBookings ?? 0],
        ].map(([label, count]) => (
          <div key={label} className="rounded-2xl border border-slate-200 bg-white p-4">
            <p className="text-xs text-slate-500">{label}</p>
            <p className="mt-1 text-2xl font-bold text-slate-950">{count}</p>
          </div>
        ))}
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Store className="h-5 w-5 text-teal-700" />
            <h2 className="font-display text-xl font-bold text-slate-950">Your rental listings</h2>
          </div>
          <Link href="/vendor/listings" className="text-xs font-semibold text-teal-700 hover:underline">
            Manage all listings →
          </Link>
        </div>

        {listings.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
            <p className="font-semibold text-slate-900">No listings yet</p>
            <p className="mt-1 text-sm text-slate-600">
              Create a beach hut, boat, or jet ski listing to start receiving requests.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {listings.map((listing) => (
              <article
                key={listing.id}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                      {formatCategorySingular(listing.category)}
                    </span>
                    <span className="text-xs capitalize text-slate-500">
                      {listing.approval_status} · {listing.is_available ? "available" : "paused"}
                    </span>
                  </div>
                  <h3 className="font-display text-lg font-bold text-slate-950">{listing.title}</h3>
                  <p className="text-xs text-slate-600">
                    {listing.destination?.name ?? "Coastal destination"} ·{" "}
                    {formatCurrency(Number(listing.price_amount), listing.currency)} per{" "}
                    {listing.price_unit.replace("_", " ")} · Capacity {listing.capacity}
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busyListingId === listing.id}
                    onClick={() => toggleAvailability(listing)}
                    className="inline-flex h-10 items-center justify-center rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60"
                  >
                    {busyListingId === listing.id
                      ? "Saving..."
                      : listing.is_available
                        ? "Pause availability"
                        : "Make available"}
                  </button>
                  <Link
                    href={`/vendor/listings/${listing.id}/edit`}
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                  >
                    <ClipboardList className="h-3.5 w-3.5" />
                    Edit & dates
                  </Link>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-xl font-bold text-slate-950">Incoming requests</h2>
          <Link href="/vendor/bookings" className="text-xs font-semibold text-teal-700 hover:underline">
            View all requests →
          </Link>
        </div>
        <VendorBookingsClient bookings={bookings.slice(0, 5)} />
      </section>
    </div>
  );
}
