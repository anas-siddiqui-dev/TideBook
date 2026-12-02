import { describe, expect, it } from "vitest";
import { destinationCreateSchema } from "@/lib/validators/admin";
import { getCalendarDateInTimeZone } from "@/lib/utils";

const destination = {
  name: "Lisbon Coast",
  region: "Lisbon",
  country: "Portugal",
  latitude: 38.7223,
  longitude: -9.1393,
  description: "Coastal destination with marinas, beaches, and protected bays.",
};

describe("destinationCreateSchema global metadata", () => {
  it("accepts optional country, locality, timezone, and currency metadata", () => {
    const result = destinationCreateSchema.parse({
      ...destination,
      country_code: "pt",
      locality: "Lisbon",
      admin_area: "Lisbon",
      time_zone: "Europe/Lisbon",
      default_currency: "eur",
    });

    expect(result.country_code).toBe("PT");
    expect(result.default_currency).toBe("EUR");
    expect(result.time_zone).toBe("Europe/Lisbon");
  });

  it("remains compatible with destinations that omit the new metadata", () => {
    expect(destinationCreateSchema.parse(destination)).toMatchObject(destination);
  });

  it("rejects malformed ISO codes and unknown time zones", () => {
    expect(() =>
      destinationCreateSchema.parse({
        ...destination,
        country_code: "PRT",
      })
    ).toThrow();
    expect(() =>
      destinationCreateSchema.parse({
        ...destination,
        default_currency: "EURO",
      })
    ).toThrow();
    expect(() =>
      destinationCreateSchema.parse({
        ...destination,
        time_zone: "Ocean/Nowhere",
      })
    ).toThrow();
  });

  it("uses the destination calendar date rather than the browser or UTC date", () => {
    const instant = new Date("2026-01-01T01:00:00.000Z");
    expect(getCalendarDateInTimeZone("America/Los_Angeles", instant)).toBe("2025-12-31");
    expect(getCalendarDateInTimeZone("Europe/Lisbon", instant)).toBe("2026-01-01");
  });
});
