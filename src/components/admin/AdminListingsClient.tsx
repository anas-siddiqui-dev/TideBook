"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui/ToastProvider";
import { ClientLocationMap } from "@/components/location/ClientLocationMap";
import { formatCategorySingular, formatCurrency } from "@/lib/utils";
import type { ApprovalStatus, Listing } from "@/types/database";

export function AdminListingsClient({ listings }: { listings: Listing[] }) {
  const router = useRouter();
  const { notify } = useToast();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [reasonMap, setReasonMap] = useState<Record<string, string>>({});
  const [verifiedLocations, setVerifiedLocations] = useState<Record<string, boolean>>({});

  const moderate = async (id: string, approval_status: ApprovalStatus) => {
    setBusyId(id);
    try {
      const res = await fetch(`/api/admin/listings/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          approval_status,
          rejection_reason: reasonMap[id]?.trim() || undefined,
          location_verified: verifiedLocations[id] ?? false,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || "Moderation failed", "error");
        return;
      }
      notify(`Listing ${approval_status}`, "success");
      router.refresh();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      {listings.map((l) => (
        <div
          key={l.id}
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3"
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold">
              {formatCategorySingular(l.category)}
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold uppercase ${
                l.approval_status === "approved"
                  ? "bg-emerald-50 text-emerald-800"
                  : l.approval_status === "pending"
                    ? "bg-amber-50 text-amber-800"
                    : "bg-rose-50 text-rose-800"
              }`}
            >
              {l.approval_status}
            </span>
          </div>
          <h3 className="font-display text-lg font-bold text-slate-950">{l.title}</h3>
          <p className="text-xs text-slate-600">
            Operator: {l.vendor?.business_name} · {l.destination?.name} ·{" "}
            {formatCurrency(Number(l.price_amount), l.currency)}
          </p>

          {l.latitude != null && l.longitude != null ? (
            <div className="space-y-2">
              <ClientLocationMap
                latitude={l.latitude}
                longitude={l.longitude}
                label={`Review ${l.title} map location`}
                height={180}
                onChange={() => undefined}
              />
              <label className="inline-flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={verifiedLocations[l.id] ?? l.location_verified ?? false}
                  onChange={(event) =>
                    setVerifiedLocations((previous) => ({
                      ...previous,
                      [l.id]: event.target.checked,
                    }))
                  }
                  className="h-4 w-4 rounded border-slate-300"
                />
                I reviewed this precise location on the map
              </label>
            </div>
          ) : (
            <p className="text-xs text-amber-800">
              No precise coordinates. This listing will not appear in radius-based search.
            </p>
          )}

          <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-slate-100">
            <input
              type="text"
              value={reasonMap[l.id] ?? ""}
              onChange={(e) =>
                setReasonMap((prev) => ({ ...prev, [l.id]: e.target.value }))
              }
              placeholder="Moderation note / rejection reason..."
              className="h-10 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs"
            />
            <button
              type="button"
              disabled={busyId === l.id}
              onClick={() => moderate(l.id, "approved")}
              className="h-10 rounded-xl bg-emerald-600 px-3.5 text-xs font-semibold text-white cursor-pointer"
            >
              Approve
            </button>
            <button
              type="button"
              disabled={busyId === l.id}
              onClick={() => moderate(l.id, "rejected")}
              className="h-10 rounded-xl border border-rose-200 bg-rose-50 px-3.5 text-xs font-semibold text-rose-700 cursor-pointer"
            >
              Reject
            </button>
          </div>
        </div>
      ))}
      {listings.length === 0 && (
        <p className="text-sm text-slate-500">No listings submitted yet.</p>
      )}
    </div>
  );
}
