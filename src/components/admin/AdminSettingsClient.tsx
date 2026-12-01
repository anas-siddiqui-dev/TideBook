"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui/ToastProvider";
import type { PlatformSetting } from "@/types/database";

export function AdminSettingsClient({ settings }: { settings: PlatformSetting[] }) {
  const router = useRouter();
  const { notify } = useToast();
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const toggleSetting = async (key: string, nextValue: boolean) => {
    setBusyKey(key);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key, value: nextValue }),
      });
      if (!res.ok) {
        notify("Failed to update setting", "error");
        return;
      }
      notify(`Updated ${key}`, "success");
      router.refresh();
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-3">
      {settings.map((s) => {
        const isBool = typeof s.value === "boolean";
        return (
          <div
            key={s.key}
            className="rounded-2xl border border-slate-200 bg-white p-4 flex items-center justify-between gap-4"
          >
            <div>
              <p className="font-mono text-xs font-bold text-slate-900">{s.key}</p>
              <p className="text-xs text-slate-600 mt-0.5">{s.description}</p>
            </div>
            {isBool ? (
              <button
                type="button"
                disabled={busyKey === s.key}
                onClick={() => toggleSetting(s.key, !s.value)}
                className={`h-9 min-w-20 rounded-xl px-3 text-xs font-bold cursor-pointer ${
                  s.value
                    ? "bg-emerald-600 text-white"
                    : "bg-slate-200 text-slate-800"
                }`}
              >
                {s.value ? "Enabled" : "Disabled"}
              </button>
            ) : (
              <span className="font-mono text-xs bg-slate-100 px-3 py-1.5 rounded-lg">
                {String(s.value)}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}
