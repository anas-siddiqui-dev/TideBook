export type UserRole = "customer" | "vendor" | "admin";
export type ExperienceLevel = "beginner" | "intermediate" | "advanced";
export type ListingCategory = "beach_hut" | "boat" | "jet_ski" | "coastal_gear";
export type PriceUnit = "hour" | "half_day" | "day";
export type VendorStatus = "pending" | "approved" | "rejected" | "suspended";
export type ApprovalStatus = "pending" | "approved" | "rejected" | "archived";
export type SafetyGrade = "GO" | "CAUTION" | "NO-GO" | "UNAVAILABLE";
export type BookingStatus =
  | "pending_approval"
  | "approved"
  | "declined"
  | "cancelled"
  | "completed";
export type RequestType = "booking" | "enquiry";

export interface BookingStatusHistory {
  id: string;
  booking_id: string;
  previous_status: BookingStatus | null;
  status: BookingStatus;
  changed_by: string | null;
  note: string | null;
  created_at: string;
}

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  phone: string | null;
  avatar_url: string | null;
  role: UserRole;
  experience_level: ExperienceLevel;
  emergency_contact: string | null;
  preferred_units: "metric" | "imperial";
  email_notifications: boolean;
  is_suspended: boolean;
  created_at: string;
  updated_at: string;
}

export interface Destination {
  id: string;
  slug: string;
  name: string;
  region: string;
  country: string;
  country_code?: string | null;
  locality?: string | null;
  admin_area?: string | null;
  time_zone?: string | null;
  default_currency?: string | null;
  latitude: number;
  longitude: number;
  location?: unknown;
  description: string;
  hero_image_url: string | null;
  highlights: string[];
  best_season: string | null;
  is_featured: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Vendor {
  id: string;
  owner_id: string;
  business_name: string;
  slug: string;
  description: string;
  contact_email: string;
  contact_phone: string;
  whatsapp_number: string | null;
  pickup_location: string | null;
  license_number: string | null;
  base_location: string;
  destination_id: string | null;
  country_code?: string | null;
  locality?: string | null;
  admin_area?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  location_verified?: boolean;
  service_radius_m?: number;
  contact_email_public?: boolean;
  contact_phone_public?: boolean;
  whatsapp_public?: boolean;
  pickup_location_public?: boolean;
  status: VendorStatus;
  rejection_reason: string | null;
  approved_by: string | null;
  approved_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface PublicVendor {
  id: string;
  business_name: string;
  slug: string;
  description: string;
  base_location: string | null;
  destination_id: string | null;
  status: "approved";
  public_contact_email: string | null;
  public_contact_phone: string | null;
  public_whatsapp_number: string | null;
  public_pickup_location: string | null;
}

export interface ListingImage {
  id: string;
  listing_id: string;
  storage_path: string;
  public_url: string;
  alt_text: string;
  sort_order: number;
  is_cover: boolean;
  created_at: string;
}

export interface Listing {
  id: string;
  vendor_id: string;
  destination_id: string;
  country_code?: string | null;
  locality?: string | null;
  admin_area?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  time_zone?: string | null;
  location_verified?: boolean;
  distance_m?: number | null;
  slug: string;
  title: string;
  category: ListingCategory;
  summary: string;
  description: string;
  price_amount: number;
  price_unit: PriceUnit;
  currency: string;
  capacity: number;
  min_experience_level: ExperienceLevel;
  amenities: string[];
  safety_equipment: string[];
  cancellation_policy: string;
  meeting_point: string;
  approval_status: ApprovalStatus;
  rejection_reason: string | null;
  is_available: boolean;
  rating_avg: number;
  review_count: number;
  created_at: string;
  updated_at: string;
  destination?: Destination;
  vendor?: Vendor | PublicVendor;
  images?: ListingImage[];
  safety?: SafetyStatus | null;
}

export interface SafetySource {
  id: string;
  name: string;
  provider_type: "open_meteo_marine" | "manual_operator" | "custom_json";
  endpoint_url: string | null;
  is_enabled: boolean;
  refresh_interval_minutes: number;
  last_sync_at: string | null;
  last_sync_status: "never" | "ok" | "error" | "unconfigured";
  last_error: string | null;
  created_at: string;
  updated_at: string;
}

export interface SafetyRule {
  id: string;
  name: string;
  category: "all" | ListingCategory;
  caution_wind_knots: number;
  nogo_wind_knots: number;
  caution_wave_meters: number;
  nogo_wave_meters: number;
  caution_swell_meters: number;
  nogo_swell_meters: number;
  max_data_age_minutes: number;
  is_active: boolean;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface SafetyStatus {
  id: string;
  destination_id: string;
  category: ListingCategory;
  status: SafetyGrade;
  explanation: string;
  warnings: string[];
  recommended_action: string;
  source_id: string | null;
  source_name: string;
  is_live_verified: boolean;
  wind_knots: number | null;
  wave_meters: number | null;
  swell_meters: number | null;
  water_temp_c: number | null;
  observed_at: string | null;
  updated_by: string | null;
  created_at: string;
  destination?: Destination;
}

export interface Booking {
  id: string;
  reference_code: string;
  customer_id: string;
  listing_id: string;
  vendor_id: string;
  destination_id: string;
  request_type: RequestType;
  trip_date: string;
  end_date: string | null;
  guest_count: number;
  total_amount: number;
  currency: string;
  status: BookingStatus;
  safety_status_at_booking: SafetyGrade;
  safety_acknowledged: boolean;
  customer_notes: string | null;
  vendor_response_notes: string | null;
  payment_mode: "operator_approval_hold" | "sandbox_test" | "stripe";
  reviewed_by: string | null;
  reviewed_at: string | null;
  cancelled_at: string | null;
  cancellation_reason: string | null;
  created_at: string;
  updated_at: string;
  listing?: Listing;
  destination?: Destination;
  vendor?: Vendor | PublicVendor;
  customer?: Pick<Profile, "id" | "full_name" | "email" | "phone" | "experience_level">;
  status_history?: BookingStatusHistory[];
}

export interface NotificationItem {
  id: string;
  recipient_id: string;
  type: "booking_update" | "vendor_alert" | "admin_alert" | "safety_alert" | "system";
  title: string;
  body: string;
  action_url: string | null;
  is_read: boolean;
  email_status: "not_sent" | "sent" | "failed" | "unconfigured";
  created_at: string;
}

export interface AuditLog {
  id: string;
  actor_id: string | null;
  actor_email: string | null;
  actor_role: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  details: Record<string, unknown>;
  created_at: string;
}

export interface PlatformSetting {
  key: string;
  value: unknown;
  description: string;
  updated_by: string | null;
  updated_at: string;
}
