import { z } from "zod";

export const listingSchema = z.object({
  title: z.string().trim().min(4, "Title must be at least 4 characters").max(120),
  category: z.enum(["beach_hut", "boat", "jet_ski", "coastal_gear"]),
  destination_id: z.string().uuid("Select a valid coastal destination"),
  summary: z.string().trim().min(10, "Provide a concise summary").max(220),
  description: z.string().trim().min(20, "Provide a full description").max(4000),
  price_amount: z.coerce.number().min(1, "Price must be positive").max(50000),
  price_unit: z.enum(["hour", "half_day", "day"]),
  currency: z.string().trim().length(3).transform((value) => value.toUpperCase()).default("USD"),
  capacity: z.coerce.number().int().min(1).max(100),
  min_experience_level: z.enum(["beginner", "intermediate", "advanced"]),
  amenities: z.array(z.string().trim().min(1).max(60)).max(20).default([]),
  safety_equipment: z.array(z.string().trim().min(1).max(60)).max(20).default([]),
  cancellation_policy: z.string().trim().min(5).max(500),
  meeting_point: z.string().trim().min(4).max(200),
  is_available: z.boolean().default(true),
  country_code: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/, "Use a two-letter country code").nullable().optional(),
  locality: z.string().trim().max(120).nullable().optional(),
  admin_area: z.string().trim().max(120).nullable().optional(),
  latitude: z.number().finite().min(-90).max(90).nullable().optional(),
  longitude: z.number().finite().min(-180).max(180).nullable().optional(),
  time_zone: z.string().trim().max(64).nullable().optional().refine(
    (value) => {
      if (!value) return true;
      try {
        new Intl.DateTimeFormat("en", { timeZone: value });
        return true;
      } catch {
        return false;
      }
    },
    "Enter a valid IANA time zone"
  ),
}).refine(
  (value) => (value.latitude == null) === (value.longitude == null),
  { message: "Enter both location coordinates or leave both blank", path: ["latitude"] }
);

export function isValidCalendarDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export const availabilityBlockSchema = z.object({
  blocked_date: z
    .string()
    .refine(isValidCalendarDate, "Choose a real calendar date in YYYY-MM-DD format"),
  reason: z.string().trim().min(2).max(140).default("Operator unavailable"),
  availability_status: z.enum(["available", "blocked"]).default("blocked"),
});

export const ALLOWED_IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

export type ListingInput = z.infer<typeof listingSchema>;
