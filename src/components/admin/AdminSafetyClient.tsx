"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw, ShieldAlert, Save, MapPinPlus } from "lucide-react";
import { useToast } from "@/components/ui/ToastProvider";
import { SafetyBadge } from "@/components/ui/SafetyBadge";
import { formatCategoryLabel, formatTimestamp } from "@/lib/utils";
import type { Destination, ListingCategory, SafetyGrade, SafetyRule, SafetyStatus } from "@/types/database";

interface AdminSafetyClientProps {
  destinations: Destination[];
  rules: SafetyRule[];
  history: SafetyStatus[];
}

export function AdminSafetyClient({
  destinations,
  rules,
  history,
}: AdminSafetyClientProps) {
  const router = useRouter();
  const { notify } = useToast();

  const [syncing, setSyncing] = useState(false);

  // Manual override form
  const [destId, setDestId] = useState(destinations[0]?.id ?? "");
  const [category, setCategory] = useState<ListingCategory>("boat");
  const [status, setStatus] = useState<SafetyGrade>("CAUTION");
  const [explanation, setExplanation] = useState("");
  const [recommendedAction, setRecommendedAction] = useState(
    "Follow local harbor master guidance before leaving dock."
  );
  const [warningsText, setWarningsText] = useState("");
  const [windKnots, setWindKnots] = useState("");
  const [waveMeters, setWaveMeters] = useState("");
  const [overriding, setOverriding] = useState(false);

  // Rule editor state
  const [editingRules, setEditingRules] = useState<SafetyRule[]>(rules);

  // New destination
  const [newDestName, setNewDestName] = useState("");
  const [newDestRegion, setNewDestRegion] = useState("");
  const [newDestCountry, setNewDestCountry] = useState("");
  const [newDestCountryCode, setNewDestCountryCode] = useState("");
  const [newDestLocality, setNewDestLocality] = useState("");
  const [newDestTimeZone, setNewDestTimeZone] = useState("");
  const [newDestCurrency, setNewDestCurrency] = useState("");
  const [newDestLat, setNewDestLat] = useState("");
  const [newDestLng, setNewDestLng] = useState("");
  const [newDestDesc, setNewDestDesc] = useState("");

  const handleSyncOpenMeteo = async () => {
    setSyncing(true);
    try {
      const res = await fetch("/api/safety/sync", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || "Open-Meteo sync failed", "error");
      } else {
        notify(`Synced ${data.syncedCount} destination/category readings from Open-Meteo.`, "success");
        router.refresh();
      }
    } finally {
      setSyncing(false);
    }
  };

  const handleManualOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    setOverriding(true);
    try {
      const res = await fetch("/api/admin/safety/override", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          destination_id: destId,
          category,
          status,
          explanation,
          warnings: warningsText
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          recommended_action: recommendedAction,
          wind_knots: windKnots ? Number(windKnots) : null,
          wave_meters: waveMeters ? Number(waveMeters) : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || "Override failed", "error");
        return;
      }
      notify("Manual harbor override recorded and active.", "success");
      setExplanation("");
      router.refresh();
    } finally {
      setOverriding(false);
    }
  };

  const handleSaveRule = async (rule: SafetyRule) => {
    const res = await fetch("/api/admin/safety/rules", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(rule),
    });
    const data = await res.json();
    if (!res.ok) {
      notify(data.error || "Could not update safety rule", "error");
      return;
    }
    notify(`Saved rule "${rule.name}"`, "success");
    router.refresh();
  };

  const handleCreateDestination = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/destinations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: newDestName,
        region: newDestRegion,
        country: newDestCountry,
        country_code: newDestCountryCode || null,
        locality: newDestLocality || null,
        admin_area: newDestRegion || null,
        time_zone: newDestTimeZone || null,
        default_currency: newDestCurrency || null,
        latitude: Number(newDestLat),
        longitude: Number(newDestLng),
        description: newDestDesc,
        is_featured: true,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      notify(data.error || "Could not create destination", "error");
      return;
    }
    notify(`Added destination "${data.destination.name}"`, "success");
    setNewDestName("");
    setNewDestRegion("");
    setNewDestCountry("");
    setNewDestCountryCode("");
    setNewDestLocality("");
    setNewDestTimeZone("");
    setNewDestCurrency("");
    setNewDestLat("");
    setNewDestLng("");
    setNewDestDesc("");
    router.refresh();
  };

  return (
    <div className="space-y-8">
      {/* Live Open-Meteo Sync */}
      <div className="rounded-3xl border border-teal-200 bg-teal-50/60 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-950">
            Sync Live Open-Meteo Marine & Wind Telemetry
          </h2>
          <p className="text-xs text-slate-700 mt-0.5">
            Fetches live wave height, swell, sea surface temperature, and wind knots for all active coastal coordinates and evaluates them against your safety rules.
          </p>
        </div>
        <button
          type="button"
          disabled={syncing}
          onClick={handleSyncOpenMeteo}
          className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#0A2540] px-5 text-sm font-semibold text-white hover:bg-[#113a63] cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${syncing ? "animate-spin" : ""}`} />
          {syncing ? "Syncing..." : "Sync Open-Meteo Now"}
        </button>
      </div>

      {/* Manual Override & Rules */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form
          onSubmit={handleManualOverride}
          className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-4"
        >
          <h2 className="font-display text-lg font-bold text-slate-950 flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 text-amber-600" />
            Manual Harbor Master Override
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select
              value={destId}
              onChange={(e) => setDestId(e.target.value)}
              className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs"
            >
              {destinations.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as ListingCategory)}
              className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs"
            >
              <option value="beach_hut">Beach Huts</option>
              <option value="boat">Boats</option>
              <option value="jet_ski">Jet Skis</option>
            </select>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as SafetyGrade)}
              className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold"
            >
              <option value="GO">GO</option>
              <option value="CAUTION">CAUTION</option>
              <option value="NO-GO">NO-GO</option>
              <option value="UNAVAILABLE">UNAVAILABLE</option>
            </select>
          </div>

          <textarea
            rows={3}
            required
            value={explanation}
            onChange={(e) => setExplanation(e.target.value)}
            placeholder="Reason for harbor advisory or override..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs"
          />

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              value={warningsText}
              onChange={(e) => setWarningsText(e.target.value)}
              placeholder="Warnings (comma-separated)"
              className="h-10 sm:col-span-3 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs"
            />
            <input
              type="number"
              step="0.1"
              value={windKnots}
              onChange={(e) => setWindKnots(e.target.value)}
              placeholder="Wind kt (opt)"
              className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs"
            />
            <input
              type="number"
              step="0.1"
              value={waveMeters}
              onChange={(e) => setWaveMeters(e.target.value)}
              placeholder="Wave m (opt)"
              className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs"
            />
            <input
              type="text"
              value={recommendedAction}
              onChange={(e) => setRecommendedAction(e.target.value)}
              required
              placeholder="Recommended action"
              className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs"
            />
          </div>

          <button
            type="submit"
            disabled={overriding}
            className="h-11 rounded-xl bg-[#0A2540] px-5 text-xs font-semibold text-white cursor-pointer"
          >
            {overriding ? "Applying..." : "Apply Safety Override"}
          </button>
        </form>

        {/* Add Coastal Destination */}
        <form
          onSubmit={handleCreateDestination}
          className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-4"
        >
          <h2 className="font-display text-lg font-bold text-slate-950 flex items-center gap-2">
            <MapPinPlus className="h-5 w-5 text-teal-700" />
            Add Coastal Destination
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              value={newDestName}
              onChange={(e) => setNewDestName(e.target.value)}
              placeholder="Destination name (e.g. Destin Harbor)"
              className="h-10 sm:col-span-2 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs"
            />
            <input
              type="text"
              required
              value={newDestRegion}
              onChange={(e) => setNewDestRegion(e.target.value)}
              placeholder="Region / State"
              className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs"
            />
            <input
              type="text"
              required
              value={newDestCountry}
              onChange={(e) => setNewDestCountry(e.target.value)}
              placeholder="Country"
              className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs"
            />
            <input
              type="text"
              value={newDestCountryCode}
              onChange={(e) => setNewDestCountryCode(e.target.value.toUpperCase())}
              placeholder="Country code (e.g. PT)"
              maxLength={2}
              aria-label="Destination ISO country code"
              className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs uppercase"
            />
            <input
              type="text"
              value={newDestLocality}
              onChange={(e) => setNewDestLocality(e.target.value)}
              placeholder="Locality (optional)"
              aria-label="Destination locality"
              className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs"
            />
            <input
              type="text"
              value={newDestTimeZone}
              onChange={(e) => setNewDestTimeZone(e.target.value)}
              placeholder="IANA time zone (e.g. Europe/Lisbon)"
              aria-label="Destination IANA time zone"
              className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs"
            />
            <input
              type="text"
              value={newDestCurrency}
              onChange={(e) => setNewDestCurrency(e.target.value.toUpperCase())}
              placeholder="Currency (e.g. EUR)"
              maxLength={3}
              aria-label="Destination ISO currency code"
              className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs uppercase"
            />
            <input
              type="number"
              step="0.0001"
              required
              value={newDestLat}
              onChange={(e) => setNewDestLat(e.target.value)}
              placeholder="Latitude (e.g. 30.3935)"
              className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs"
            />
            <input
              type="number"
              step="0.0001"
              required
              value={newDestLng}
              onChange={(e) => setNewDestLng(e.target.value)}
              placeholder="Longitude (e.g. -86.4958)"
              className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs"
            />
            <textarea
              rows={2}
              required
              value={newDestDesc}
              onChange={(e) => setNewDestDesc(e.target.value)}
              placeholder="Coastal characteristics and protected waters..."
              className="sm:col-span-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs"
            />
          </div>
          <button
            type="submit"
            className="h-11 rounded-xl bg-teal-600 px-5 text-xs font-semibold text-white hover:bg-teal-700 cursor-pointer"
          >
            Create Destination
          </button>
        </form>
      </div>

      {/* Editable Safety Threshold Rules */}
      <section className="space-y-3">
        <h2 className="font-display text-lg font-bold text-slate-950">
          Configurable Safety Rule Thresholds
        </h2>
        <div className="space-y-3">
          {editingRules.map((rule, idx) => (
            <div
              key={rule.id}
              className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-sm text-slate-950">
                  {rule.name}{" "}
                  <span className="text-xs font-normal text-slate-500">
                    ({formatCategoryLabel(rule.category)})
                  </span>
                </p>
                <button
                  type="button"
                  onClick={() => handleSaveRule(rule)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 text-xs font-semibold text-white cursor-pointer"
                >
                  <Save className="h-3.5 w-3.5" />
                  Save Rule
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 text-xs">
                {(
                  [
                    ["Caution Wind (kt)", "caution_wind_knots"],
                    ["NO-GO Wind (kt)", "nogo_wind_knots"],
                    ["Caution Wave (m)", "caution_wave_meters"],
                    ["NO-GO Wave (m)", "nogo_wave_meters"],
                    ["Caution Swell (m)", "caution_swell_meters"],
                    ["NO-GO Swell (m)", "nogo_swell_meters"],
                  ] as [string, string][]
                ).map(([label, field]) => (
                  <div key={field}>
                    <label className="block text-[11px] text-slate-500 mb-1">{label}</label>
                    <input
                      type="number"
                      step="0.1"
                      value={rule[field as keyof SafetyRule] as number}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        const key = field as keyof SafetyRule;
                        setEditingRules((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, [key]: val } : r))
                        );
                      }}
                      className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2"
                    />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Update History */}
      <section className="space-y-3">
        <h2 className="font-display text-lg font-bold text-slate-950">
          Recent Safety Status History
        </h2>
        <div className="space-y-2">
          {history.slice(0, 15).map((h) => (
            <div
              key={h.id}
              className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs flex flex-wrap items-center justify-between gap-2"
            >
              <div className="flex flex-wrap items-center gap-2">
                <SafetyBadge status={h.status} isLiveVerified={h.is_live_verified} compact />
                <span className="font-semibold text-slate-900">
                  {h.destination?.name || h.destination_id}
                </span>
                <span className="text-slate-500">· {formatCategoryLabel(h.category)}</span>
                <span className="text-slate-600">· {h.source_name}</span>
              </div>
              <span className="text-slate-400">{formatTimestamp(h.created_at)}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
