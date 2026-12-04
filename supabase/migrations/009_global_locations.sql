-- Global location, privacy, and indexed proximity-search support.
-- Enable PostGIS in Supabase before applying this migration if it is not already enabled.
CREATE EXTENSION IF NOT EXISTS postgis WITH SCHEMA extensions;

ALTER TABLE public.destinations
  ADD COLUMN IF NOT EXISTS country_code text,
  ADD COLUMN IF NOT EXISTS locality text,
  ADD COLUMN IF NOT EXISTS admin_area text,
  ADD COLUMN IF NOT EXISTS time_zone text,
  ADD COLUMN IF NOT EXISTS default_currency text,
  ADD COLUMN IF NOT EXISTS location extensions.geography(Point, 4326);

UPDATE public.destinations
SET country_code = CASE country
      WHEN 'United States' THEN 'US'
      WHEN 'Italy' THEN 'IT'
      WHEN 'Australia' THEN 'AU'
      ELSE country_code
    END,
    default_currency = CASE country
      WHEN 'United States' THEN 'USD'
      WHEN 'Italy' THEN 'EUR'
      WHEN 'Australia' THEN 'AUD'
      ELSE default_currency
    END,
    locality = CASE slug
      WHEN 'key-biscayne-miami' THEN 'Miami'
      WHEN 'san-diego-mission-bay' THEN 'San Diego'
      WHEN 'amalfi-positano-coast' THEN 'Positano'
      WHEN 'byron-bay-cape' THEN 'Byron Bay'
      ELSE locality
    END,
    admin_area = CASE slug
      WHEN 'key-biscayne-miami' THEN 'Florida'
      WHEN 'san-diego-mission-bay' THEN 'California'
      WHEN 'amalfi-positano-coast' THEN 'Campania'
      WHEN 'byron-bay-cape' THEN 'New South Wales'
      ELSE admin_area
    END,
    time_zone = CASE slug
      WHEN 'key-biscayne-miami' THEN 'America/New_York'
      WHEN 'san-diego-mission-bay' THEN 'America/Los_Angeles'
      WHEN 'amalfi-positano-coast' THEN 'Europe/Rome'
      WHEN 'byron-bay-cape' THEN 'Australia/Sydney'
      ELSE time_zone
    END,
    location = extensions.ST_SetSRID(
      extensions.ST_MakePoint(longitude::double precision, latitude::double precision),
      4326
    )::extensions.geography
WHERE location IS NULL;

ALTER TABLE public.destinations
  ADD CONSTRAINT destinations_country_code_check
    CHECK (country_code IS NULL OR country_code ~ '^[A-Z]{2}$'),
  ADD CONSTRAINT destinations_default_currency_check
    CHECK (default_currency IS NULL OR default_currency ~ '^[A-Z]{3}$');

CREATE INDEX IF NOT EXISTS idx_destinations_location
  ON public.destinations USING gist (location);

ALTER TABLE public.vendors
  ADD COLUMN IF NOT EXISTS country_code text,
  ADD COLUMN IF NOT EXISTS locality text,
  ADD COLUMN IF NOT EXISTS admin_area text,
  ADD COLUMN IF NOT EXISTS latitude numeric(9,6),
  ADD COLUMN IF NOT EXISTS longitude numeric(9,6),
  ADD COLUMN IF NOT EXISTS location extensions.geography(Point, 4326),
  ADD COLUMN IF NOT EXISTS location_verified boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS service_radius_m integer NOT NULL DEFAULT 25000,
  ADD COLUMN IF NOT EXISTS contact_email_public boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS contact_phone_public boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS whatsapp_public boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS pickup_location_public boolean NOT NULL DEFAULT false;

ALTER TABLE public.vendors
  ADD CONSTRAINT vendors_country_code_check
    CHECK (country_code IS NULL OR country_code ~ '^[A-Z]{2}$'),
  ADD CONSTRAINT vendors_coordinates_check
    CHECK (
      (latitude IS NULL AND longitude IS NULL)
      OR (
        latitude BETWEEN -90 AND 90
        AND longitude BETWEEN -180 AND 180
      )
    ),
  ADD CONSTRAINT vendors_service_radius_check
    CHECK (service_radius_m BETWEEN 1000 AND 500000);

