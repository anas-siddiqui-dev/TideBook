-- Karachi beach-hut destination and explicit date availability.
-- Apply only after migrations 001-009 have been reviewed and approved.

INSERT INTO public.destinations (
  id, slug, name, region, country, latitude, longitude, description,
  highlights, best_season, is_featured, is_active, country_code, locality,
  admin_area, time_zone, default_currency
) VALUES (
  '33333333-3333-4333-8333-333333333305',
  'karachi-coastal-beaches',
  'Karachi Coastal Beaches',
  'Sindh',
  'Pakistan',
  24.8607,
  66.9750,
  'Coastal beach-hut stays and shoreline experiences around Karachi, including Hawke''s Bay.',
  ARRAY['Hawke''s Bay', 'Sandspit', 'Karachi coastline'],
  'October - March',
  true,
  true,
  'PK',
  'Karachi',
  'Sindh',
  'Asia/Karachi',
  'PKR'
)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.listing_availability
  ADD COLUMN IF NOT EXISTS availability_status text NOT NULL DEFAULT 'blocked';

ALTER TABLE public.listing_availability
  DROP CONSTRAINT IF EXISTS listing_availability_status_check;
ALTER TABLE public.listing_availability
  ADD CONSTRAINT listing_availability_status_check
  CHECK (availability_status IN ('available', 'blocked'));

CREATE INDEX IF NOT EXISTS idx_listing_availability_state_date
  ON public.listing_availability(listing_id, availability_status, blocked_date);

CREATE OR REPLACE FUNCTION public.prevent_overlapping_listing_bookings()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  requested_dates daterange;
  has_explicit_schedule boolean;
BEGIN
  IF NEW.status NOT IN ('pending_approval', 'approved') THEN
    RETURN NEW;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(NEW.listing_id::text, 0));
  requested_dates := daterange(NEW.trip_date, COALESCE(NEW.end_date, NEW.trip_date) + 1, '[)');

  IF EXISTS (
    SELECT 1
    FROM public.listing_availability a
    WHERE a.listing_id = NEW.listing_id
      AND a.availability_status = 'blocked'
      AND a.blocked_date <@ requested_dates
  ) THEN
    RAISE EXCEPTION 'Listing is unavailable for one or more selected dates.'
      USING ERRCODE = '23P01';
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.listing_availability a
    WHERE a.listing_id = NEW.listing_id
      AND a.availability_status = 'available'
  ) INTO has_explicit_schedule;

  IF has_explicit_schedule AND EXISTS (
    SELECT 1
    FROM generate_series(NEW.trip_date, COALESCE(NEW.end_date, NEW.trip_date), interval '1 day') AS requested(day)
    WHERE NOT EXISTS (
      SELECT 1
      FROM public.listing_availability a
      WHERE a.listing_id = NEW.listing_id
        AND a.availability_status = 'available'
        AND a.blocked_date = requested.day::date
    )
  ) THEN
    RAISE EXCEPTION 'Listing is not open for one or more selected dates.'
      USING ERRCODE = '23P01';
  END IF;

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

CREATE OR REPLACE FUNCTION public.prevent_blocking_reserved_listing_dates()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended(NEW.listing_id::text, 0));

  IF NEW.availability_status = 'blocked' AND EXISTS (
    SELECT 1
    FROM public.bookings b
    WHERE b.listing_id = NEW.listing_id
      AND b.status IN ('pending_approval', 'approved')
      AND NEW.blocked_date BETWEEN b.trip_date AND COALESCE(b.end_date, b.trip_date)
  ) THEN
    RAISE EXCEPTION 'A date reserved by an active booking cannot be blocked.'
      USING ERRCODE = '23P01';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_blocking_reserved_listing_dates
  ON public.listing_availability;
CREATE TRIGGER trg_prevent_blocking_reserved_listing_dates
  BEFORE INSERT OR UPDATE OF listing_id, blocked_date, availability_status
  ON public.listing_availability
  FOR EACH ROW EXECUTE FUNCTION public.prevent_blocking_reserved_listing_dates();

