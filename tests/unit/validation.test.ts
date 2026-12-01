import { describe, it, expect } from "vitest";
import { z } from "zod";

// -------------------------------------------------------------------------
// Zod validation schemas — representative subset matching the app's schemas
// -------------------------------------------------------------------------

const BookingRequestSchema = z.object({
  listing_id: z.string().uuid(),
  trip_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  guests: z.number().int().min(1).max(20),
  special_requests: z.string().max(1000).optional(),
  safety_acknowledged: z.boolean(),
});

const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
});

const ListingSchema = z.object({
  title: z.string().min(5).max(100),
  category: z.enum(["boat", "beach_hut", "jet_ski"]),
  price_per_unit: z.number().positive(),
  pricing_unit: z.enum(["per_hour", "per_day", "per_half_day"]),
  max_guests: z.number().int().min(1).max(50),
  description: z.string().min(20).max(2000),
});

describe("BookingRequestSchema", () => {
  const validBooking = {
    listing_id: "00000000-0000-4000-8000-000000000001",
    trip_date: "2026-07-15",
    guests: 2,
    safety_acknowledged: true,
  };

  it("accepts a valid booking request", () => {
    expect(() => BookingRequestSchema.parse(validBooking)).not.toThrow();
  });

  it("rejects an invalid listing_id UUID", () => {
    expect(() =>
      BookingRequestSchema.parse({ ...validBooking, listing_id: "not-a-uuid" })
    ).toThrow();
  });

  it("rejects an invalid trip_date format", () => {
    expect(() =>
      BookingRequestSchema.parse({ ...validBooking, trip_date: "15/07/2026" })
    ).toThrow();
  });

  it("rejects zero guests", () => {
    expect(() =>
      BookingRequestSchema.parse({ ...validBooking, guests: 0 })
    ).toThrow();
  });

  it("rejects more than 20 guests", () => {
    expect(() =>
      BookingRequestSchema.parse({ ...validBooking, guests: 21 })
    ).toThrow();
  });
});

describe("LoginSchema", () => {
  it("accepts valid credentials", () => {
    expect(() =>
      LoginSchema.parse({ email: "user@example.com", password: "securepassword" })
    ).not.toThrow();
  });

  it("rejects an invalid email", () => {
    expect(() =>
      LoginSchema.parse({ email: "not-an-email", password: "securepassword" })
    ).toThrow();
  });

  it("rejects a short password", () => {
    expect(() =>
      LoginSchema.parse({ email: "user@example.com", password: "short" })
    ).toThrow();
  });
});

describe("ListingSchema", () => {
  const validListing = {
    title: "Luxury Sailing Boat — Coastal Bay",
    category: "boat" as const,
    price_per_unit: 150,
    pricing_unit: "per_day" as const,
    max_guests: 6,
    description: "A beautiful luxury sailing boat available for coastal day trips with professional crew included.",
  };

  it("accepts a valid listing", () => {
    expect(() => ListingSchema.parse(validListing)).not.toThrow();
  });

  it("rejects an invalid category", () => {
    expect(() =>
      ListingSchema.parse({ ...validListing, category: "kayak" })
    ).toThrow();
  });

  it("rejects a negative price", () => {
    expect(() =>
      ListingSchema.parse({ ...validListing, price_per_unit: -10 })
    ).toThrow();
  });

  it("rejects a title that's too short", () => {
    expect(() =>
      ListingSchema.parse({ ...validListing, title: "Boat" })
    ).toThrow();
  });

  it("rejects a description that's too short", () => {
    expect(() =>
      ListingSchema.parse({ ...validListing, description: "Short desc" })
    ).toThrow();
  });
});