UPDATE public.vendors
SET location = extensions.ST_SetSRID(
  extensions.ST_MakePoint(longitude::double precision, latitude::double precision),
  4326
)::extensions.geography
WHERE location IS NULL AND latitude IS NOT NULL AND longitude IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_vendors_location
  ON public.vendors USING gist (location)
  WHERE location_verified = true;

ALTER TABLE public.listings
  ADD COLUMN IF NOT EXISTS country_code text,
  ADD COLUMN IF NOT EXISTS locality text,
  ADD COLUMN IF NOT EXISTS admin_area text,
  ADD COLUMN IF NOT EXISTS latitude numeric(9,6),
  ADD COLUMN IF NOT EXISTS longitude numeric(9,6),
  ADD COLUMN IF NOT EXISTS time_zone text,
  ADD COLUMN IF NOT EXISTS location extensions.geography(Point, 4326),
  ADD COLUMN IF NOT EXISTS location_verified boolean NOT NULL DEFAULT false;

ALTER TABLE public.listings
  ADD CONSTRAINT listings_country_code_check
    CHECK (country_code IS NULL OR country_code ~ '^[A-Z]{2}$'),
  ADD CONSTRAINT listings_coordinates_check
    CHECK (
      (latitude IS NULL AND longitude IS NULL)
      OR (
        latitude BETWEEN -90 AND 90
        AND longitude BETWEEN -180 AND 180
      )
    );

UPDATE public.listings
SET location = extensions.ST_SetSRID(
  extensions.ST_MakePoint(longitude::double precision, latitude::double precision),
  4326
)::extensions.geography
WHERE location IS NULL AND latitude IS NOT NULL AND longitude IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_listings_location
  ON public.listings USING gist (location)
  WHERE location_verified = true;

CREATE OR REPLACE FUNCTION public.sync_geography_point()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, extensions, pg_temp
AS $$
BEGIN
  IF NEW.latitude IS NULL OR NEW.longitude IS NULL THEN
    NEW.location := NULL;
  ELSE
    NEW.location := extensions.ST_SetSRID(
      extensions.ST_MakePoint(NEW.longitude::double precision, NEW.latitude::double precision),
      4326
    )::extensions.geography;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_destinations_sync_geography ON public.destinations;
CREATE TRIGGER trg_destinations_sync_geography
  BEFORE INSERT OR UPDATE OF latitude, longitude ON public.destinations
  FOR EACH ROW EXECUTE FUNCTION public.sync_geography_point();
DROP TRIGGER IF EXISTS trg_vendors_sync_geography ON public.vendors;
CREATE TRIGGER trg_vendors_sync_geography
  BEFORE INSERT OR UPDATE OF latitude, longitude ON public.vendors
  FOR EACH ROW EXECUTE FUNCTION public.sync_geography_point();
DROP TRIGGER IF EXISTS trg_listings_sync_geography ON public.listings;
CREATE TRIGGER trg_listings_sync_geography
  BEFORE INSERT OR UPDATE OF latitude, longitude ON public.listings
  FOR EACH ROW EXECUTE FUNCTION public.sync_geography_point();

CREATE OR REPLACE FUNCTION public.prevent_self_location_verification()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF COALESCE(auth.role(), '') = 'service_role' OR public.is_admin() THEN
    RETURN NEW;
  END IF;

  IF NEW.location_verified THEN
    IF TG_OP = 'INSERT'
       OR NOT OLD.location_verified
       OR NEW.latitude IS DISTINCT FROM OLD.latitude
       OR NEW.longitude IS DISTINCT FROM OLD.longitude
       OR NEW.country_code IS DISTINCT FROM OLD.country_code
       OR NEW.locality IS DISTINCT FROM OLD.locality
       OR NEW.admin_area IS DISTINCT FROM OLD.admin_area THEN
      RAISE EXCEPTION 'Only an administrator can verify listing locations.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_vendors_prevent_self_location_verification ON public.vendors;
