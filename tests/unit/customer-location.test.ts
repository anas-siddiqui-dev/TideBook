import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createSignedLocationToken,
  distanceBetweenCoordinates,
  getCustomerSearchArea,
  isBrowserLocationWithinNetworkArea,
} from "@/lib/services/customer-location.service";

const signingSecret = "unit-test-location-signing-secret";

beforeEach(() => {
  vi.stubEnv("CUSTOMER_LOCATION_SECRET", signingSecret);
  vi.stubEnv("CUSTOMER_GEOLOCATION_PROVIDER", "vercel");
  vi.stubEnv("VERCEL", "");
  vi.stubEnv("CF_PAGES", "");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

function networkHeaders(latitude: number, longitude: number) {
  return new Headers({
    "x-vercel-ip-latitude": String(latitude),
    "x-vercel-ip-longitude": String(longitude),
  });
}

function browserHeaders(latitude: number, longitude: number) {
  const token = createSignedLocationToken(latitude, longitude);
  if (!token) throw new Error("Test location token could not be created.");
  return new Headers({ cookie: `tidebook_local_area=${encodeURIComponent(token)}` });
}

describe("customer local-area resolution", () => {
  it("uses browser consented coordinates across unrelated world regions", () => {
    const worldCoordinates: Array<[number, number]> = [
      [24.8607, 66.975],
      [-4.3, 55.7],
      [14.5995, 120.9842],
      [-23.5505, -46.6333],
    ];
    for (const [latitude, longitude] of worldCoordinates) {
      expect(getCustomerSearchArea(browserHeaders(latitude, longitude))).toMatchObject({
        latitude: Number(latitude.toFixed(3)),
        longitude: Number(longitude.toFixed(3)),
        source: "browser",
      });
    }
  });

  it("uses trusted approximate network location when browser location is absent or invalid", () => {
    expect(getCustomerSearchArea(networkHeaders(64.1466, -21.9426))).toMatchObject({
      latitude: 64.147,
      longitude: -21.943,
      source: "network",
    });
    expect(
      getCustomerSearchArea(
        new Headers({ cookie: "tidebook_local_area=forged-location-token" })
      )
    ).toBeNull();
  });

  it("prefers the trusted approximate area when browser coordinates are implausibly distant", () => {
    expect(
      getCustomerSearchArea(
        new Headers({
          ...Object.fromEntries(browserHeaders(35.6762, 139.6503)),
          ...Object.fromEntries(networkHeaders(14.5995, 120.9842)),
        })
      )
    ).toMatchObject({ latitude: 14.6, longitude: 120.984, source: "network" });
  });

  it("accepts nearby GPS and network readings without depending on country names", () => {
    const network = { latitude: 38.7223, longitude: -9.1393, source: "network" as const };
    const nearbyBrowser = { latitude: 38.75, longitude: -9.1, source: "browser" as const };
    expect(isBrowserLocationWithinNetworkArea(nearbyBrowser, network)).toBe(true);
    expect(distanceBetweenCoordinates(nearbyBrowser, network)).toBeLessThan(250_000);
    expect(
      isBrowserLocationWithinNetworkArea(
        { latitude: 40.4168, longitude: -3.7038, source: "browser" },
        network
      )
    ).toBe(false);
  });
});
