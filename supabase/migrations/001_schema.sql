-- ============================================================================
-- TideBook Database Schema (Migration 001)
-- Coastal trip planning, sea-condition gating, smart matching, & guided booking
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Updated-at trigger helper
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- ----------------------------------------------------------------------------
-- 1. Profiles & Role Security
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL,
  full_name text NOT NULL DEFAULT '',
  phone text,
  avatar_url text,
  role text NOT NULL DEFAULT 'customer' CHECK (role IN ('customer', 'vendor', 'admin')),
  experience_level text NOT NULL DEFAULT 'beginner' CHECK (experience_level IN ('beginner', 'intermediate', 'advanced')),
  emergency_contact text,
  preferred_units text NOT NULL DEFAULT 'metric' CHECK (preferred_units IN ('metric', 'imperial')),
  email_notifications boolean NOT NULL DEFAULT true,
  is_suspended boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role);
CREATE INDEX IF NOT EXISTS idx_profiles_email ON public.profiles(email);

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Helper functions for RLS (SECURITY DEFINER avoids recursive RLS reads)
CREATE OR REPLACE FUNCTION public.is_admin(check_user_id uuid DEFAULT auth.uid())
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = check_user_id AND role = 'admin' AND is_suspended = false
  );
$$;

CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid();
$$;

-- Auto-create profile on Supabase Auth signup (ALWAYS defaults to 'customer')
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, role)
  VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', ''),
    'customer'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Prevent non-admins from escalating role or unsuspending themselves
CREATE OR REPLACE FUNCTION public.prevent_role_self_escalation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF (NEW.role IS DISTINCT FROM OLD.role OR NEW.is_suspended IS DISTINCT FROM OLD.is_suspended) THEN
    IF auth.uid() IS NOT NULL AND NOT public.is_admin(auth.uid()) THEN
      RAISE EXCEPTION 'Only administrators can change user roles or suspension status.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_role_escalation ON public.profiles;
CREATE TRIGGER trg_prevent_role_escalation
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.prevent_role_self_escalation();

-- ----------------------------------------------------------------------------
-- 2. Destinations
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.destinations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text UNIQUE NOT NULL,
  name text NOT NULL,
  region text NOT NULL,
  country text NOT NULL,
  latitude numeric(9,6) NOT NULL,
  longitude numeric(9,6) NOT NULL,
  description text NOT NULL,
  hero_image_url text,
  highlights text[] NOT NULL DEFAULT '{}',
  best_season text,
  is_featured boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_destinations_featured ON public.destinations(is_featured, is_active);

DROP TRIGGER IF EXISTS trg_destinations_updated_at ON public.destinations;
CREATE TRIGGER trg_destinations_updated_at
  BEFORE UPDATE ON public.destinations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 3. Vendors (Operators)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.vendors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
  business_name text NOT NULL,
  slug text UNIQUE NOT NULL,
  description text NOT NULL DEFAULT '',
  contact_email text NOT NULL,
  contact_phone text NOT NULL,
  license_number text,
  base_location text NOT NULL,
  destination_id uuid REFERENCES public.destinations(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'suspended')),
  rejection_reason text,
  approved_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  approved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_vendors_status ON public.vendors(status);
CREATE INDEX IF NOT EXISTS idx_vendors_owner ON public.vendors(owner_id);

DROP TRIGGER IF EXISTS trg_vendors_updated_at ON public.vendors;
CREATE TRIGGER trg_vendors_updated_at
  BEFORE UPDATE ON public.vendors
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Prevent vendors from approving themselves
CREATE OR REPLACE FUNCTION public.prevent_vendor_self_approval()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF (NEW.status IS DISTINCT FROM OLD.status OR NEW.approved_by IS DISTINCT FROM OLD.approved_by) THEN
    IF auth.uid() IS NOT NULL AND NOT public.is_admin(auth.uid()) THEN
      RAISE EXCEPTION 'Only administrators can change vendor approval status.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_vendor_self_approval ON public.vendors;
CREATE TRIGGER trg_prevent_vendor_self_approval
  BEFORE UPDATE ON public.vendors
  FOR EACH ROW EXECUTE FUNCTION public.prevent_vendor_self_approval();