CREATE TRIGGER trg_vendors_prevent_self_location_verification
  BEFORE INSERT OR UPDATE OF location_verified, latitude, longitude,
    country_code, locality, admin_area ON public.vendors
  FOR EACH ROW EXECUTE FUNCTION public.prevent_self_location_verification();
DROP TRIGGER IF EXISTS trg_listings_prevent_self_location_verification ON public.listings;
CREATE TRIGGER trg_listings_prevent_self_location_verification
  BEFORE INSERT OR UPDATE OF location_verified, latitude, longitude,
    country_code, locality, admin_area ON public.listings
  FOR EACH ROW EXECUTE FUNCTION public.prevent_self_location_verification();

CREATE OR REPLACE FUNCTION public.is_approved_vendor(check_vendor_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.vendors
    WHERE id = check_vendor_id AND status = 'approved'
  );
$$;

REVOKE ALL ON FUNCTION public.is_approved_vendor(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_approved_vendor(uuid) TO anon, authenticated;

CREATE TABLE IF NOT EXISTS public.vendor_service_areas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_id uuid NOT NULL REFERENCES public.vendors(id) ON DELETE CASCADE,
  label text NOT NULL,
  country_code text NOT NULL CHECK (country_code ~ '^[A-Z]{2}$'),
  center extensions.geography(Point, 4326) NOT NULL,
  radius_m integer NOT NULL CHECK (radius_m BETWEEN 1000 AND 500000),
  is_verified boolean NOT NULL DEFAULT false,
  is_primary boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_vendor_service_areas_center
  ON public.vendor_service_areas USING gist (center)
  WHERE is_verified = true;
CREATE INDEX IF NOT EXISTS idx_vendor_service_areas_vendor
  ON public.vendor_service_areas (vendor_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_vendor_service_areas_primary
  ON public.vendor_service_areas (vendor_id)
  WHERE is_primary = true;

CREATE OR REPLACE FUNCTION public.sync_primary_vendor_service_area()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
BEGIN
  DELETE FROM public.vendor_service_areas
  WHERE vendor_id = NEW.id AND is_primary = true
    AND (NEW.latitude IS NULL OR NEW.longitude IS NULL);

  IF NEW.latitude IS NOT NULL AND NEW.longitude IS NOT NULL
     AND NEW.country_code IS NOT NULL THEN
    INSERT INTO public.vendor_service_areas (
      vendor_id, label, country_code, center, radius_m, is_verified, is_primary
    )
    VALUES (
      NEW.id,
      COALESCE(NEW.locality, NEW.base_location),
      NEW.country_code,
      extensions.ST_SetSRID(
        extensions.ST_MakePoint(NEW.longitude::double precision, NEW.latitude::double precision),
        4326
      )::extensions.geography,
      NEW.service_radius_m,
      NEW.location_verified,
      true
    )
    ON CONFLICT (vendor_id) WHERE is_primary = true
    DO UPDATE SET
      label = EXCLUDED.label,
      country_code = EXCLUDED.country_code,
      center = EXCLUDED.center,
      radius_m = EXCLUDED.radius_m,
      is_verified = EXCLUDED.is_verified,
      updated_at = now();
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_vendor_sync_primary_service_area ON public.vendors;
CREATE TRIGGER trg_vendor_sync_primary_service_area
  AFTER INSERT OR UPDATE OF latitude, longitude, country_code, locality, base_location,
    service_radius_m, location_verified
  ON public.vendors
  FOR EACH ROW EXECUTE FUNCTION public.sync_primary_vendor_service_area();

ALTER FUNCTION public.sync_primary_vendor_service_area() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.sync_primary_vendor_service_area()
  FROM PUBLIC, anon, authenticated;

ALTER TABLE public.vendor_service_areas ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Operators view their own service areas"
  ON public.vendor_service_areas FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.vendors v
      WHERE v.id = vendor_id AND v.owner_id = auth.uid()
    )
    OR public.is_admin()
  );
