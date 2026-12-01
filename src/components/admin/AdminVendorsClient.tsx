"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui/ToastProvider";
import type { Vendor, VendorStatus } from "@/types/database";

export function AdminVendorsClient({ vendors }: { vendors: Vendor[] }) {
  const router = useRouter();
  const { notify } = useToast();
  const [reasonMap, setReasonMap] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const moderate = async (id: string, status: VendorStatus) => {
    setBusyId(id);
    try {
      const res = await fetch(`/api/admin/vendors/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status,
          rejection_reason: reasonMap[id]?.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || "Failed to update operator", "error");
        return;
      }
      notify(`Operator updated to ${status}`, "success");
      router.refresh();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      {vendors.map((v) => (
        <div
          key={v.id}
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <span
                className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold uppercase ${
                  v.status === "approved"
                    ? "bg-emerald-50 text-emerald-800"
                    : v.status === "pending"
                      ? "bg-amber-50 text-amber-800"
                      : "bg-rose-50 text-rose-800"
                }`}
              >
                {v.status}
              </span>
              <h3 className="font-display text-lg font-bold text-slate-950 mt-1">
                {v.business_name}
              </h3>
              <p className="text-xs text-slate-600">
                {v.base_location} · {v.contact_email} · {v.contact_phone}
                {v.license_number ? ` · License: ${v.license_number}` : ""}
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-slate-100">
            <input
              type="text"
              value={reasonMap[v.id] ?? ""}
              onChange={(e) =>
                setReasonMap((prev) => ({ ...prev, [v.id]: e.target.value }))
              }
              placeholder="Optional note / rejection reason..."
              className="h-10 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs"
            />
            <button
              type="button"
              disabled={busyId === v.id}
              onClick={() => moderate(v.id, "approved")}
              className="h-10 rounded-xl bg-emerald-600 px-3.5 text-xs font-semibold text-white cursor-pointer"
            >
              Approve
            </button>
            <button
              type="button"
              disabled={busyId === v.id}
              onClick={() => moderate(v.id, "rejected")}
              className="h-10 rounded-xl border border-rose-200 bg-rose-50 px-3.5 text-xs font-semibold text-rose-700 cursor-pointer"
            >
              Reject
            </button>
            <button
              type="button"
              disabled={busyId === v.id}
              onClick={() => moderate(v.id, "suspended")}
              className="h-10 rounded-xl border border-slate-200 px-3.5 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              Suspend
            </button>
          </div>
        </div>
      ))}
      {vendors.length === 0 && (
        <p className="text-sm text-slate-500">No operator registrations yet.</p>
      )}
    </div>
  );
}
