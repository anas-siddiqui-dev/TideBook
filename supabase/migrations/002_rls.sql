-- ============================================================================
-- TideBook Row Level Security & Storage Policies (Migration 002)
-- ============================================================================

-- Enable RLS on all public tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.destinations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vendors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.listings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.listing_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.listing_availability ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.safety_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.safety_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.safety_statuses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saved_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- ----------------------------------------------------------------------------
-- Profiles
-- ----------------------------------------------------------------------------
CREATE POLICY "Users can view own profile or admin views all"
  ON public.profiles FOR SELECT
  USING (auth.uid() = id OR public.is_admin());

CREATE POLICY "Users can update own profile"
  ON public.profiles FOR UPDATE
  USING (auth.uid() = id OR public.is_admin())
  WITH CHECK (auth.uid() = id OR public.is_admin());

-- ----------------------------------------------------------------------------
-- Destinations
-- ----------------------------------------------------------------------------
CREATE POLICY "Anyone can view active destinations"
  ON public.destinations FOR SELECT
  USING (is_active = true OR public.is_admin());

CREATE POLICY "Admins manage destinations"
  ON public.destinations FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ----------------------------------------------------------------------------
-- Vendors
-- ----------------------------------------------------------------------------
CREATE POLICY "Public views approved vendors, owner & admin view own/all"
  ON public.vendors FOR SELECT
  USING (status = 'approved' OR owner_id = auth.uid() OR public.is_admin());

CREATE POLICY "Authenticated users can register a vendor profile"
  ON public.vendors FOR INSERT
  WITH CHECK (auth.uid() = owner_id AND status = 'pending');

CREATE POLICY "Vendors update own record, admins update all"
  ON public.vendors FOR UPDATE
  USING (owner_id = auth.uid() OR public.is_admin())
  WITH CHECK (owner_id = auth.uid() OR public.is_admin());

CREATE POLICY "Admins can delete vendors"
  ON public.vendors FOR DELETE
  USING (public.is_admin());

-- ----------------------------------------------------------------------------
-- Listings
-- ----------------------------------------------------------------------------
CREATE POLICY "Public views approved listings of approved vendors"
  ON public.listings FOR SELECT
  USING (
    (
      approval_status = 'approved'
      AND is_available = true
      AND EXISTS (SELECT 1 FROM public.vendors v WHERE v.id = vendor_id AND v.status = 'approved')
    )
    OR EXISTS (SELECT 1 FROM public.vendors v WHERE v.id = vendor_id AND v.owner_id = auth.uid())
    OR public.is_admin()
  );

CREATE POLICY "Approved or pending vendors create listings for themselves"
  ON public.listings FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.vendors v
      WHERE v.id = vendor_id AND v.owner_id = auth.uid() AND v.status <> 'suspended'
    )
    OR public.is_admin()
  );

CREATE POLICY "Vendors update own listings, admins update all"
  ON public.listings FOR UPDATE
  USING (
    EXISTS (SELECT 1 FROM public.vendors v WHERE v.id = vendor_id AND v.owner_id = auth.uid())
    OR public.is_admin()
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.vendors v WHERE v.id = vendor_id AND v.owner_id = auth.uid())
    OR public.is_admin()
  );

CREATE POLICY "Vendors delete own listings, admins delete all"
  ON public.listings FOR DELETE
  USING (
    EXISTS (SELECT 1 FROM public.vendors v WHERE v.id = vendor_id AND v.owner_id = auth.uid())
    OR public.is_admin()
  );

-- ----------------------------------------------------------------------------
-- Listing Images & Availability
-- ----------------------------------------------------------------------------
CREATE POLICY "Public views listing images"
  ON public.listing_images FOR SELECT
  USING (true);

CREATE POLICY "Vendors manage own listing images"
  ON public.listing_images FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.listings l
      JOIN public.vendors v ON v.id = l.vendor_id
      WHERE l.id = listing_id AND v.owner_id = auth.uid()
    )
    OR public.is_admin()
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.listings l
      JOIN public.vendors v ON v.id = l.vendor_id
      WHERE l.id = listing_id AND v.owner_id = auth.uid()
    )
    OR public.is_admin()
  );

CREATE POLICY "Public views listing availability"
  ON public.listing_availability FOR SELECT
  USING (true);