CREATE POLICY "Operators submit pending service areas"
  ON public.vendor_service_areas FOR INSERT
  WITH CHECK (
    is_verified = false
    AND EXISTS (
      SELECT 1 FROM public.vendors v
      WHERE v.id = vendor_id AND v.owner_id = auth.uid()
    )
  );
CREATE POLICY "Operators update pending service areas"
  ON public.vendor_service_areas FOR UPDATE
  USING (
    is_verified = false
    AND EXISTS (
      SELECT 1 FROM public.vendors v
      WHERE v.id = vendor_id AND v.owner_id = auth.uid()
    )
  )
  WITH CHECK (
    is_verified = false
    AND EXISTS (
      SELECT 1 FROM public.vendors v
      WHERE v.id = vendor_id AND v.owner_id = auth.uid()
    )
  );
CREATE POLICY "Operators delete pending service areas"
  ON public.vendor_service_areas FOR DELETE
  USING (
    is_verified = false
    AND EXISTS (
      SELECT 1 FROM public.vendors v
      WHERE v.id = vendor_id AND v.owner_id = auth.uid()
    )
  );
CREATE POLICY "Admins manage service areas"
  ON public.vendor_service_areas FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Approved service areas are public"
  ON public.vendor_service_areas;
REVOKE ALL PRIVILEGES ON TABLE public.vendor_service_areas
  FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE
  ON TABLE public.vendor_service_areas TO authenticated;
GRANT ALL PRIVILEGES
  ON TABLE public.vendor_service_areas TO service_role;

DROP POLICY IF EXISTS "Public views approved vendors, owner & admin view own/all"
  ON public.vendors;
CREATE POLICY "Operators and admins view vendor records"
  ON public.vendors FOR SELECT
  USING (owner_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "Public views approved listings of approved vendors"
  ON public.listings;
CREATE POLICY "Operators and admins view listing records"
  ON public.listings FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.vendors v
      WHERE v.id = vendor_id AND v.owner_id = auth.uid()
    )
    OR public.is_admin()
  );

CREATE OR REPLACE VIEW public.public_vendors
WITH (security_barrier = true)
AS
SELECT
  id,
  business_name,
  slug,
  description,
  CASE WHEN pickup_location_public THEN base_location ELSE NULL END AS base_location,
  destination_id,
  status,
  CASE WHEN contact_email_public THEN contact_email ELSE NULL END AS public_contact_email,
  CASE WHEN contact_phone_public THEN contact_phone ELSE NULL END AS public_contact_phone,
  CASE WHEN whatsapp_public THEN whatsapp_number ELSE NULL END AS public_whatsapp_number,
  CASE WHEN pickup_location_public THEN pickup_location ELSE NULL END AS public_pickup_location
FROM public.vendors
WHERE status = 'approved';

GRANT SELECT ON public.public_vendors TO anon, authenticated;

CREATE OR REPLACE VIEW public.public_listings
WITH (security_barrier = true)
AS
SELECT
  l.id,
  l.vendor_id,
  l.destination_id,
  l.slug,
  l.title,
  l.category,
  l.summary,
  l.description,
  l.price_amount,
  l.price_unit,
  l.currency,
  l.capacity,
  l.min_experience_level,
  l.amenities,
  l.safety_equipment,
  l.cancellation_policy,
  CASE
    WHEN v.pickup_location_public THEN l.meeting_point
    ELSE 'Exact pickup details shared by the operator'
  END AS meeting_point,
  l.approval_status,
  l.is_available,
  l.rating_avg,
  l.review_count,
  l.created_at,
  l.updated_at,
  l.country_code,
  l.locality,
  l.admin_area,
  l.time_zone,
  l.location_verified
FROM public.listings l
JOIN public.vendors v ON v.id = l.vendor_id
WHERE l.approval_status = 'approved'
  AND l.is_available = true
  AND v.status = 'approved';