CREATE TABLE IF NOT EXISTS public.booking_status_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  previous_status text,
  status text NOT NULL,
  changed_by uuid,
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_booking_status_history_booking_created
  ON public.booking_status_history(booking_id, created_at);

ALTER TABLE public.booking_status_history ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.booking_status_history FROM PUBLIC, anon;
GRANT SELECT ON TABLE public.booking_status_history TO authenticated;
GRANT ALL ON TABLE public.booking_status_history TO service_role;

CREATE POLICY "Booking participants and admins view booking status history"
  ON public.booking_status_history FOR SELECT
  USING (
    EXISTS (
      SELECT 1
      FROM public.bookings b
      WHERE b.id = booking_id
        AND (
          b.customer_id = auth.uid()
          OR EXISTS (
            SELECT 1 FROM public.vendors v
            WHERE v.id = b.vendor_id AND v.owner_id = auth.uid()
          )
          OR public.is_admin()
        )
    )
  );

CREATE OR REPLACE FUNCTION public.record_booking_status_history()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM NEW.status THEN
    INSERT INTO public.booking_status_history (
      booking_id, previous_status, status, changed_by, note
    ) VALUES (
      NEW.id,
      CASE WHEN TG_OP = 'INSERT' THEN NULL ELSE OLD.status END,
      NEW.status,
      auth.uid(),
      COALESCE(NEW.vendor_response_notes, NEW.customer_notes)
    );
  END IF;
  RETURN NEW;
END;
$$;

ALTER FUNCTION public.record_booking_status_history() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.record_booking_status_history()
  FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_record_booking_status_history ON public.bookings;
CREATE TRIGGER trg_record_booking_status_history
  AFTER INSERT OR UPDATE OF status ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.record_booking_status_history();

-- Listing coordinates and vendor service areas remain private. All public
-- marketplace reads must pass through this server-only local search.
REVOKE ALL ON TABLE public.public_listings FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.public_listings TO service_role;

