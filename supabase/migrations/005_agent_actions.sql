-- ============================================================================
-- TideBook Agent Architecture — Migration 005
-- Persists consequential-action confirmations and source-backed agent evidence.
-- ============================================================================

CREATE TYPE public.agent_action_status AS ENUM ('pending_confirmation', 'confirmed', 'executed', 'cancelled', 'expired');

CREATE TABLE IF NOT EXISTS public.agent_pending_actions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid REFERENCES public.agent_sessions(id) ON DELETE CASCADE,
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  action_type text NOT NULL CHECK (action_type IN ('booking', 'enquiry')),
  summary text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  status public.agent_action_status NOT NULL DEFAULT 'pending_confirmation',
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '15 minutes'),
  confirmed_at timestamptz,
  executed_booking_id uuid REFERENCES public.bookings(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.agent_evidence (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid REFERENCES public.agent_sessions(id) ON DELETE CASCADE,
  evidence_type text NOT NULL CHECK (evidence_type IN ('weather', 'travel_advisory', 'listing', 'database', 'rules')),
  source_name text NOT NULL,
  source_url text,
  observed_at timestamptz,
  retrieved_at timestamptz NOT NULL DEFAULT now(),
  is_live_verified boolean NOT NULL DEFAULT false,
  confidence numeric(3,2) NOT NULL DEFAULT 0,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_agent_pending_user ON public.agent_pending_actions(user_id, status);
CREATE INDEX IF NOT EXISTS idx_agent_evidence_session ON public.agent_evidence(session_id);

DROP TRIGGER IF EXISTS trg_agent_pending_updated_at ON public.agent_pending_actions;
CREATE TRIGGER trg_agent_pending_updated_at
  BEFORE UPDATE ON public.agent_pending_actions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.agent_pending_actions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_evidence ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own pending agent actions"
  ON public.agent_pending_actions FOR ALL
  USING (user_id = auth.uid() OR public.is_admin())
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "Users read own agent evidence"
  ON public.agent_evidence FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.agent_sessions s
      WHERE s.id = session_id AND (s.user_id = auth.uid() OR public.is_admin())
    )
  );