GRANT SELECT ON public.public_listings TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.search_public_listings(
  p_query text DEFAULT NULL,
  p_destination_id uuid DEFAULT NULL,
  p_latitude double precision DEFAULT NULL,
  p_longitude double precision DEFAULT NULL,
  p_radius_m integer DEFAULT NULL,
  p_category text DEFAULT NULL,
  p_min_capacity integer DEFAULT NULL,
  p_max_price numeric DEFAULT NULL,
  p_currency text DEFAULT NULL,
  p_safety text DEFAULT 'ALL',
  p_sort text DEFAULT 'recommended',
  p_page integer DEFAULT 1,
  p_page_size integer DEFAULT 9
)
RETURNS TABLE (listing_id uuid, distance_m double precision, total_count bigint)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
  WITH search_origin AS (
    SELECT CASE
      WHEN p_latitude BETWEEN -90 AND 90
        AND p_longitude BETWEEN -180 AND 180
        THEN extensions.ST_SetSRID(
          extensions.ST_MakePoint(p_longitude, p_latitude),
          4326
        )::extensions.geography
      ELSE NULL
    END AS location
  ),
  candidates AS (
    SELECT
      l.id AS listing_id,
      listing_distance.distance_m AS listing_distance_m,
      CASE
        WHEN listing_distance.distance_m IS NULL
          THEN service_area_distance.distance_m
        WHEN service_area_distance.distance_m IS NULL
          THEN listing_distance.distance_m
        ELSE LEAST(listing_distance.distance_m, service_area_distance.distance_m)
      END AS match_distance_m,
      l.price_amount,
      l.currency,
      l.rating_avg,
      CASE COALESCE(s.status, 'UNAVAILABLE')
        WHEN 'GO' THEN 4
        WHEN 'CAUTION' THEN 3
        WHEN 'UNAVAILABLE' THEN 2
        ELSE 1
      END AS safety_rank
    FROM public.listings l
    JOIN public.vendors v ON v.id = l.vendor_id AND v.status = 'approved'
    JOIN public.destinations d ON d.id = l.destination_id AND d.is_active = true
    LEFT JOIN public.current_safety_statuses s
      ON s.destination_id = l.destination_id AND s.category = l.category
    CROSS JOIN search_origin
    LEFT JOIN LATERAL (
      SELECT extensions.ST_Distance(l.location, search_origin.location) AS distance_m
      WHERE l.location_verified = true
        AND l.location IS NOT NULL
        AND search_origin.location IS NOT NULL
    ) AS listing_distance ON true
    LEFT JOIN LATERAL (
      SELECT MIN(
        GREATEST(
          extensions.ST_Distance(vsa.center, search_origin.location) - vsa.radius_m,
          0::double precision
        )
      ) AS distance_m
      FROM public.vendor_service_areas vsa
      WHERE vsa.vendor_id = v.id
        AND vsa.is_verified = true
        AND search_origin.location IS NOT NULL
    ) AS service_area_distance ON true
    WHERE l.approval_status = 'approved'
      AND l.is_available = true
      AND (p_destination_id IS NULL OR l.destination_id = p_destination_id)
      AND (p_category IS NULL OR p_category = 'all' OR l.category = p_category)
      AND (p_min_capacity IS NULL OR l.capacity >= p_min_capacity)
      AND (p_currency IS NULL OR l.currency = upper(p_currency))
      AND (
        p_max_price IS NULL
        OR (
          p_currency IS NOT NULL
          AND l.currency = upper(p_currency)
          AND l.price_amount <= p_max_price
        )
      )
      AND (
        p_safety IS NULL OR p_safety = 'ALL'
        OR (p_safety = 'GO' AND s.status = 'GO')
        OR (p_safety = 'CAUTION' AND s.status IN ('GO', 'CAUTION'))
      )
      AND (
        p_query IS NULL OR btrim(p_query) = ''
        OR l.title ILIKE '%' || btrim(p_query) || '%'
        OR l.summary ILIKE '%' || btrim(p_query) || '%'
        OR l.description ILIKE '%' || btrim(p_query) || '%'
        OR d.name ILIKE '%' || btrim(p_query) || '%'
        OR d.region ILIKE '%' || btrim(p_query) || '%'
        OR d.country ILIKE '%' || btrim(p_query) || '%'
        OR COALESCE(l.locality, '') ILIKE '%' || btrim(p_query) || '%'
      )
      AND (
        p_radius_m IS NULL
        OR (
          p_radius_m BETWEEN 1000 AND 500000
          AND search_origin.location IS NOT NULL
          AND (
            listing_distance.distance_m <= p_radius_m
            OR service_area_distance.distance_m <= p_radius_m
          )
        )
      )
      AND (
        p_latitude IS NULL OR p_latitude BETWEEN -90 AND 90
      )
      AND (
        p_longitude IS NULL OR p_longitude BETWEEN -180 AND 180
      )
  ),
  ranked AS (
    SELECT
      c.listing_id,
      c.listing_distance_m AS distance_m,
      count(*) OVER () AS total_count
    FROM candidates c
    ORDER BY
      CASE WHEN p_sort IN ('price_asc', 'price_desc') AND p_currency IS NULL THEN c.currency END ASC,
      CASE WHEN p_sort = 'price_asc' THEN c.price_amount END ASC,
      CASE WHEN p_sort = 'price_desc' THEN c.price_amount END DESC,
      CASE WHEN p_sort = 'rating' THEN c.rating_avg END DESC,
      CASE WHEN p_sort = 'recommended' THEN c.safety_rank END DESC,
      CASE WHEN p_sort = 'recommended' THEN c.rating_avg END DESC,
      CASE
        WHEN p_sort = 'recommended' AND c.match_distance_m IS NOT NULL
          THEN c.match_distance_m
      END ASC NULLS LAST,
      c.listing_id
    OFFSET (GREATEST(COALESCE(p_page, 1), 1) - 1) * LEAST(GREATEST(COALESCE(p_page_size, 9), 1), 24)
    LIMIT LEAST(GREATEST(COALESCE(p_page_size, 9), 1), 24)
  )
  SELECT * FROM ranked;
