"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, XCircle, Flag } from "lucide-react";
import { SafetyBadge } from "@/components/ui/SafetyBadge";
import { useToast } from "@/components/ui/ToastProvider";
import { formatCurrency, formatTimestamp } from "@/lib/utils";
import type { Booking } from "@/types/database";

export function VendorBookingsClient({ bookings }: { bookings: Booking[] }) {
  const router = useRouter();
  const { notify } = useToast();
  const [notesMap, setNotesMap] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const act = async (id: string, action: "approve" | "decline" | "complete") => {
    setBusyId(id);
    try {
      const res = await fetch(`/api/bookings/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          notes: notesMap[id]?.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || "Failed to update request", "error");
        return;
      }
      notify(`Request marked ${data.booking.status}`, "success");
      router.refresh();
    } finally {
      setBusyId(null);
    }
  };

  if (bookings.length === 0) {
    return (
      <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-600">
        No customer booking requests or enquiries received yet.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {bookings.map((b) => (
        <div
          key={b.id}
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs font-bold bg-slate-100 px-2 py-0.5 rounded">
                  {b.reference_code}
                </span>
                <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-semibold capitalize text-teal-800">
                  {b.status.replace("_", " ")}
                </span>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold uppercase text-slate-600">
                  {b.request_type}
                </span>
                <SafetyBadge status={b.safety_status_at_booking} compact />
              </div>

              <h3 className="font-display text-lg font-bold text-slate-950">
                {b.listing?.title || "Listing"}
              </h3>
              <p className="text-xs text-slate-600">
                Traveler: <strong>{b.customer?.full_name || b.customer?.email}</strong>
                {b.customer?.phone ? ` · ${b.customer.phone}` : ""} (
                {b.customer?.experience_level || "beginner"}) · Trip Date:{" "}
                <strong>
                  {b.trip_date}
                  {b.end_date && b.end_date !== b.trip_date ? ` → ${b.end_date}` : ""}
                </strong>{" "}
                · {b.guest_count} guests ·{" "}
                {formatCurrency(Number(b.total_amount), b.currency)}
              </p>
              {b.customer_notes && (
                <p className="text-xs text-slate-700 bg-slate-50 rounded-lg px-3 py-2 mt-1 whitespace-pre-line">
                  Traveler note: {b.customer_notes}
                </p>
              )}
              {b.status_history && b.status_history.length > 0 && (
                <details className="pt-1">
                  <summary className="cursor-pointer text-xs font-semibold text-slate-700">
                    Status history ({b.status_history.length})
                  </summary>
                  <ol className="mt-2 space-y-1.5 border-l border-slate-200 pl-3">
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
            </div>
          </div>

          {(b.status === "pending_approval" || b.status === "approved") && (
            <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-slate-100">
              <input
                type="text"
                value={notesMap[b.id] ?? ""}
                onChange={(e) =>
                  setNotesMap((prev) => ({ ...prev, [b.id]: e.target.value }))
                }
                placeholder="Optional briefing note or dock instructions for guest..."
                className="h-10 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs"
              />
              {b.status === "pending_approval" && (
                <>
                  <button
                    type="button"
                    disabled={busyId === b.id}
                    onClick={() => act(b.id, "approve")}
                    className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Approve
                  </button>
                  <button
                    type="button"
                    disabled={busyId === b.id}
                    onClick={() => act(b.id, "decline")}
                    className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
                  >
                    <XCircle className="h-4 w-4" />
                    Decline
                  </button>
                </>
              )}
              {b.status === "approved" && (
                <button
                  type="button"
                  disabled={busyId === b.id}
                  onClick={() => act(b.id, "complete")}
                  className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#0A2540] px-4 text-xs font-semibold text-white cursor-pointer"
                >
                  <Flag className="h-4 w-4" />
                  Mark Completed
                </button>
              )}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
