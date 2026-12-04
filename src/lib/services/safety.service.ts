import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type {
  Destination,
  ListingCategory,
  SafetyGrade,
  SafetyRule,
  SafetySource,
  SafetyStatus,
  PublicVendor,
} from "@/types/database";

export interface MarineReading {
  windKnots: number | null;
  waveMeters: number | null;
  swellMeters: number | null;
  waterTempC: number | null;
  observedAt: string | null;
}

export interface SafetyEvaluation {
  status: SafetyGrade;
  explanation: string;
  warnings: string[];
  recommendedAction: string;
}

export interface SafetyOperatorAsset {
  id: string;
  title: string;
  category: ListingCategory;
  destination_id: string;
  meeting_point: string;
  vendor: Pick<PublicVendor, "business_name" | "base_location"> | null;
}

export interface ListingSafetyCoordinates {
  id: string;
  destination_id: string;
  category: ListingCategory;
  latitude: number | null;
  longitude: number | null;
  location_verified: boolean;
}

export async function getLiveListingSafetyStatus(
  listing: ListingSafetyCoordinates
): Promise<SafetyStatus> {
  const createdAt = new Date().toISOString();
  const base: SafetyStatus = {
    id: `listing-live-${listing.id}`,
    destination_id: listing.destination_id,
    category: listing.category,
    status: "UNAVAILABLE",
    explanation: "Live safety could not be verified for this listing.",
    warnings: ["No verified live listing safety result"],
    recommended_action: "Confirm current conditions with the local operator before travel.",
    source_id: null,
    source_name: "Open-Meteo unavailable",
    is_live_verified: false,
    wind_knots: null,
    wave_meters: null,
    swell_meters: null,
    water_temp_c: null,
    observed_at: null,
    updated_by: null,
    created_at: createdAt,
  };
  if (
    !listing.location_verified ||
    listing.latitude === null ||
    listing.longitude === null ||
    !Number.isFinite(listing.latitude) ||
    !Number.isFinite(listing.longitude)
  ) {
    return {
      ...base,
      explanation: "The listing does not have verified coordinates, so weather cannot be checked at its actual location.",
      warnings: ["Listing coordinates are missing or unverified"],
      recommended_action: "Ask an administrator to verify the listing location before relying on a safety status.",
      source_name: "Verified listing coordinates unavailable",
    };
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return {
      ...base,
      explanation: "Safety rules are unavailable because the server database is not configured.",
      warnings: ["Safety rules could not be loaded"],
    };
  }

  const [{ data: rule, error: ruleError }, weather] = await Promise.all([
    admin
      .from("safety_rules")
      .select("*")
      .eq("category", listing.category)
      .eq("is_active", true)
      .maybeSingle<SafetyRule>(),
    fetchOpenMeteoReading(listing.latitude, listing.longitude),
  ]);
  if (ruleError || !rule) {
    return {
      ...base,
      explanation: "No active safety rule is configured for this listing category.",
      warnings: ["Safety evaluation rule is unavailable"],
      recommended_action: "Ask an administrator to configure the category safety rule.",
    };
  }
  if (!weather.reading) {
    return {
      ...base,
      explanation: weather.error ?? "Open-Meteo did not return a current reading for the listing location.",
      warnings: ["Live weather data is unavailable"],
    };
  }

  const evaluation = evaluateSeaConditions(weather.reading, rule, listing.category);
  return {
    ...base,
    status: evaluation.status,
    explanation: evaluation.explanation,
    warnings: evaluation.warnings,
    recommended_action: evaluation.recommendedAction,
    source_name: "Open-Meteo Marine and Weather APIs",
    is_live_verified: evaluation.status !== "UNAVAILABLE",
    wind_knots: weather.reading.windKnots,
    wave_meters: weather.reading.waveMeters,
    swell_meters: weather.reading.swellMeters,
    water_temp_c: weather.reading.waterTempC,
    observed_at: weather.reading.observedAt,
  };
}

function toFiniteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function toNonNegativeNumber(value: unknown): number | null {
  const parsed = toFiniteNumber(value);
  return parsed !== null && parsed >= 0 ? parsed : null;
}

