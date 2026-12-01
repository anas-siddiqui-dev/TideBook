import { z } from "zod";

export const vendorModerationSchema = z.object({
  status: z.enum(["approved", "rejected", "suspended", "pending"]),
  rejection_reason: z.string().trim().max(400).optional(),
});

export const listingModerationSchema = z.object({
  approval_status: z.enum(["approved", "rejected", "pending", "archived"]),
  rejection_reason: z.string().trim().max(400).optional(),
});

export const userRoleUpdateSchema = z.object({
  role: z.enum(["customer", "vendor", "admin"]).optional(),
  is_suspended: z.boolean().optional(),
});

export const platformSettingUpdateSchema = z.object({
  key: z.string().trim().min(1).max(80),
  value: z.union([z.boolean(), z.string(), z.number()]),
});

export const destinationCreateSchema = z.object({
  name: z.string().trim().min(3).max(120),
  region: z.string().trim().min(2).max(120),
  country: z.string().trim().min(2).max(120),
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
  description: z.string().trim().min(15).max(2000),
  best_season: z.string().trim().max(120).optional(),
  is_featured: z.boolean().default(false),
});
