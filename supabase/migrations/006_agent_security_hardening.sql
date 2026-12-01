-- Hardening for direct Supabase client mutations.

CREATE OR REPLACE FUNCTION public.prevent_listing_moderation_changes()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role'
     AND NOT public.is_admin(auth.uid())
     AND (
       NEW.approval_status IS DISTINCT FROM OLD.approval_status
       OR NEW.rejection_reason IS DISTINCT FROM OLD.rejection_reason
     ) THEN
    RAISE EXCEPTION 'Only administrators may change listing approval or rejection fields.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_listing_moderation_changes ON public.listings;
CREATE TRIGGER trg_prevent_listing_moderation_changes
  BEFORE UPDATE ON public.listings
  FOR EACH ROW EXECUTE FUNCTION public.prevent_listing_moderation_changes();

CREATE OR REPLACE FUNCTION public.harden_booking_mutations()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.role() = 'service_role' OR public.is_admin(auth.uid()) THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.customer_id IS DISTINCT FROM auth.uid()
       OR NEW.request_type NOT IN ('booking', 'enquiry')
       OR NEW.status IS DISTINCT FROM 'pending_approval'
       OR NEW.total_amount IS NULL
       OR NEW.safety_status_at_booking IS NULL
       OR NEW.payment_mode IS DISTINCT FROM 'operator_approval_hold' THEN
      RAISE EXCEPTION 'Direct booking inserts are restricted. Use the booking API.';
    END IF;

    IF NOT EXISTS (
      SELECT 1
      FROM public.listings l
      JOIN public.vendors v ON v.id = l.vendor_id
      WHERE l.id = NEW.listing_id
        AND l.destination_id = NEW.destination_id
        AND l.vendor_id = NEW.vendor_id
        AND l.approval_status = 'approved'
        AND l.is_available = true
        AND l.capacity >= NEW.guest_count
        AND l.price_amount = NEW.total_amount
        AND v.status = 'approved'
    ) THEN
      RAISE EXCEPTION 'Direct booking insert does not match an approved available listing.';
    END IF;
  ELSE
    IF NEW.customer_id IS DISTINCT FROM OLD.customer_id
       OR NEW.listing_id IS DISTINCT FROM OLD.listing_id
       OR NEW.vendor_id IS DISTINCT FROM OLD.vendor_id
       OR NEW.destination_id IS DISTINCT FROM OLD.destination_id
       OR NEW.total_amount IS DISTINCT FROM OLD.total_amount
       OR NEW.currency IS DISTINCT FROM OLD.currency
       OR NEW.safety_status_at_booking IS DISTINCT FROM OLD.safety_status_at_booking
       OR NEW.payment_mode IS DISTINCT FROM OLD.payment_mode
       OR NEW.request_type IS DISTINCT FROM OLD.request_type THEN
      RAISE EXCEPTION 'Direct booking updates of immutable fields are forbidden.';
    END IF;

    IF NEW.customer_id = auth.uid()
       AND NEW.status IS DISTINCT FROM OLD.status
       AND NOT (OLD.status = 'pending_approval' AND NEW.status = 'cancelled') THEN
      RAISE EXCEPTION 'Customers may only cancel pending bookings.';
    END IF;

    IF EXISTS (
      SELECT 1 FROM public.vendors v
      WHERE v.id = OLD.vendor_id AND v.owner_id = auth.uid()
    )
    AND NEW.status IS DISTINCT FROM OLD.status
    AND NEW.status NOT IN ('approved', 'declined', 'cancelled') THEN
      RAISE EXCEPTION 'Invalid vendor booking status transition.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_harden_booking_mutations ON public.bookings;
CREATE TRIGGER trg_harden_booking_mutations
  BEFORE INSERT OR UPDATE ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.harden_booking_mutations();

DROP POLICY IF EXISTS "Users manage own pending agent actions"
  ON public.agent_pending_actions;

CREATE POLICY "Users read own pending agent actions"
  ON public.agent_pending_actions FOR SELECT
  USING (user_id = auth.uid() OR public.is_admin());
