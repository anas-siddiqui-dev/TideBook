"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Edit3, Trash2 } from "lucide-react";
import { useToast } from "@/components/ui/ToastProvider";
import { formatCategorySingular, formatCurrency } from "@/lib/utils";
import type { Listing } from "@/types/database";

export function VendorListingsClient({ listings }: { listings: Listing[] }) {
  const router = useRouter();
  const { notify } = useToast();
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const handleDelete = async (id: string) => {
    setDeleting(true);
    try {
      const res = await fetch(`/api/vendor/listings/${id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || "Could not delete listing", "error");
        return;
      }
      notify("Listing deleted.", "success");
      setConfirmId(null);
      router.refresh();
    } finally {
      setDeleting(false);
    }
  };

  if (listings.length === 0) {
    return (
      <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center space-y-3">
        <p className="font-display text-lg font-bold text-slate-900">No listings created yet</p>
        <p className="text-sm text-slate-600">
          Add your first beach hut, boat, or jet ski to start receiving guided booking requests.
        </p>
        <Link
          href="/vendor/listings/new"
          className="inline-flex h-11 items-center rounded-xl bg-[#0A2540] px-4 text-sm font-semibold text-white"
        >
          + New Listing
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {listings.map((l) => (
        <div
          key={l.id}
          className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm"
        >
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                {formatCategorySingular(l.category)}
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${
                  l.approval_status === "approved"
                    ? "bg-emerald-50 text-emerald-800"
                    : l.approval_status === "rejected"
                      ? "bg-rose-50 text-rose-800"
                      : "bg-amber-50 text-amber-800"
                }`}
              >
                {l.approval_status}
              </span>
            </div>
            <h3 className="font-display text-lg font-bold text-slate-950">{l.title}</h3>
            <p className="text-xs text-slate-600">
              {l.destination?.name} · {formatCurrency(Number(l.price_amount), l.currency)} · Up to{" "}
              {l.capacity} guests
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Link
              href={`/vendor/listings/${l.id}/edit`}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
            >
              <Edit3 className="h-3.5 w-3.5" />
              Edit & Photos
            </Link>

            {confirmId === l.id ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => handleDelete(l.id)}
                  className="h-10 rounded-xl bg-rose-600 px-3 text-xs font-semibold text-white cursor-pointer"
                >
                  Confirm Delete
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmId(null)}
                  className="h-10 rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmId(l.id)}
                className="inline-flex h-10 items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete
              </button>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
