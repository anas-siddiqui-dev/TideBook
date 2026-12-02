import { z } from "zod";

export const createBookingSchema = z.object({
  listing_id: z.string().uuid("Invalid listing"),
  request_type: z.enum(["booking", "enquiry"]).default("booking"),
  trip_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Select a valid trip date"),
  end_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid end date")
    .nullable()
    .optional(),
  guest_count: z.coerce.number().int().min(1, "At least 1 guest").max(100),
  safety_acknowledged: z.boolean(),
  customer_notes: z.string().trim().max(1000).nullable().optional(),
}).superRefine((value, context) => {
  const isValidDate = (date: string) => {
    const parsed = new Date(`${date}T00:00:00.000Z`);
    return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
  };

  if (!isValidDate(value.trip_date)) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["trip_date"],
      message: "Select a real calendar date",
    });
  }
  if (value.end_date && !isValidDate(value.end_date)) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["end_date"],
      message: "Select a real end date",
    });
  } else if (value.end_date && value.end_date < value.trip_date) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["end_date"],
      message: "End date must be on or after the trip date",
    });
  }
});

export const bookingActionSchema = z.object({
  action: z.enum(["approve", "decline", "cancel", "complete"]),
  notes: z.string().trim().max(1000).optional(),
});

export type CreateBookingInput = z.infer<typeof createBookingSchema>;
export type BookingActionInput = z.infer<typeof bookingActionSchema>;