function toUtcTimestamp(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const hasTimezone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(value);
  const timestamp = Date.parse(hasTimezone ? value : `${value}Z`);
  return Number.isFinite(timestamp) ? new Date(timestamp).toISOString() : null;
}

/**
 * Pure configurable safety rules engine.
 * Never fabricates live conditions: missing or stale readings yield UNAVAILABLE.
 */
export function evaluateSeaConditions(
  reading: MarineReading,
  rule: Pick<
    SafetyRule,
    | "caution_wind_knots"
    | "nogo_wind_knots"
    | "caution_wave_meters"
    | "nogo_wave_meters"
    | "caution_swell_meters"
    | "nogo_swell_meters"
    | "max_data_age_minutes"
  >,
  category: ListingCategory,
  nowMs = Date.now()
): SafetyEvaluation {
  if (!reading.observedAt) {
    return {
      status: "UNAVAILABLE",
      explanation: "No observation timestamp was returned by the marine telemetry source.",
      warnings: ["Unverified live sea conditions"],
      recommendedAction: "Confirm local harbor conditions directly with the operator before departure.",
    };
  }

  const observedMs = new Date(reading.observedAt).getTime();
  if (Number.isNaN(observedMs)) {
    return {
      status: "UNAVAILABLE",
      explanation: "Invalid observation timestamp from marine telemetry source.",
      warnings: ["Unverified observation timestamp"],
      recommendedAction: "Refresh marine telemetry or verify locally with the harbor master.",
    };
  }

  const ageMinutes = (nowMs - observedMs) / 60_000;
  if (ageMinutes < -5) {
    return {
      status: "UNAVAILABLE",
      explanation: "Marine telemetry observation is unexpectedly in the future.",
      warnings: ["Invalid observation timestamp"],
      recommendedAction: "Refresh marine telemetry or verify locally with the harbor master.",
    };
  }
  if (ageMinutes > rule.max_data_age_minutes) {
    return {
      status: "UNAVAILABLE",
      explanation: `Latest marine reading is ${Math.round(ageMinutes)} minutes old, exceeding the ${rule.max_data_age_minutes}-minute freshness limit.`,
      warnings: ["Stale marine telemetry"],
      recommendedAction: "Sync live marine telemetry before approving or departing on trips.",
    };
  }

  const hasWind =
    reading.windKnots !== null && Number.isFinite(reading.windKnots) && reading.windKnots >= 0;
  const hasWave =
    reading.waveMeters !== null && Number.isFinite(reading.waveMeters) && reading.waveMeters >= 0;
  const hasSwell =
    reading.swellMeters !== null &&
    Number.isFinite(reading.swellMeters) &&
    reading.swellMeters >= 0;

  if (!hasWind || (category !== "beach_hut" && (!hasWave || !hasSwell))) {
    return {
      status: "UNAVAILABLE",
      explanation:
        category === "beach_hut"
          ? "Marine station returned no valid wind metric for this location."
          : "Marine station did not return valid wind, wave, and swell metrics for this activity.",
      warnings: ["Incomplete sea telemetry"],
      recommendedAction: "Refresh marine telemetry or verify conditions directly with the local operator.",
    };
  }

  const warnings: string[] = [];
  let isNoGo = false;
  let isCaution = false;

  if (hasWind && reading.windKnots !== null) {
    if (reading.windKnots >= rule.nogo_wind_knots) {
      isNoGo = true;
      warnings.push(
        `Wind speed ${reading.windKnots.toFixed(1)} kt exceeds NO-GO limit (${rule.nogo_wind_knots} kt).`
      );
    } else if (reading.windKnots >= rule.caution_wind_knots) {
      isCaution = true;
      warnings.push(
        `Elevated wind at ${reading.windKnots.toFixed(1)} kt (CAUTION threshold ${rule.caution_wind_knots} kt).`
      );
    }
  }

  if (hasWave && reading.waveMeters !== null) {
    if (reading.waveMeters >= rule.nogo_wave_meters) {
      isNoGo = true;
      warnings.push(
        `Wave height ${reading.waveMeters.toFixed(2)} m exceeds NO-GO limit (${rule.nogo_wave_meters} m).`
      );
    } else if (reading.waveMeters >= rule.caution_wave_meters) {
      isCaution = true;
      warnings.push(
        `Moderate wave chop at ${reading.waveMeters.toFixed(2)} m (CAUTION threshold ${rule.caution_wave_meters} m).`
      );
    }
  }

  if (hasSwell && reading.swellMeters !== null) {
    if (reading.swellMeters >= rule.nogo_swell_meters) {
      isNoGo = true;
      warnings.push(
        `Swell height ${reading.swellMeters.toFixed(2)} m exceeds NO-GO limit (${rule.nogo_swell_meters} m).`
      );
    } else if (reading.swellMeters >= rule.caution_swell_meters) {
      isCaution = true;
      warnings.push(
        `Noticeable swell at ${reading.swellMeters.toFixed(2)} m (CAUTION threshold ${rule.caution_swell_meters} m).`
      );
    }
  }

  const label =
    category === "beach_hut"
      ? "beach huts"
      : category === "boat"
        ? "boats"
        : category === "coastal_gear"
          ? "coastal gear"
          : "jet skis";

  if (isNoGo) {
    return {
      status: "NO-GO",
      explanation: `Current sea conditions exceed safe operating limits for ${label}.`,
      warnings,
      recommendedAction:
        "Do not depart. Bookings for this category are gated until conditions drop below NO-GO thresholds.",
    };
  }

  if (isCaution) {
    return {
      status: "CAUTION",
      explanation: `Conditions for ${label} are within upper operating limits and require extra precaution.`,
      warnings,
      recommendedAction:
        category === "beach_hut"
          ? "Secure shade canopies and monitor shoreline gusts."
          : "Wear PFDs at all times, stay within sheltered zones, and follow operator briefing.",
    };
  }

  return {
    status: "GO",
    explanation: `Verified wind, wave, and swell measurements fall comfortably within safe criteria for ${label}.`,
    warnings: [],
    recommendedAction: "Proceed with normal coastal safety checks and operator pre-departure briefing.",
  };
}