REVOKE ALL ON FUNCTION public.search_public_listings(
  text, uuid, double precision, double precision, integer, text, integer,
  numeric, text, text, text, integer, integer
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.search_public_listings(
  text, uuid, double precision, double precision, integer, text, integer,
  numeric, text, text, text, integer, integer
) TO service_role;

CREATE OR REPLACE FUNCTION public.search_local_listings(
  p_latitude double precision,
  p_longitude double precision,
  p_radius_m integer,
  p_query text DEFAULT NULL,
  p_destination_id uuid DEFAULT NULL,
  p_listing_id uuid DEFAULT NULL,
  p_category text DEFAULT NULL,
  p_min_capacity integer DEFAULT NULL,
  p_min_price numeric DEFAULT NULL,
  p_max_price numeric DEFAULT NULL,
  p_currency text DEFAULT NULL,
  p_amenities text[] DEFAULT '{}',
  p_start_date date DEFAULT NULL,
  p_end_date date DEFAULT NULL,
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
        AND p_radius_m BETWEEN 1000 AND 50000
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
      CASE
        WHEN l.location_verified AND l.location IS NOT NULL
          THEN extensions.ST_Distance(l.location, search_origin.location)
        ELSE service_area_distance.distance_m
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
      SELECT MIN(
        extensions.ST_Distance(vsa.center, search_origin.location)
      ) AS distance_m
      FROM public.vendor_service_areas vsa
      WHERE vsa.vendor_id = v.id
        AND vsa.is_verified = true
        AND search_origin.location IS NOT NULL
        AND extensions.ST_DWithin(
          vsa.center,
          search_origin.location,
          LEAST(vsa.radius_m, p_radius_m)
        )
    ) AS service_area_distance ON true
    WHERE search_origin.location IS NOT NULL
      AND l.approval_status = 'approved'
      AND l.is_available = true
      AND (p_destination_id IS NULL OR l.destination_id = p_destination_id)
      AND (p_listing_id IS NULL OR l.id = p_listing_id)
      AND (p_category IS NULL OR p_category = 'all' OR l.category = p_category)
      AND (p_min_capacity IS NULL OR l.capacity >= p_min_capacity)
      AND l.amenities @> COALESCE(p_amenities, '{}'::text[])
      AND (p_currency IS NULL OR l.currency = upper(p_currency))
      AND (
        (p_min_price IS NULL AND p_max_price IS NULL)
        OR (
          p_currency IS NOT NULL
          AND l.currency = upper(p_currency)
          AND (p_min_price IS NULL OR l.price_amount >= p_min_price)
          AND (p_max_price IS NULL OR l.price_amount <= p_max_price)
        )
      )
      AND (
        (p_start_date IS NULL AND p_end_date IS NULL)
        OR (
          p_start_date IS NOT NULL
          AND p_end_date IS NOT NULL
          AND p_end_date >= p_start_date
          AND p_end_date <= p_start_date + 31
          AND NOT EXISTS (
            SELECT 1
            FROM public.listing_availability a
            WHERE a.listing_id = l.id
              AND a.availability_status = 'blocked'
              AND a.blocked_date BETWEEN p_start_date AND p_end_date
          )
          AND (
            NOT EXISTS (
              SELECT 1
              FROM public.listing_availability open_date
              WHERE open_date.listing_id = l.id
                AND open_date.availability_status = 'available'
            )
            OR NOT EXISTS (
              SELECT 1
              FROM generate_series(p_start_date, p_end_date, interval '1 day') AS requested(day)
              WHERE NOT EXISTS (
                SELECT 1
                FROM public.listing_availability open_date
                WHERE open_date.listing_id = l.id
                  AND open_date.availability_status = 'available'
                  AND open_date.blocked_date = requested.day::date
              )
            )
          )
          AND NOT EXISTS (
            SELECT 1
            FROM public.bookings b
            WHERE b.listing_id = l.id
              AND b.status IN ('pending_approval', 'approved')
              AND daterange(b.trip_date, COALESCE(b.end_date, b.trip_date) + 1, '[)')
                && daterange(p_start_date, p_end_date + 1, '[)')
          )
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
        OR COALESCE(l.locality, '') ILIKE '%' || btrim(p_query) || '%'
      )
      AND (
        (l.location_verified AND l.location IS NOT NULL
          AND extensions.ST_DWithin(l.location, search_origin.location, p_radius_m))
        OR
        ((NOT l.location_verified OR l.location IS NULL)
          AND service_area_distance.distance_m IS NOT NULL)
      )
  ),
  ranked AS (
    SELECT
      c.listing_id,
      c.match_distance_m AS distance_m,
      count(*) OVER () AS total_count
    FROM candidates c
    ORDER BY
      CASE WHEN p_sort IN ('price_asc', 'price_desc') AND p_currency IS NULL THEN c.currency END ASC,
      CASE WHEN p_sort = 'price_asc' THEN c.price_amount END ASC,
      CASE WHEN p_sort = 'price_desc' THEN c.price_amount END DESC,
      CASE WHEN p_sort = 'rating' THEN c.rating_avg END DESC,
      CASE WHEN p_sort = 'recommended' THEN c.safety_rank END DESC,
      CASE WHEN p_sort = 'recommended' THEN c.rating_avg END DESC,
      c.match_distance_m ASC NULLS LAST,
      c.listing_id
    OFFSET (GREATEST(COALESCE(p_page, 1), 1) - 1) * LEAST(GREATEST(COALESCE(p_page_size, 9), 1), 24)
    LIMIT LEAST(GREATEST(COALESCE(p_page_size, 9), 1), 24)
  )
  SELECT * FROM ranked;
$$;

ALTER FUNCTION public.search_local_listings(
  double precision, double precision, integer, text, uuid, uuid, text, integer,
  numeric, numeric, text, text[], date, date, text, text, integer, integer
) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.search_local_listings(
  double precision, double precision, integer, text, uuid, uuid, text, integer,
  numeric, numeric, text, text[], date, date, text, text, integer, integer
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.search_local_listings(
  double precision, double precision, integer, text, uuid, uuid, text, integer,
  numeric, numeric, text, text[], date, date, text, text, integer, integer
) TO service_role;
