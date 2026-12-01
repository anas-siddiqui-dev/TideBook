"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";

export function SafetyRefreshButton() {
  const router = useRouter();
  const [refreshing, setRefreshing] = useState(false);
  const [message, setMessage] = useState("");

  const refresh = async () => {
    setRefreshing(true);
    setMessage("");
    try {
      const response = await fetch("/api/safety/refresh", { method: "POST" });
      const result = await response.json();
      if (!response.ok) {
        const savedCount = Number(result.syncedCount) || 0;
        setMessage(
          savedCount > 0
            ? `Saved ${savedCount} status records, but live telemetry could not be fully verified: ${result.error || "unknown provider error"}`
            : result.error || "Live sea conditions could not be refreshed."
        );
        if (savedCount > 0) router.refresh();
        return;
      }

      setMessage(`Updated ${result.syncedCount} Sea Gate readings from Open-Meteo.`);
      router.refresh();
    } catch {
      setMessage("The live sea-data service could not be reached. Please try again later.");
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div className="flex flex-col items-start gap-2 sm:items-end">
      <button
        type="button"
        onClick={refresh}
        disabled={refreshing}
        className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 text-xs font-semibold text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-60"
      >
        <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
        {refreshing ? "Refreshing sea conditions..." : "Refresh Sea Conditions"}
      </button>
      {message && (
        <p aria-live="polite" className="max-w-sm text-xs text-slate-600 sm:text-right">
          {message}
        </p>
      )}
    </div>
  );
}
