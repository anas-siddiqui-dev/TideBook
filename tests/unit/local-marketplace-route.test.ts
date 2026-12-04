import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { searchListings } = vi.hoisted(() => ({ searchListings: vi.fn() }));

vi.mock("@/lib/services/matching.service", () => ({ searchListings }));

import { GET } from "@/app/api/search/route";
import { createSignedLocationToken } from "@/lib/services/customer-location.service";

const emptyResult = {
  configured: true,
  error: null,
  items: [],
  total: 0,
  page: 1,
  totalPages: 1,
  destinations: [],
  locationRequired: false,
};

beforeEach(() => {
  vi.stubEnv("CUSTOMER_LOCATION_SECRET", "route-test-signing-secret");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
  vi.stubEnv("CUSTOMER_GEOLOCATION_PROVIDER", "");
  vi.stubEnv("VERCEL", "");
  vi.stubEnv("CF_PAGES", "");
  searchListings.mockReset().mockResolvedValue(emptyResult);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

function requestWithArea(
  latitude: number,
  longitude: number,
  query = ""
) {
  const token = createSignedLocationToken(latitude, longitude);
  if (!token) throw new Error("Test location token could not be created.");
  return new Request(`https://tidebook.test/api/search${query}`, {
    headers: { cookie: `tidebook_local_area=${encodeURIComponent(token)}` },
  });
}

describe("GET /api/search local-area enforcement", () => {
  it("rejects direct requests attempting to supply a distant area in query parameters", async () => {
    const response = await GET(
      new Request(
        "https://tidebook.test/api/search?latitude=24.8607&longitude=66.975&country=PK"
      )
    );

    expect(response.status).toBe(428);
    expect(searchListings).not.toHaveBeenCalled();
  });

  it.each([
    ["Karachi", 24.8607, 66.975, "destination=Maldives&country_code=MV"],
    ["Maldives", 4.1755, 73.5093, "destination=Karachi&country_code=PK"],
    ["an unrelated region", -23.5505, -46.6333, "destination=Lisbon&country_code=PT"],
  ])("uses the signed local area, not requested destination, for %s", async (
    _name,
    latitude,
    longitude,
    callerSuppliedDestination
  ) => {
    const response = await GET(
      requestWithArea(
        Number(latitude),
        Number(longitude),
        `?${callerSuppliedDestination}&minPrice=10&maxPrice=20&currency=eur`
      )
    );

    expect(response.status).toBe(200);
    expect(searchListings).toHaveBeenCalledWith(
      expect.objectContaining({
        localArea: {
          latitude: Number(Number(latitude).toFixed(3)),
          longitude: Number(Number(longitude).toFixed(3)),
          source: "browser",
        },
        currency: "EUR",
        minPrice: 10,
        maxPrice: 20,
      })
    );
    expect(searchListings.mock.calls[0]?.[0]).not.toHaveProperty("destination");
    expect(searchListings.mock.calls[0]?.[0]).not.toHaveProperty("country_code");
  });
});
