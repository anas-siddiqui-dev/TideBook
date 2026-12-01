-- ============================================================================
-- TideBook Seed Data (Migration 003)
-- Sets up default safety rules, Open-Meteo Marine source, coastal destinations,
-- and platform settings. Does NOT fabricate live safety readings.
-- ============================================================================

-- 1. Platform Settings
INSERT INTO public.platform_settings (key, value, description) VALUES
  ('require_vendor_approval', 'true'::jsonb, 'New vendor registrations require admin approval before their listings go live.'),
  ('require_listing_approval', 'true'::jsonb, 'New or edited listings require admin moderation before public visibility.'),
  ('allow_caution_booking', 'true'::jsonb, 'Allow customers to submit booking requests during CAUTION conditions with explicit safety acknowledgment.'),
  ('block_nogo_booking', 'true'::jsonb, 'Hard-gate and block new booking submissions when a destination category status is NO-GO.'),
  ('default_payment_mode', '"operator_approval_hold"'::jsonb, 'Guided booking flow without online card charging unless Stripe is configured.')
ON CONFLICT (key) DO NOTHING;

-- 2. Safety Sources
INSERT INTO public.safety_sources (id, name, provider_type, endpoint_url, is_enabled, refresh_interval_minutes, last_sync_status)
VALUES
  (
    '11111111-1111-4111-8111-111111111101',
    'Open-Meteo Marine & Coastal Weather',
    'open_meteo_marine',
    'https://marine-api.open-meteo.com/v1/marine',
    true,
    60,
    'never'
  ),
  (
    '11111111-1111-4111-8111-111111111102',
    'Harbor Master / Admin Manual Override',
    'manual_operator',
    NULL,
    true,
    180,
    'ok'
  )
ON CONFLICT (id) DO NOTHING;

-- 3. Configurable Sea-Condition Safety Rules per Category
INSERT INTO public.safety_rules (
  id, name, category,
  caution_wind_knots, nogo_wind_knots,
  caution_wave_meters, nogo_wave_meters,
  caution_swell_meters, nogo_swell_meters,
  max_data_age_minutes, is_active
) VALUES
  (
    '22222222-2222-4222-8222-222222222201',
    'Beach Hut Shoreline Comfort & Gust Gate',
    'beach_hut',
    18.0, 28.0,
    1.2, 2.2,
    1.5, 2.5,
    180, true
  ),
  (
    '22222222-2222-4222-8222-222222222202',
    'Small Craft & Charter Boat Sea Gate',
    'boat',
    15.0, 22.0,
    1.0, 1.8,
    1.2, 2.0,
    180, true
  ),
  (
    '22222222-2222-4222-8222-222222222203',
    'Personal Watercraft (Jet Ski) Open-Water Gate',
    'jet_ski',
    12.0, 18.0,
    0.7, 1.2,
    0.9, 1.5,
    120, true
  )
ON CONFLICT (id) DO NOTHING;

-- 4. Coastal Destinations (real coordinates for Open-Meteo Marine API)
INSERT INTO public.destinations (
  id, slug, name, region, country, latitude, longitude, description,
  highlights, best_season, is_featured, is_active
) VALUES
  (
    '33333333-3333-4333-8333-333333333301',
    'key-biscayne-miami',
    'Key Biscayne & Biscayne Bay',
    'South Florida',
    'United States',
    25.693700, -80.162800,
    'Protected turquoise bay waters, shallow sandbars, and breezy Atlantic frontage ideal for family beach huts, pontoon charters, and guided jet ski tours.',
    ARRAY['Protected bay waters', 'Sandbar anchorage', 'Lifeguard beaches'],
    'November - May',
    true, true
  ),
  (
    '33333333-3333-4333-8333-333333333302',
    'san-diego-mission-bay',
    'Mission Bay & La Jolla Cove',
    'Southern California',
    'United States',
    32.775700, -117.229700,
    'Calm enclosed saltwater lagoon paired with dramatic Pacific cove swells—distinct conditions between sheltered bay rentals and open-ocean departures.',
    ARRAY['Calm lagoon channels', 'Kelp forest coastline', 'Year-round sunshine'],
    'May - October',
    true, true
  ),
  (
    '33333333-3333-4333-8333-333333333303',
    'amalfi-positano-coast',
    'Positano & Amalfi Coastline',
    'Campania',
    'Italy',
    40.628100, 14.485000,
    'Cliff-lined Mediterranean coves with morning glassy seas and afternoon thermal breezes, best experienced on day boats and sheltered pebble beach cabanas.',
    ARRAY['Cliffside coves', 'Clear Tyrrhenian water', 'Harbor boat launches'],
    'May - September',
    true, true
  ),
  (
    '33333333-3333-4333-8333-333333333304',
    'byron-bay-cape',
    'Byron Bay & Julian Rocks',
    'New South Wales',
    'Australia',
    -28.647400, 153.602000,
    'Iconic Pacific headland where swell direction rapidly shifts conditions from calm bay cruising to high-energy surf—making live sea-condition gating essential.',
    ARRAY['Marine sanctuary', 'Dolphin & whale corridor', 'Sheltered Main Beach'],
    'September - April',
    true, true
  )
ON CONFLICT (id) DO NOTHING;

-- 5. Initial Safety Statuses (explicitly UNAVAILABLE until a real sync or admin review runs)
INSERT INTO public.safety_statuses (
  destination_id, category, status, explanation, warnings, recommended_action,
  source_id, source_name, is_live_verified
)
SELECT
  d.id,
  c.cat,
  'UNAVAILABLE',
  'No live marine telemetry has been synced for this destination yet. TideBook never fabricates sea conditions.',
  ARRAY['Live marine reading not yet synced'],
  'Trigger a live Open-Meteo Marine sync from the Safety Monitor or Admin Console, or verify directly with the harbor master before departure.',
  '11111111-1111-4111-8111-111111111101',
  'Open-Meteo Marine & Coastal Weather',
  false
FROM public.destinations d
CROSS JOIN (VALUES ('beach_hut'), ('boat'), ('jet_ski')) AS c(cat);
