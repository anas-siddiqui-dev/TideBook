import Link from "next/link";
import { ShieldCheck, Clock, Database, AlertTriangle } from "lucide-react";
import { getSafetyOverviewData } from "@/lib/services/safety.service";
import { getIntegrationStatus } from "@/lib/env";
import { SetupBanner } from "@/components/ui/SetupBanner";
import { SafetyBadge } from "@/components/ui/SafetyBadge";
import { SafetyRefreshButton } from "@/components/safety/SafetyRefreshButton";
import { formatCategoryLabel, formatTimestamp } from "@/lib/utils";
import type { ListingCategory } from "@/types/database";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Sea-Condition Safety Gate",
};

export default async function SafetyMonitorPage() {
  const [integrationStatus, overview] = await Promise.all([
    Promise.resolve(getIntegrationStatus()),
    getSafetyOverviewData(),
  ]);

  const categories: ListingCategory[] = ["beach_hut", "boat", "jet_ski", "coastal_gear"];
  const statusMap = new Map(
    overview.statuses.map((s) => [`${s.destination_id}:${s.category}`, s])
  );

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 pb-24 space-y-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-800">
            <ShieldCheck className="h-3.5 w-3.5" />
            Sea-Condition Safety Rules Engine
          </span>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-950">
            Coastal Sea Gate Monitor
          </h1>
          <p className="text-sm text-slate-600 max-w-2xl">
            Every destination and category is evaluated against configurable wind, wave, and swell limits. When telemetry has not been synced or is stale, TideBook explicitly displays UNAVAILABLE.
          </p>
        </div>
        <div className="flex flex-col items-start gap-2 sm:items-end">
          <SafetyRefreshButton />
          <Link
            href="/admin/safety"
            prefetch={false}
            className="inline-flex h-10 items-center justify-center rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-800 hover:bg-slate-50"
          >
            Admin Safety Console →
          </Link>
        </div>
      </div>

      <SetupBanner status={integrationStatus} />

      {/* Destination Matrix */}
      <section className="space-y-4">
        <h2 className="font-display text-xl font-bold text-slate-950">
          Destination Conditions by Category
        </h2>
        <p className="text-xs text-slate-600">
          Conditions are sourced from Open-Meteo Marine and weather APIs. Operator assets are approved TideBook listings; they are not AIS vessel tracking.
        </p>

        {overview.destinations.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600">
            No coastal destinations loaded yet. Run Supabase migrations to seed coastal hubs.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {overview.destinations.map((dest) => (
              <div
                key={dest.id}
                className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <Link
                      href={`/destinations/${dest.slug}`}
                      className="font-display text-lg font-bold text-slate-950 hover:text-teal-700"
                    >
                      {dest.name}
                    </Link>
                    <p className="text-xs text-slate-500">
                      {dest.region}, {dest.country} ({dest.latitude}, {dest.longitude})
                    </p>
                  </div>
                  <Link
                    href="/explore"
                    className="text-xs font-semibold text-teal-700 hover:underline shrink-0"
                  >
                    View trips →
                  </Link>
                </div>

                <div className="space-y-3">
                  {categories.map((cat) => {
                    const st = statusMap.get(`${dest.id}:${cat}`);
                    return (
                      <div
                        key={cat}
                        className="rounded-2xl border border-slate-100 bg-slate-50 p-3.5 space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                            {formatCategoryLabel(cat)}
                          </span>
                          <SafetyBadge
                            status={st?.status ?? "UNAVAILABLE"}
                            isLiveVerified={st?.is_live_verified}
                            compact
                          />
                        </div>
                        <p className="text-xs text-slate-700 leading-relaxed">
                          {st?.explanation ?? "No reading available."}
                        </p>
                        {st?.warnings && st.warnings.length > 0 && (
                          <p className="text-[11px] font-medium text-amber-800 flex items-center gap-1">
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                            {st.warnings.join(" · ")}
                          </p>
                        )}
                        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                          <span>Wind: {st?.wind_knots != null ? `${st.wind_knots} kt` : "N/A"}</span>
                          <span>Wave: {st?.wave_meters != null ? `${st.wave_meters} m` : "N/A"}</span>
                          <span>Swell: {st?.swell_meters != null ? `${st.swell_meters} m` : "N/A"}</span>
                          <span>Water: {st?.water_temp_c != null ? `${st.water_temp_c} °C` : "N/A"}</span>
                          <span className="inline-flex items-center gap-1 ml-auto">
                            <Clock className="h-3 w-3" />
                            {st?.observed_at
                              ? formatTimestamp(st.observed_at)
                              : "No verified observation time"}
                          </span>
                        </div>
                        <div className="border-t border-slate-200 pt-2">
                          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                            Approved operator assets
                          </p>
                          {overview.operatorAssets.filter(
                            (asset) => asset.destination_id === dest.id && asset.category === cat
                          ).length > 0 ? (
                            <ul className="mt-1 space-y-1">
                              {overview.operatorAssets
                                .filter(
                                  (asset) =>
                                    asset.destination_id === dest.id && asset.category === cat
                                )
                                .slice(0, 3)
                                .map((asset) => (
                                  <li key={asset.id} className="text-xs text-slate-700">
                                    <Link
                                      href={`/listings/${asset.id}`}
                                      className="font-semibold text-teal-800 hover:underline"
                                    >
                                      {asset.title}
                                    </Link>
                                    {asset.vendor?.business_name
                                      ? ` · ${asset.vendor.business_name}`
                                      : ""}
                                    {asset.meeting_point ? ` · ${asset.meeting_point}` : ""}
                                  </li>
                                ))}
                            </ul>
                          ) : (
                            <p className="mt-1 text-xs text-slate-500">
                              No approved available listing for this category at this destination.
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Active Rules Table */}
      <section id="rules" className="space-y-4">
        <h2 className="font-display text-xl font-bold text-slate-950">
          Configured Sea-Condition Rules
        </h2>
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">
              <tr>
                <th className="px-4 py-3">Rule</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Wind (Caution / No-Go)</th>
                <th className="px-4 py-3">Wave (Caution / No-Go)</th>
                <th className="px-4 py-3">Swell (Caution / No-Go)</th>
                <th className="px-4 py-3">Max Data Age</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {overview.rules.map((r) => (
                <tr key={r.id}>
                  <td className="px-4 py-3 font-medium text-slate-900">{r.name}</td>
                  <td className="px-4 py-3 text-slate-600">{formatCategoryLabel(r.category)}</td>
                  <td className="px-4 py-3 text-slate-700">
                    {r.caution_wind_knots} kt / {r.nogo_wind_knots} kt
                  </td>
                  <td className="px-4 py-3 text-slate-700">
                    {r.caution_wave_meters} m / {r.nogo_wave_meters} m
                  </td>
                  <td className="px-4 py-3 text-slate-700">
                    {r.caution_swell_meters} m / {r.nogo_swell_meters} m
                  </td>
                  <td className="px-4 py-3 text-slate-600">{r.max_data_age_minutes} min</td>
                </tr>
              ))}
              {overview.rules.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                    No safety rules loaded.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Sources */}
      <section className="space-y-3">
        <h2 className="font-display text-xl font-bold text-slate-950 flex items-center gap-2">
          <Database className="h-5 w-5 text-teal-700" />
          Telemetry Data Sources
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {overview.sources.map((src) => (
            <div key={src.id} className="rounded-2xl border border-slate-200 bg-white p-4 space-y-1">
              <div className="flex items-center justify-between">
                <p className="font-semibold text-slate-900">{src.name}</p>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                  {src.last_sync_status}
                </span>
              </div>
              <p className="text-xs text-slate-500">Provider: {src.provider_type}</p>
              <p className="text-xs text-slate-500">
                Last sync: {formatTimestamp(src.last_sync_at)}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
