import { describe, expect, it } from "vitest";
import { destinationCreateSchema } from "@/lib/validators/admin";
import { createBookingSchema } from "@/lib/validators/booking";
import { listingSchema } from "@/lib/validators/listing";
import { manualSafetyOverrideSchema, safetyRuleSchema } from "@/lib/validators/safety";
import { vendorRegistrationSchema } from "@/lib/validators/vendor";

describe("Zod 4 schema compatibility", () => {
  it("preserves listing coercion, transforms, and output defaults", () => {
    const result = listingSchema.parse({
      title: "Coastal sailing trip",
      category: "boat",
      destination_id: "00000000-0000-4000-8000-000000000001",
      summary: "Sail along the coast with an experienced skipper.",
      description: "Enjoy a guided coastal sailing experience with safety equipment included.",
      price_amount: "125",
      price_unit: "day",
      currency: " eur ",
      capacity: "6",
      min_experience_level: "beginner",
      cancellation_policy: "Full refund up to 24 hours before departure.",
      meeting_point: "North marina gate",
    });

    expect(result).toMatchObject({
      price_amount: 125,
      currency: "EUR",
      capacity: 6,
      amenities: [],
      safety_equipment: [],
      is_available: true,
    });
  });

  it("preserves booking coercion, defaults, and custom validation issues", () => {
    const result = createBookingSchema.safeParse({
      listing_id: "00000000-0000-4000-8000-000000000001",
      trip_date: "2026-07-15",
      guest_count: "3",
      safety_acknowledged: true,
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toMatchObject({ guest_count: 3, request_type: "booking" });
    }

    const invalidDate = createBookingSchema.safeParse({
      listing_id: "00000000-0000-4000-8000-000000000001",
      trip_date: "2026-02-30",
      guest_count: "3",
      safety_acknowledged: true,
    });

    expect(invalidDate.success).toBe(false);
    if (!invalidDate.success) {
      expect(invalidDate.error.issues).toContainEqual(
        expect.objectContaining({ code: "custom", path: ["trip_date"] })
      );
    }
  });

  it("keeps admin and safety form string-to-number coercion", () => {
    const destination = destinationCreateSchema.parse({
      name: "Lisbon coast",
      region: "Lisbon",
      country: "Portugal",
      latitude: "38.7223",
      longitude: "-9.1393",
      description: "Coastal destination with marinas, beaches, and protected bays.",
    });
    expect(destination).toMatchObject({
      latitude: 38.7223,
      longitude: -9.1393,
      is_featured: false,
    });

    const rule = safetyRuleSchema.parse({
      name: "Coastal thresholds",
      category: "boat",
      caution_wind_knots: "15",
      nogo_wind_knots: "25",
      caution_wave_meters: "1.5",
      nogo_wave_meters: "2.5",
      caution_swell_meters: "1.5",
      nogo_swell_meters: "2.5",
      max_data_age_minutes: "60",
    });
    expect(rule).toMatchObject({
      caution_wind_knots: 15,
      max_data_age_minutes: 60,
      is_active: true,
    });
  });

  it("preserves vendor consent defaults and optional safety readings", () => {
    const vendor = vendorRegistrationSchema.parse({
      business_name: "Coastal Charter",
      description: "A local coastal charter operator with experienced skippers.",
      contact_email: "host@example.test",
      contact_phone: "+123456789",
      base_location: "North marina",
      destination_id: "00000000-0000-4000-8000-000000000001",
    });
    expect(vendor).toMatchObject({
      service_radius_m: 25000,
      contact_email_public: false,
      contact_phone_public: false,
      whatsapp_public: false,
      pickup_location_public: false,
    });

    const override = manualSafetyOverrideSchema.parse({
      destination_id: "00000000-0000-4000-8000-000000000001",
      category: "boat",
      status: "GO",
      explanation: "Conditions were reviewed by the local operator.",
      recommended_action: "Continue with the regular operator briefing.",
    });
    expect(override).toMatchObject({ warnings: [] });
    expect(override.wind_knots).toBeUndefined();
  });
});