$$;

ALTER FUNCTION public.search_public_listings(
  text, uuid, double precision, double precision, integer, text, integer,
  numeric, text, text, text, integer, integer
) OWNER TO postgres;

REVOKE ALL ON FUNCTION public.search_public_listings(
  text, uuid, double precision, double precision, integer, text, integer,
  numeric, text, text, text, integer, integer
) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.search_public_listings(
  text, uuid, double precision, double precision, integer, text, integer,
  numeric, text, text, text, integer, integer
) TO anon, authenticated;

-- Serialize overlapping reservations for each listing. Pending approval requests
-- reserve dates just like approved bookings; declined/cancelled/completed rows do not.
CREATE OR REPLACE FUNCTION public.prevent_overlapping_listing_bookings()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  requested_dates daterange;
BEGIN
  IF NEW.status NOT IN ('pending_approval', 'approved') THEN
    RETURN NEW;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(NEW.listing_id::text, 0));
  requested_dates := daterange(NEW.trip_date, COALESCE(NEW.end_date, NEW.trip_date) + 1, '[)');

  IF EXISTS (
    SELECT 1
    FROM public.bookings b
    WHERE b.listing_id = NEW.listing_id
      AND b.id IS DISTINCT FROM NEW.id
      AND b.status IN ('pending_approval', 'approved')
      AND daterange(b.trip_date, COALESCE(b.end_date, b.trip_date) + 1, '[)') && requested_dates
  ) THEN
    RAISE EXCEPTION 'Listing is already reserved for the selected dates.'
      USING ERRCODE = '23P01';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_overlapping_listing_bookings ON public.bookings;
CREATE TRIGGER trg_prevent_overlapping_listing_bookings
  BEFORE INSERT OR UPDATE OF listing_id, trip_date, end_date, status
  ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.prevent_overlapping_listing_bookings();
