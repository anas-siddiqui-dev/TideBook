import { z } from "zod";

export const safetyRuleSchema = z
  .object({
    id: z.string().uuid().optional(),
    name: z.string().trim().min(3).max(120),
    category: z.enum(["all", "beach_hut", "boat", "jet_ski", "coastal_gear"]),
    caution_wind_knots: z.coerce.number().min(0).max(100),
    nogo_wind_knots: z.coerce.number().min(0).max(120),
    caution_wave_meters: z.coerce.number().min(0).max(20),
    nogo_wave_meters: z.coerce.number().min(0).max(25),
    caution_swell_meters: z.coerce.number().min(0).max(20),
    nogo_swell_meters: z.coerce.number().min(0).max(25),
    max_data_age_minutes: z.coerce.number().int().min(5).max(1440),
    is_active: z.boolean().default(true),
  })
  .refine((r) => r.nogo_wind_knots >= r.caution_wind_knots, {
    message: "NO-GO wind threshold must be >= CAUTION threshold",
    path: ["nogo_wind_knots"],
  })
  .refine((r) => r.nogo_wave_meters >= r.caution_wave_meters, {
    message: "NO-GO wave threshold must be >= CAUTION threshold",
    path: ["nogo_wave_meters"],
  })
  .refine((r) => r.nogo_swell_meters >= r.caution_swell_meters, {
    message: "NO-GO swell threshold must be >= CAUTION threshold",
    path: ["nogo_swell_meters"],
  });

export const manualSafetyOverrideSchema = z.object({
  destination_id: z.string().uuid("Select a destination"),
  category: z.enum(["beach_hut", "boat", "jet_ski", "coastal_gear"]),
  status: z.enum(["GO", "CAUTION", "NO-GO", "UNAVAILABLE"]),
  explanation: z.string().trim().min(10, "Provide clear explanation").max(800),
  warnings: z.array(z.string().trim().min(1).max(160)).max(10).default([]),
  recommended_action: z.string().trim().min(5).max(400),
  wind_knots: z.coerce.number().min(0).max(150).nullable().optional(),
  wave_meters: z.coerce.number().min(0).max(30).nullable().optional(),
  swell_meters: z.coerce.number().min(0).max(30).nullable().optional(),
});

export type SafetyRuleInput = z.infer<typeof safetyRuleSchema>;
export type ManualSafetyOverrideInput = z.infer<typeof manualSafetyOverrideSchema>;