-- ----------------------------------------------------------------------------
-- 4. Listings (Beach Huts, Boats, Jet Skis) & Images & Availability
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.listings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_id uuid NOT NULL REFERENCES public.vendors(id) ON DELETE CASCADE,
  destination_id uuid NOT NULL REFERENCES public.destinations(id) ON DELETE RESTRICT,
  slug text UNIQUE NOT NULL,
  title text NOT NULL,
  category text NOT NULL CHECK (category IN ('beach_hut', 'boat', 'jet_ski')),
  summary text NOT NULL,
  description text NOT NULL,
  price_amount numeric(10,2) NOT NULL CHECK (price_amount >= 0),
  price_unit text NOT NULL DEFAULT 'day' CHECK (price_unit IN ('hour', 'half_day', 'day')),
  currency text NOT NULL DEFAULT 'USD',
  capacity integer NOT NULL CHECK (capacity > 0),
  min_experience_level text NOT NULL DEFAULT 'beginner' CHECK (min_experience_level IN ('beginner', 'intermediate', 'advanced')),
  amenities text[] NOT NULL DEFAULT '{}',
  safety_equipment text[] NOT NULL DEFAULT '{}',
  cancellation_policy text NOT NULL DEFAULT 'Free cancellation up to 24 hours before departure or automatically if sea conditions switch to NO-GO.',
  meeting_point text NOT NULL,
  approval_status text NOT NULL DEFAULT 'pending' CHECK (approval_status IN ('pending', 'approved', 'rejected', 'archived')),
  rejection_reason text,
  is_available boolean NOT NULL DEFAULT true,
  rating_avg numeric(3,2) NOT NULL DEFAULT 0,
  review_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_listings_search ON public.listings(approval_status, is_available, category, destination_id);
CREATE INDEX IF NOT EXISTS idx_listings_vendor ON public.listings(vendor_id);

DROP TRIGGER IF EXISTS trg_listings_updated_at ON public.listings;
CREATE TRIGGER trg_listings_updated_at
  BEFORE UPDATE ON public.listings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.listing_images (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id uuid NOT NULL REFERENCES public.listings(id) ON DELETE CASCADE,
  storage_path text NOT NULL,
  public_url text NOT NULL,
  alt_text text NOT NULL DEFAULT '',
  sort_order integer NOT NULL DEFAULT 0,
  is_cover boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_listing_images_listing ON public.listing_images(listing_id, sort_order);

CREATE TABLE IF NOT EXISTS public.listing_availability (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id uuid NOT NULL REFERENCES public.listings(id) ON DELETE CASCADE,
  blocked_date date NOT NULL,
  reason text NOT NULL DEFAULT 'Operator unavailable',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (listing_id, blocked_date)
);

-- ----------------------------------------------------------------------------
-- 5. Sea-Condition Safety Engine (Sources, Rules, Status History)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.safety_sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  provider_type text NOT NULL CHECK (provider_type IN ('open_meteo_marine', 'manual_operator', 'custom_json')),
  endpoint_url text,
  is_enabled boolean NOT NULL DEFAULT true,
  refresh_interval_minutes integer NOT NULL DEFAULT 60,
  last_sync_at timestamptz,
  last_sync_status text NOT NULL DEFAULT 'never' CHECK (last_sync_status IN ('never', 'ok', 'error', 'unconfigured')),
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_safety_sources_updated_at ON public.safety_sources;
CREATE TRIGGER trg_safety_sources_updated_at
  BEFORE UPDATE ON public.safety_sources
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.safety_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  category text NOT NULL CHECK (category IN ('all', 'beach_hut', 'boat', 'jet_ski')),
  caution_wind_knots numeric(5,2) NOT NULL,
  nogo_wind_knots numeric(5,2) NOT NULL,
  caution_wave_meters numeric(5,2) NOT NULL,
  nogo_wave_meters numeric(5,2) NOT NULL,
  caution_swell_meters numeric(5,2) NOT NULL,
  nogo_swell_meters numeric(5,2) NOT NULL,
  max_data_age_minutes integer NOT NULL DEFAULT 180,
  is_active boolean NOT NULL DEFAULT true,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_wind_thresholds CHECK (nogo_wind_knots >= caution_wind_knots),
  CONSTRAINT chk_wave_thresholds CHECK (nogo_wave_meters >= caution_wave_meters),
  CONSTRAINT chk_swell_thresholds CHECK (nogo_swell_meters >= caution_swell_meters)
);

DROP TRIGGER IF EXISTS trg_safety_rules_updated_at ON public.safety_rules;
CREATE TRIGGER trg_safety_rules_updated_at
  BEFORE UPDATE ON public.safety_rules
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.safety_statuses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  destination_id uuid NOT NULL REFERENCES public.destinations(id) ON DELETE CASCADE,
  category text NOT NULL CHECK (category IN ('beach_hut', 'boat', 'jet_ski')),
  status text NOT NULL CHECK (status IN ('GO', 'CAUTION', 'NO-GO', 'UNAVAILABLE')),
  explanation text NOT NULL,
  warnings text[] NOT NULL DEFAULT '{}',
  recommended_action text NOT NULL,
  source_id uuid REFERENCES public.safety_sources(id) ON DELETE SET NULL,
  source_name text NOT NULL,
  is_live_verified boolean NOT NULL DEFAULT false,
  wind_knots numeric(5,2),
  wave_meters numeric(5,2),
  swell_meters numeric(5,2),
  water_temp_c numeric(4,1),
  raw_payload jsonb,
  observed_at timestamptz,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_safety_statuses_latest
  ON public.safety_statuses(destination_id, category, created_at DESC);