export async function fetchOpenMeteoReading(
  latitude: number,
  longitude: number
): Promise<{ reading: MarineReading | null; raw: Record<string, unknown> | null; error?: string }> {
  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return { reading: null, raw: null, error: "Destination coordinates are invalid." };
  }

  try {
    const marineUrl = `https://marine-api.open-meteo.com/v1/marine?latitude=${latitude}&longitude=${longitude}&current=wave_height,swell_wave_height,sea_surface_temperature&timezone=UTC`;
    const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=wind_speed_10m,wind_gusts_10m&wind_speed_unit=kn&timezone=UTC`;

    const [marineRes, weatherRes] = await Promise.all([
      fetch(marineUrl, { cache: "no-store", signal: AbortSignal.timeout(8000) }),
      fetch(weatherUrl, { cache: "no-store", signal: AbortSignal.timeout(8000) }),
    ]);

    if (!marineRes.ok || !weatherRes.ok) {
      return {
        reading: null,
        raw: null,
        error: `Open-Meteo returned status marine=${marineRes.status}, weather=${weatherRes.status}`,
      };
    }

    const marineJson = (await marineRes.json()) as {
      current?: {
        time?: string;
        wave_height?: number | null;
        swell_wave_height?: number | null;
        sea_surface_temperature?: number | null;
      };
    };
    const weatherJson = (await weatherRes.json()) as {
      current?: {
        time?: string;
        wind_speed_10m?: number | null;
        wind_gusts_10m?: number | null;
      };
    };

    const observedTimes = [
      toUtcTimestamp(marineJson.current?.time),
      toUtcTimestamp(weatherJson.current?.time),
    ].filter((value): value is string => value !== null);
    const observedIso =
      observedTimes.length > 0
        ? observedTimes.reduce((oldest, current) =>
            Date.parse(current) < Date.parse(oldest) ? current : oldest
          )
        : null;

    return {
      reading: {
        windKnots: toNonNegativeNumber(weatherJson.current?.wind_speed_10m),
        waveMeters: toNonNegativeNumber(marineJson.current?.wave_height),
        swellMeters: toNonNegativeNumber(marineJson.current?.swell_wave_height),
        waterTempC: toFiniteNumber(marineJson.current?.sea_surface_temperature),
        observedAt: observedIso,
      },
      raw: { marine: marineJson, weather: weatherJson },
    };
  } catch (err) {
    return {
      reading: null,
      raw: null,
      error: err instanceof Error ? err.message : "Failed to reach Open-Meteo API",
    };
  }
}

export async function syncAllDestinationsSafety(triggeredByUserId?: string) {
  const admin = createSupabaseAdminClient();
  if (!admin) {
    return { ok: false, error: "Supabase service role is not configured.", syncedCount: 0 };
  }

  const [destinationResult, ruleResult, sourceResult] = await Promise.all([
    admin.from("destinations").select("*").eq("is_active", true),
    admin.from("safety_rules").select("*").eq("is_active", true),
    admin
      .from("safety_sources")
      .select("*")
      .eq("provider_type", "open_meteo_marine")
      .maybeSingle<SafetySource>(),
  ]);

  if (destinationResult.error || ruleResult.error || sourceResult.error) {
    const error =
      destinationResult.error?.message ??
      ruleResult.error?.message ??
      sourceResult.error?.message ??
      "Could not read telemetry configuration.";
    return { ok: false, error, syncedCount: 0, failedCount: 0 };
  }

  const destinations = destinationResult.data;
  const rules = ruleResult.data;
  const source = sourceResult.data;

  if (!destinations || destinations.length === 0) {
    return {
      ok: false,
      error: "No active coastal destinations found.",
      syncedCount: 0,
      failedCount: 0,
    };
  }

  if (!source) {
    return {
      ok: false,
      error: "No Open-Meteo Marine source is configured.",
      syncedCount: 0,
      failedCount: 0,
    };
  }

  if (!source.is_enabled) {
    return {
      ok: false,
      error: "Open-Meteo Marine source is disabled by admin.",
      syncedCount: 0,
      failedCount: 0,
    };
  }

  const ruleMap = new Map<string, SafetyRule>();
  for (const r of (rules ?? []) as SafetyRule[]) {
    ruleMap.set(r.category, r);
  }

  const categories: ListingCategory[] = ["beach_hut", "boat", "jet_ski", "coastal_gear"];
  let syncedCount = 0;
  let failedCount = 0;
  const errors: string[] = [];

  const destinationReadings: Array<{
    destination: Destination;
    reading: MarineReading | null;
    raw: Record<string, unknown> | null;
    error?: string;
  }> = [];
  const activeDestinations = destinations as Destination[];
  for (let index = 0; index < activeDestinations.length; index += 8) {
    const batch = activeDestinations.slice(index, index + 8);
    destinationReadings.push(
      ...(await Promise.all(
        batch.map(async (destination) => ({
          destination,
          ...(await fetchOpenMeteoReading(destination.latitude, destination.longitude)),
        }))
      ))
    );
  }
  const statusRows = destinationReadings.flatMap(({ destination, reading, raw, error }) => {
    if (error || !reading) {
      errors.push(`${destination.name}: ${error ?? "No reading returned by provider."}`);
    }
    return categories.map((category) => {
      const rule = ruleMap.get(category) ?? ruleMap.get("all");
      if (!rule && reading && !error) {
        errors.push(`${destination.name} (${category}): No active safety rule is configured.`);
      }
      const evaluation =
        error || !reading
          ? {
              status: "UNAVAILABLE" as const,
              explanation: `Live telemetry fetch failed: ${error ?? "No reading returned by provider."}`,
              warnings: ["Live marine data could not be verified"],
              recommendedAction: "Refresh telemetry or verify conditions directly with the local operator.",
            }
          : !rule
            ? {
                status: "UNAVAILABLE" as const,
                explanation: `No active safety rule is configured for ${category}.`,
                warnings: ["Safety thresholds are not configured"],
                recommendedAction: "Ask an administrator to configure safety thresholds before relying on this status.",
              }
            : evaluateSeaConditions(reading, rule, category);

      return {
        destination_id: destination.id,
        category,
        status: evaluation.status,
        explanation: evaluation.explanation,
        warnings: evaluation.warnings,
        recommended_action: evaluation.recommendedAction,
        source_id: source.id,
        source_name: source.name,
        is_live_verified: evaluation.status !== "UNAVAILABLE",
        wind_knots: reading?.windKnots ?? null,
        wave_meters: reading?.waveMeters ?? null,
        swell_meters: reading?.swellMeters ?? null,
        water_temp_c: reading?.waterTempC ?? null,
        raw_payload: raw,
        observed_at: reading?.observedAt ?? null,
        updated_by: triggeredByUserId ?? null,
      };
    });
  });

  const { error: insertError } = await admin.from("safety_statuses").insert(statusRows);
  if (insertError) {
    failedCount = statusRows.length;
    errors.push(`Could not persist telemetry statuses: ${insertError.message}`);
  } else {
    syncedCount = statusRows.length;
  }

  const syncError = errors[0] ?? (syncedCount === 0 ? "No telemetry statuses were saved." : null);
  const { error: sourceUpdateError } = await admin
    .from("safety_sources")
    .update({
      last_sync_at: new Date().toISOString(),
      last_sync_status: syncError ? "error" : "ok",
      last_error: syncError,
    })
    .eq("id", source.id);
  if (sourceUpdateError) {
    errors.push(`Could not update source sync status: ${sourceUpdateError.message}`);
  }

  return {
    ok: errors.length === 0 && syncedCount > 0,
    syncedCount,
    failedCount,
    error: errors[0] ?? undefined,
  };
}

export async function getSafetyOverviewData() {
  const supabase = createSupabaseAdminClient();
  if (!supabase) {
    return {
      configured: false,
      destinations: [] as Destination[],
      statuses: [] as SafetyStatus[],
      rules: [] as SafetyRule[],
      sources: [] as SafetySource[],
      history: [] as SafetyStatus[],
      operatorAssets: [] as SafetyOperatorAsset[],
    };
  }

  const [destRes, statusRes, rulesRes, sourcesRes, historyRes, assetsRes] = await Promise.all([
    supabase.from("destinations").select("*").eq("is_active", true).order("name"),
    supabase.from("current_safety_statuses").select("*"),
    supabase.from("safety_rules").select("*").order("category"),
    supabase.from("safety_sources").select("*").order("name"),
    supabase
      .from("safety_statuses")
      .select("*, destination:destinations(id, name, slug)")
      .order("created_at", { ascending: false })
      .limit(40),
    supabase
      .from("public_listings")
      .select("id, title, category, destination_id, meeting_point, vendor_id")
      .eq("approval_status", "approved")
      .eq("is_available", true)
      .order("title"),
  ]);

  const assetRows = assetsRes.data ?? [];
  const vendorIds = [...new Set(assetRows.map((asset) => asset.vendor_id))];
  const { data: publicVendors } = vendorIds.length
    ? await supabase.from("public_vendors").select("id,business_name,base_location").in("id", vendorIds)
    : { data: [] };
  const vendorMap = new Map(
    (publicVendors ?? []).map((vendor) => [
      vendor.id,
      { business_name: vendor.business_name, base_location: vendor.base_location },
    ])
  );
  const operatorAssets = assetRows.map((asset) => ({
    id: asset.id,
    title: asset.title,
    category: asset.category,
    destination_id: asset.destination_id,
    meeting_point: asset.meeting_point,
    vendor: vendorMap.get(asset.vendor_id) ?? null,
  })) as SafetyOperatorAsset[];

  return {
    configured: true,
    destinations: (destRes.data ?? []) as Destination[],
    statuses: (statusRes.data ?? []) as SafetyStatus[],
    rules: (rulesRes.data ?? []) as SafetyRule[],
    sources: (sourcesRes.data ?? []) as SafetySource[],
    history: (historyRes.data ?? []) as SafetyStatus[],
    operatorAssets,
  };
}
