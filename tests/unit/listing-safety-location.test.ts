import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createSupabaseAdminClient: vi.fn(),
  from: vi.fn(),
  select: vi.fn(),
  eq: vi.fn(),
  maybeSingle: vi.fn(),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: mocks.createSupabaseAdminClient,
}));

import { getLiveListingSafetyStatus } from "@/lib/services/safety.service";

const activeRule = {
  caution_wind_knots: 15,
  nogo_wind_knots: 25,
  caution_wave_meters: 1.5,
  nogo_wave_meters: 2.5,
  caution_swell_meters: 1.5,
  nogo_swell_meters: 2.5,
  max_data_age_minutes: 60,
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("listing-specific safety weather lookup", () => {
  it("uses verified listing coordinates for Open-Meteo and returns the live evaluation", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const current = {
        time: new Date().toISOString(),
        wind_speed_10m: 8,
        wind_gusts_10m: 10,
        wave_height: 0.4,
        swell_wave_height: 0.3,
        sea_surface_temperature: 19,
      };
      return new Response(
        JSON.stringify({
          current:
            String(input).includes("marine-api")
              ? {
                  time: current.time,
                  wave_height: current.wave_height,
                  swell_wave_height: current.swell_wave_height,
                  sea_surface_temperature: current.sea_surface_temperature,
                }
              : {
                  time: current.time,
                  wind_speed_10m: current.wind_speed_10m,
                  wind_gusts_10m: current.wind_gusts_10m,
                },
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    });
    vi.stubGlobal("fetch", fetchMock);
    mocks.maybeSingle.mockResolvedValue({ data: activeRule, error: null });
    const ruleQuery = {
      select: mocks.select.mockReturnThis(),
      eq: mocks.eq.mockReturnThis(),
      maybeSingle: mocks.maybeSingle,
    };
    mocks.from.mockReturnValue(ruleQuery);
    mocks.createSupabaseAdminClient.mockReturnValue({ from: mocks.from });

    const status = await getLiveListingSafetyStatus({
      id: "listing-test",
      destination_id: "destination-test",
      category: "beach_hut",
      latitude: -8.4095,
      longitude: 115.1889,
      location_verified: true,
    });

    expect(status.status).toBe("GO");
    expect(status.is_live_verified).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls.map(([url]) => String(url)).every((url) =>
      url.includes("latitude=-8.4095") && url.includes("longitude=115.1889")
    )).toBe(true);
  });

  it("does not fetch or claim live safety when listing coordinates are unverified", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    mocks.createSupabaseAdminClient.mockReset();

    const status = await getLiveListingSafetyStatus({
      id: "unverified-listing",
      destination_id: "destination-test",
      category: "beach_hut",
      latitude: 24.8607,
      longitude: 66.975,
      location_verified: false,
    });

    expect(status.status).toBe("UNAVAILABLE");
    expect(status.is_live_verified).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
