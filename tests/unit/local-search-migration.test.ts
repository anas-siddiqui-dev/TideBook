import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const migration = readFileSync(
  join(process.cwd(), "supabase", "migrations", "010_karachi_beach_hut_booking.sql"),
  "utf8"
);
const functionStart = migration.indexOf("CREATE OR REPLACE FUNCTION public.search_local_listings");
const functionEnd = migration.indexOf("$$;", functionStart);
const searchFunction = migration.slice(functionStart, functionEnd);

describe("local-search database migration contract (static; not a live database test)", () => {
  it("matches verified listing coordinates or a verified nearby vendor service area", () => {
    expect(searchFunction).toContain("l.location_verified");
    expect(searchFunction).toContain("extensions.ST_DWithin(l.location, search_origin.location");
    expect(searchFunction).toContain("vsa.is_verified = true");
    expect(searchFunction).toContain(
      "LEAST(vsa.radius_m, p_radius_m)"
    );
    expect(searchFunction).toContain("extensions.ST_DWithin(");
    expect(searchFunction).toContain("extensions.ST_Distance(vsa.center, search_origin.location)");
  });

  it("applies approval, currency, capacity, facilities, and availability constraints server-side", () => {
    expect(searchFunction).toContain("l.approval_status = 'approved'");
    expect(searchFunction).toContain("v.status = 'approved'");
    expect(searchFunction).toContain("l.currency = upper(p_currency)");
    expect(searchFunction).toContain("l.capacity >= p_min_capacity");
    expect(searchFunction).toContain("l.amenities @>");
    expect(searchFunction).toContain("public.listing_availability");
  });

  it("does not hardcode a country or city in the reusable local-search function", () => {
    expect(searchFunction).not.toMatch(/\b(?:Karachi|Maldives|Pakistan|PKR)\b/i);
    expect(searchFunction).toContain("p_latitude");
    expect(searchFunction).toContain("p_longitude");
  });
});
