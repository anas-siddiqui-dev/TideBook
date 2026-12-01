import { afterEach, describe, it, expect, vi } from "vitest";
import {
  evaluateSeaConditions,
  fetchOpenMeteoReading,
} from "@/lib/services/safety.service";

// -------------------------------------------------------------------------
// Safety grade computation helpers (pure functions extracted for unit tests)
// -------------------------------------------------------------------------

type SafetyGrade = "GO" | "CAUTION" | "NO-GO";

interface SafetyThresholds {
  caution_wind_knots: number;
  nogo_wind_knots: number;
  caution_wave_meters: number;
  nogo_wave_meters: number;
  caution_swell_meters: number;
  nogo_swell_meters: number;
}

function computeSafetyGrade(
  wind: number,
  wave: number,
  swell: number,
  thresholds: SafetyThresholds
): SafetyGrade {
  if (
    wind >= thresholds.nogo_wind_knots ||
    wave >= thresholds.nogo_wave_meters ||
    swell >= thresholds.nogo_swell_meters
  ) {
    return "NO-GO";
  }
  if (
    wind >= thresholds.caution_wind_knots ||
    wave >= thresholds.caution_wave_meters ||
    swell >= thresholds.caution_swell_meters
  ) {
    return "CAUTION";
  }
  return "GO";
}

const BOAT_THRESHOLDS: SafetyThresholds = {
  caution_wind_knots: 20,
  nogo_wind_knots: 35,
  caution_wave_meters: 1.0,
  nogo_wave_meters: 2.5,
  caution_swell_meters: 1.5,
  nogo_swell_meters: 3.0,
};

describe("computeSafetyGrade", () => {
  it("returns GO under calm conditions", () => {
    expect(computeSafetyGrade(5, 0.3, 0.5, BOAT_THRESHOLDS)).toBe("GO");
  });

  it("returns CAUTION when wind crosses the caution threshold", () => {
    expect(computeSafetyGrade(25, 0.3, 0.5, BOAT_THRESHOLDS)).toBe("CAUTION");
  });

  it("returns CAUTION when wave height crosses the caution threshold", () => {
    expect(computeSafetyGrade(10, 1.5, 0.5, BOAT_THRESHOLDS)).toBe("CAUTION");
  });

  it("returns NO-GO when wind exceeds the nogo threshold", () => {
    expect(computeSafetyGrade(40, 0.3, 0.5, BOAT_THRESHOLDS)).toBe("NO-GO");
  });

  it("returns NO-GO when wave exceeds the nogo threshold", () => {
    expect(computeSafetyGrade(10, 3.0, 0.5, BOAT_THRESHOLDS)).toBe("NO-GO");
  });

  it("returns NO-GO when swell exceeds the nogo threshold", () => {
    expect(computeSafetyGrade(10, 0.5, 3.5, BOAT_THRESHOLDS)).toBe("NO-GO");
  });

  it("NO-GO overrides CAUTION when both thresholds are breached", () => {
    expect(computeSafetyGrade(40, 3.0, 4.0, BOAT_THRESHOLDS)).toBe("NO-GO");
  });

  it("exactly at caution boundary is CAUTION", () => {
    expect(computeSafetyGrade(20, 0.3, 0.5, BOAT_THRESHOLDS)).toBe("CAUTION");
  });

  it("exactly at nogo boundary is NO-GO", () => {
    expect(computeSafetyGrade(35, 0.3, 0.5, BOAT_THRESHOLDS)).toBe("NO-GO");
  });
});

describe("live sea telemetry validation", () => {
  const rule = {
    caution_wind_knots: 15,
    nogo_wind_knots: 22,
    caution_wave_meters: 1,
    nogo_wave_meters: 1.8,
    caution_swell_meters: 1.2,
    nogo_swell_meters: 2,
    max_data_age_minutes: 60,
  };
  const now = Date.parse("2026-01-01T12:00:00.000Z");

  afterEach(() => vi.unstubAllGlobals());

  it("keeps a reading unavailable when the provider omits its timestamp", () => {
    const evaluation = evaluateSeaConditions(
      { windKnots: 5, waveMeters: 0.3, swellMeters: 0.2, waterTempC: 20, observedAt: null },
      rule,
      "boat",
      now
    );

    expect(evaluation.status).toBe("UNAVAILABLE");
    expect(evaluation.explanation).toContain("No observation timestamp");
  });

  it("keeps stale and unexpectedly future-dated readings unavailable", () => {
    const stale = evaluateSeaConditions(
      {
        windKnots: 5,
        waveMeters: 0.3,
        swellMeters: 0.2,
        waterTempC: 20,
        observedAt: "2026-01-01T10:00:00.000Z",
      },
      rule,
      "boat",
      now
    );
    const future = evaluateSeaConditions(
      {
        windKnots: 5,
        waveMeters: 0.3,
        swellMeters: 0.2,
        waterTempC: 20,
        observedAt: "2026-01-01T12:10:00.000Z",
      },
      rule,
      "boat",
      now
    );

    expect(stale.status).toBe("UNAVAILABLE");
    expect(future.status).toBe("UNAVAILABLE");
  });

  it("does not mark boat conditions safe without wind, wave, and swell values", () => {
    const evaluation = evaluateSeaConditions(
      { windKnots: 5, waveMeters: 0.3, swellMeters: null, waterTempC: 20, observedAt: "2026-01-01T11:59:00Z" },
      rule,
      "boat",
      now
    );

    expect(evaluation.status).toBe("UNAVAILABLE");
    expect(evaluation.explanation).toContain("wind, wave, and swell");
  });

  it("does not invent an observation time when both APIs omit timestamps", async () => {
    const response = (current: object) => ({
      ok: true,
      status: 200,
      json: async () => ({ current }),
    });
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(response({ wave_height: 0.4, swell_wave_height: 0.2 }))
        .mockResolvedValueOnce(response({ wind_speed_10m: 5 }))
    );

    const result = await fetchOpenMeteoReading(1, 2);

    expect(result.error).toBeUndefined();
    expect(result.reading?.observedAt).toBeNull();
  });
});
