-- TideBook 008: Rental partner contact details, role selection, and coastal gear.

ALTER TABLE public.vendors
  ADD COLUMN IF NOT EXISTS whatsapp_number text,
  ADD COLUMN IF NOT EXISTS pickup_location text;

UPDATE public.vendors
SET whatsapp_number = COALESCE(whatsapp_number, contact_phone),
    pickup_location = COALESCE(pickup_location, base_location)
WHERE whatsapp_number IS NULL OR pickup_location IS NULL;

ALTER TABLE public.listings
  DROP CONSTRAINT IF EXISTS listings_category_check;
ALTER TABLE public.listings
  ADD CONSTRAINT listings_category_check
  CHECK (category IN ('beach_hut', 'boat', 'jet_ski', 'coastal_gear'));

ALTER TABLE public.safety_rules
  DROP CONSTRAINT IF EXISTS safety_rules_category_check;
ALTER TABLE public.safety_rules
  ADD CONSTRAINT safety_rules_category_check
  CHECK (category IN ('all', 'beach_hut', 'boat', 'jet_ski', 'coastal_gear'));

ALTER TABLE public.safety_statuses
  DROP CONSTRAINT IF EXISTS safety_statuses_category_check;
ALTER TABLE public.safety_statuses
  ADD CONSTRAINT safety_statuses_category_check
  CHECK (category IN ('beach_hut', 'boat', 'jet_ski', 'coastal_gear'));

INSERT INTO public.safety_rules (
  id, name, category,
  caution_wind_knots, nogo_wind_knots,
  caution_wave_meters, nogo_wave_meters,
  caution_swell_meters, nogo_swell_meters,
  max_data_age_minutes, is_active
) VALUES (
  '22222222-2222-4222-8222-222222222204',
  'Coastal Gear Shore & Paddlesports Gate',
  'coastal_gear',
  12.0, 18.0,
  0.7, 1.2,
  0.9, 1.5,
  120, true
) ON CONFLICT (id) DO NOTHING;

INSERT INTO public.safety_statuses (
  destination_id, category, status, explanation, warnings,
  recommended_action, source_id, source_name, is_live_verified
)
SELECT
  d.id,
  'coastal_gear',
  'UNAVAILABLE',
  'No live marine telemetry has been synced for this destination and coastal gear category yet.',
  ARRAY['Live marine reading not yet synced'],
  'Trigger a live Open-Meteo Marine sync or verify directly with the local rental operator before departure.',
  '11111111-1111-4111-8111-111111111101',
  'Open-Meteo Marine & Coastal Weather',
  false
FROM public.destinations d
ON CONFLICT DO NOTHING;

-- Preserve the selected role during normal email and Google signup.
-- Admin-created profiles and later role changes remain governed by 001's escalation trigger.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  selected_role text;
BEGIN
  selected_role := COALESCE(NEW.raw_user_meta_data ->> 'role', 'customer');
  IF selected_role NOT IN ('customer', 'vendor') THEN
    selected_role := 'customer';
  END IF;

  INSERT INTO public.profiles (id, email, full_name, role)
  VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', ''),
    selected_role
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;
