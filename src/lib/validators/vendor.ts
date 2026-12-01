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
});

export type VendorRegistrationInput = z.infer<typeof vendorRegistrationSchema>;
