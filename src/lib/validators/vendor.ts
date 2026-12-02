import { z } from "zod";

export const vendorRegistrationSchema = z.object({
  business_name: z.string().trim().min(3, "Business name is required").max(120),
  description: z.string().trim().min(15, "Describe your fleet or huts").max(2000),
  contact_email: z.string().trim().email("Enter a valid business email"),
  contact_phone: z.string().trim().min(6, "Enter a contact phone number").max(30),
  whatsapp_number: z.string().trim().min(6, "Enter a WhatsApp number").max(30).nullable().optional(),
  pickup_location: z.string().trim().min(3, "Pickup location is required").max(160).nullable().optional(),
  license_number: z.string().trim().max(80).nullable().optional(),
  base_location: z.string().trim().min(3, "Base marina or beach is required").max(160),
  destination_id: z.string().uuid("Select your primary coastal destination"),
  country_code: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/, "Use a two-letter country code").nullable().optional(),
  locality: z.string().trim().max(120).nullable().optional(),
  admin_area: z.string().trim().max(120).nullable().optional(),
  latitude: z.number().finite().min(-90).max(90).nullable().optional(),
  longitude: z.number().finite().min(-180).max(180).nullable().optional(),
  service_radius_m: z.number().int().min(1000).max(500000).default(25000),
  contact_email_public: z.boolean().default(false),
  contact_phone_public: z.boolean().default(false),
  whatsapp_public: z.boolean().default(false),
  pickup_location_public: z.boolean().default(false),
}).refine(
  (value) => (value.latitude == null) === (value.longitude == null),
  { message: "Enter both location coordinates or leave both blank", path: ["latitude"] }
);

export type VendorRegistrationInput = z.infer<typeof vendorRegistrationSchema>;
export type VendorRegistrationFormInput = z.input<typeof vendorRegistrationSchema>;