CREATE OR REPLACE VIEW public.current_safety_statuses AS
SELECT DISTINCT ON (destination_id, category)
  id,
  destination_id,
  category,
  status,
  explanation,
  warnings,
  recommended_action,
  source_id,
  source_name,
  is_live_verified,
  wind_knots,
  wave_meters,
  swell_meters,
  water_temp_c,
  observed_at,
  updated_by,
  created_at
FROM public.safety_statuses
ORDER BY destination_id, category, created_at DESC;

-- ----------------------------------------------------------------------------
-- 6. Saved Items, Guided Bookings & Enquiries, Reviews
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.saved_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  listing_id uuid NOT NULL REFERENCES public.listings(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, listing_id)
);

CREATE INDEX IF NOT EXISTS idx_saved_items_user ON public.saved_items(user_id);

CREATE TABLE IF NOT EXISTS public.bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reference_code text UNIQUE NOT NULL,
  customer_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  listing_id uuid NOT NULL REFERENCES public.listings(id) ON DELETE RESTRICT,
  vendor_id uuid NOT NULL REFERENCES public.vendors(id) ON DELETE RESTRICT,
  destination_id uuid NOT NULL REFERENCES public.destinations(id) ON DELETE RESTRICT,
  request_type text NOT NULL DEFAULT 'booking' CHECK (request_type IN ('booking', 'enquiry')),
  trip_date date NOT NULL,
  end_date date,
  guest_count integer NOT NULL CHECK (guest_count > 0),
  total_amount numeric(10,2) NOT NULL CHECK (total_amount >= 0),
  currency text NOT NULL DEFAULT 'USD',
  status text NOT NULL DEFAULT 'pending_approval' CHECK (status IN ('pending_approval', 'approved', 'declined', 'cancelled', 'completed')),
  safety_status_at_booking text NOT NULL CHECK (safety_status_at_booking IN ('GO', 'CAUTION', 'NO-GO', 'UNAVAILABLE')),
  safety_acknowledged boolean NOT NULL DEFAULT false,
  customer_notes text,
  vendor_response_notes text,
  payment_mode text NOT NULL DEFAULT 'operator_approval_hold' CHECK (payment_mode IN ('operator_approval_hold', 'sandbox_test', 'stripe')),
  reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  cancelled_at timestamptz,
  cancellation_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_bookings_customer ON public.bookings(customer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_bookings_vendor ON public.bookings(vendor_id, status, trip_date);
CREATE INDEX IF NOT EXISTS idx_bookings_listing_date ON public.bookings(listing_id, trip_date);

DROP TRIGGER IF EXISTS trg_bookings_updated_at ON public.bookings;
CREATE TRIGGER trg_bookings_updated_at
  BEFORE UPDATE ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id uuid NOT NULL REFERENCES public.listings(id) ON DELETE CASCADE,
  booking_id uuid UNIQUE REFERENCES public.bookings(id) ON DELETE SET NULL,
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  rating integer NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment text NOT NULL,
  is_hidden boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Keep listing rating aggregates accurate
CREATE OR REPLACE FUNCTION public.sync_listing_rating()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  target_listing uuid;
BEGIN
  target_listing := COALESCE(NEW.listing_id, OLD.listing_id);
  UPDATE public.listings
  SET
    rating_avg = COALESCE((SELECT ROUND(AVG(rating)::numeric, 2) FROM public.reviews WHERE listing_id = target_listing AND is_hidden = false), 0),
    review_count = (SELECT COUNT(*) FROM public.reviews WHERE listing_id = target_listing AND is_hidden = false)
  WHERE id = target_listing;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_listing_rating ON public.reviews;
CREATE TRIGGER trg_sync_listing_rating
  AFTER INSERT OR UPDATE OR DELETE ON public.reviews
  FOR EACH ROW EXECUTE FUNCTION public.sync_listing_rating();

-- ----------------------------------------------------------------------------
-- 7. Notifications, Platform Settings, & Audit Logs
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('booking_update', 'vendor_alert', 'admin_alert', 'safety_alert', 'system')),
  title text NOT NULL,
  body text NOT NULL,
  action_url text,
  is_read boolean NOT NULL DEFAULT false,
  email_status text NOT NULL DEFAULT 'not_sent' CHECK (email_status IN ('not_sent', 'sent', 'failed', 'unconfigured')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notifications_recipient ON public.notifications(recipient_id, is_read, created_at DESC);

CREATE TABLE IF NOT EXISTS public.platform_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  description text NOT NULL DEFAULT '',
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_email text,
  actor_role text,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON public.audit_logs(created_at DESC);
