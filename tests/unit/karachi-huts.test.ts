import { describe, expect, it } from "vitest";
import {
  validateLocalHutDateRange,
} from "@/lib/services/karachi-huts.service";
import {
  availabilityBlockSchema,
  listingSchema,
} from "@/lib/validators/listing";

describe("Local beach-hut date filters", () => {
  it("requires both dates and rejects invalid or past calendar dates", () => {
    expect(validateLocalHutDateRange("2099-06-01")).toMatch(/both/i);
    expect(validateLocalHutDateRange("2099-02-30", "2099-03-01")).toMatch(/valid/i);
    expect(validateLocalHutDateRange("2000-01-01", "2000-01-02")).toMatch(/future/i);
  });

  it("accepts a future date range up to 31 calendar days and rejects longer ranges", () => {
    expect(validateLocalHutDateRange("2099-06-01", "2099-07-01")).toBeNull();
    expect(validateLocalHutDateRange("2099-06-01", "2099-07-02")).toMatch(/31 calendar days/i);
  });
});

describe("Global vendor listing and availability validation", () => {
  it("accepts the buildathon sample's PKR daily beach-hut listing", () => {
    const result = listingSchema.safeParse({
      title: "Hawke's Bay Sunset Cabana",
      category: "beach_hut",
      destination_id: "33333333-3333-4333-8333-333333333305",
      summary: "A spacious beach hut for Karachi group getaways.",
      description: "Enjoy a private Hawke's Bay stay with space for a large group.",
      price_amount: 30000,
      price_unit: "day",
      currency: "PKR",
      capacity: 20,
      min_experience_level: "beginner",
      amenities: ["Generator/Solar", "Fresh Water", "BBQ Area", "Rooftop Terrace", "AC"],
      safety_equipment: [],
      cancellation_policy: "Contact the operator for changes.",
      meeting_point: "Hawke's Bay, Karachi, Pakistan",
      is_available: true,
    });

    expect(result.success).toBe(true);
  });

  it("accepts explicit open dates and rejects impossible dates", () => {
    expect(
      availabilityBlockSchema.safeParse({
        blocked_date: "2099-06-01",
        reason: "Open for bookings",
        availability_status: "available",
      }).success
    ).toBe(true);
    expect(
      availabilityBlockSchema.safeParse({
        blocked_date: "2099-02-30",
        reason: "Open for bookings",
        availability_status: "available",
      }).success
    ).toBe(false);
  });
});