CREATE POLICY "Vendors manage own listing availability"
  ON public.listing_availability FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.listings l
      JOIN public.vendors v ON v.id = l.vendor_id
      WHERE l.id = listing_id AND v.owner_id = auth.uid()
    )
    OR public.is_admin()
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.listings l
      JOIN public.vendors v ON v.id = l.vendor_id
      WHERE l.id = listing_id AND v.owner_id = auth.uid()
    )
    OR public.is_admin()
  );

-- ----------------------------------------------------------------------------
-- Safety Sources, Rules, and Statuses (Admin-only write)
-- ----------------------------------------------------------------------------
CREATE POLICY "Public views safety sources"
  ON public.safety_sources FOR SELECT
  USING (true);

CREATE POLICY "Admins manage safety sources"
  ON public.safety_sources FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "Public views safety rules"
  ON public.safety_rules FOR SELECT
  USING (true);

CREATE POLICY "Admins manage safety rules"
  ON public.safety_rules FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "Public views safety statuses"
  ON public.safety_statuses FOR SELECT
  USING (true);

CREATE POLICY "Admins manage safety statuses"
  ON public.safety_statuses FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ----------------------------------------------------------------------------
-- Saved Items
-- ----------------------------------------------------------------------------
CREATE POLICY "Users manage own saved items"
  ON public.saved_items FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- ----------------------------------------------------------------------------
-- Bookings & Enquiries
-- ----------------------------------------------------------------------------
CREATE POLICY "Customer, listing vendor, or admin views bookings"
  ON public.bookings FOR SELECT
  USING (
    customer_id = auth.uid()
    OR EXISTS (SELECT 1 FROM public.vendors v WHERE v.id = vendor_id AND v.owner_id = auth.uid())
    OR public.is_admin()
  );

CREATE POLICY "Authenticated customers create own bookings"
  ON public.bookings FOR INSERT
  WITH CHECK (customer_id = auth.uid());

CREATE POLICY "Customer cancels own, vendor reviews own, admin updates all"
  ON public.bookings FOR UPDATE
  USING (
    customer_id = auth.uid()
    OR EXISTS (SELECT 1 FROM public.vendors v WHERE v.id = vendor_id AND v.owner_id = auth.uid())
    OR public.is_admin()
  )
  WITH CHECK (
    customer_id = auth.uid()
    OR EXISTS (SELECT 1 FROM public.vendors v WHERE v.id = vendor_id AND v.owner_id = auth.uid())
    OR public.is_admin()
  );

-- ----------------------------------------------------------------------------
-- Reviews
-- ----------------------------------------------------------------------------
CREATE POLICY "Public views visible reviews"
  ON public.reviews FOR SELECT
  USING (is_hidden = false OR author_id = auth.uid() OR public.is_admin());

CREATE POLICY "Authors create own reviews"
  ON public.reviews FOR INSERT
  WITH CHECK (author_id = auth.uid());

CREATE POLICY "Admins moderate reviews"
  ON public.reviews FOR UPDATE
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ----------------------------------------------------------------------------
-- Notifications
-- ----------------------------------------------------------------------------
CREATE POLICY "Users read and mark own notifications"
  ON public.notifications FOR SELECT
  USING (recipient_id = auth.uid() OR public.is_admin());

CREATE POLICY "Users mark own notifications read"
  ON public.notifications FOR UPDATE
  USING (recipient_id = auth.uid() OR public.is_admin())
  WITH CHECK (recipient_id = auth.uid() OR public.is_admin());

CREATE POLICY "Admins insert notifications"
  ON public.notifications FOR INSERT
  WITH CHECK (public.is_admin());

-- ----------------------------------------------------------------------------
-- Platform Settings & Audit Logs
-- ----------------------------------------------------------------------------
CREATE POLICY "Public views platform settings"
  ON public.platform_settings FOR SELECT
  USING (true);

CREATE POLICY "Admins manage platform settings"
  ON public.platform_settings FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "Admins view audit logs"
  ON public.audit_logs FOR SELECT
  USING (public.is_admin());

CREATE POLICY "Admins insert audit logs"
  ON public.audit_logs FOR INSERT
  WITH CHECK (public.is_admin());

-- ----------------------------------------------------------------------------
-- Storage Bucket for Listing Images
-- ----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'listing-images',
  'listing-images',
  true,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Public read listing images bucket"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'listing-images');

CREATE POLICY "Authenticated users upload to own folder in listing-images"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'listing-images'
    AND auth.role() = 'authenticated'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "Users delete own uploaded listing images"
  ON storage.objects FOR DELETE
  USING (
    bucket_id = 'listing-images'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.is_admin()
    )
  );
