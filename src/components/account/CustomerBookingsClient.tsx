"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Calendar, XCircle } from "lucide-react";
import { SafetyBadge } from "@/components/ui/SafetyBadge";
import { useToast } from "@/components/ui/ToastProvider";
import { formatCurrency, formatTimestamp } from "@/lib/utils";
import type { Booking } from "@/types/database";

export function CustomerBookingsClient({ bookings }: { bookings: Booking[] }) {
  const router = useRouter();
  const { notify } = useToast();
  const [busyId, setBusyId] = useState<string | null>(null);

  const cancelBooking = async (bookingId: string) => {
    setBusyId(bookingId);
    try {
      const res = await fetch(`/api/bookings/${bookingId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "cancel", notes: "Cancelled by traveler" }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || "Could not cancel booking", "error");
        return;
      }
      notify("Booking request cancelled.", "success");
      router.refresh();
    } finally {
      setBusyId(null);
    }
  };

  if (bookings.length === 0) {
    return (
      <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center space-y-3">
        <Calendar className="mx-auto h-10 w-10 text-slate-400" />
        <h2 className="font-display text-lg font-bold text-slate-900">No trips or enquiries yet</h2>
        <p className="text-sm text-slate-600">
          Explore beach huts, boats, and jet skis to request your first operator-approved trip.
        </p>
        <Link
          href="/explore"
          className="inline-flex h-11 items-center rounded-xl bg-[#0A2540] px-4 text-sm font-semibold text-white"
        >
          Explore Coastal Trips
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {bookings.map((b) => {
        const canCancel = b.status === "pending_approval" || b.status === "approved";
        return (
          <div
            key={b.id}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded-md">
                  {b.reference_code}
                </span>
                <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-semibold capitalize text-teal-800">
                  {b.status.replace("_", " ")}
                </span>
                <SafetyBadge status={b.safety_status_at_booking} compact />
              </div>

              <Link
                href={`/listings/${b.listing?.slug || b.listing_id}`}
                className="block font-display text-lg font-bold text-slate-950 hover:text-teal-700"
              >
                {b.listing?.title || "Coastal Trip"}
              </Link>

              <p className="text-xs text-slate-600">
                Date: <strong>{b.trip_date}</strong>{" "}
                {b.listing?.time_zone ? `(${b.listing.time_zone} local date)` : "(local destination date)"} ·{" "}
                {b.guest_count} guests ·{" "}
                {formatCurrency(Number(b.total_amount), b.currency)} · Operator:{" "}
                {b.vendor?.business_name}
              </p>

              {b.vendor_response_notes && (
                <p className="text-xs text-slate-700 bg-slate-50 rounded-lg px-3 py-1.5">
                  Operator note: {b.vendor_response_notes}
                </p>
              )}

              {b.status_history && b.status_history.length > 0 && (
                <details className="pt-1">
                  <summary className="cursor-pointer text-xs font-semibold text-slate-700">
                    Status history ({b.status_history.length})
                  </summary>
                  <ol className="mt-2 space-y-2 border-l border-slate-200 pl-3">
                    {b.status_history.map((event) => (
                      <li key={event.id} className="text-xs text-slate-600">
                        <strong className="capitalize text-slate-800">
                          {event.previous_status
                            ? `${event.previous_status.replace("_", " ")} → ${event.status.replace("_", " ")}`
                            : event.status.replace("_", " ")}
                        </strong>
                        <span className="ml-2">{formatTimestamp(event.created_at)}</span>
                        {event.note && <p className="mt-0.5">{event.note}</p>}
                      </li>
                    ))}
                  </ol>
                </details>
              )}

              {(b.status === "approved" || b.status === "completed") && b.vendor && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {"public_contact_email" in b.vendor && b.vendor.public_contact_email && (
                    <a href={`mailto:${b.vendor.public_contact_email}`} className="inline-flex h-9 items-center rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-800">
                      Email host
                    </a>
                  )}
                  {"public_contact_phone" in b.vendor && b.vendor.public_contact_phone && (
                    <a href={`tel:${b.vendor.public_contact_phone}`} className="inline-flex h-9 items-center rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-800">
                      Call host
                    </a>
                  )}
                      {"public_whatsapp_number" in b.vendor && b.vendor.public_whatsapp_number && (
                        <a href={`https://wa.me/${b.vendor.public_whatsapp_number.replace(/\D/g, "")}`} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center rounded-lg border border-emerald-200 bg-emerald-50 px-3 text-xs font-semibold text-emerald-800">
                      WhatsApp
                    </a>
                  )}
                  {"public_pickup_location" in b.vendor && b.vendor.public_pickup_location && (
                    <span className="inline-flex h-9 items-center rounded-lg bg-slate-50 px-3 text-xs text-slate-700">
                      Pickup: {b.vendor.public_pickup_location}
                    </span>
                  )}
                  {"public_contact_email" in b.vendor &&
                    !b.vendor.public_contact_email &&
                    !b.vendor.public_contact_phone &&
                    !b.vendor.public_whatsapp_number &&
                    !b.vendor.public_pickup_location && (
                      <span className="text-xs text-slate-500">
                        The operator has not made direct contact details public.
                      </span>
                    )}
                </div>
              )}
            </div>

            {canCancel && (
              <button
                type="button"
                disabled={busyId === b.id}
                onClick={() => cancelBooking(b.id)}
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer shrink-0"
              >
                <XCircle className="h-4 w-4" />
                {busyId === b.id ? "Cancelling..." : "Cancel Request"}
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
