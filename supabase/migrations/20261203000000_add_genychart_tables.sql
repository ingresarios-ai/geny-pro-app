-- GenyChart v1.1.0 integration: centralized market bars by (instrument, trade_date),
-- sync state metadata, and admin settings for Drive API + direct VPS ingest.

ALTER TABLE public.app_settings
  ADD COLUMN IF NOT EXISTS genychart_drive_api_url text NOT NULL DEFAULT 'https://script.google.com/macros/s/AKfycbxUBW_WUhwUfLLp5OP7slHYUAU3M8JsS9vf64kWpxJwVsWrGWfBOC8Md7SU7Z4NLTkLBg/exec',
  ADD COLUMN IF NOT EXISTS genychart_ingest_secret text NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS public.genychart_days (
  instrument text NOT NULL,
  trade_date date NOT NULL,
  tick_size numeric NOT NULL DEFAULT 0.25,
  bar_count integer NOT NULL DEFAULT 0,
  last_ts bigint NOT NULL DEFAULT 0,
  bars jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (instrument, trade_date)
);

CREATE INDEX IF NOT EXISTS idx_genychart_days_date
  ON public.genychart_days(trade_date DESC);

DROP TRIGGER IF EXISTS trg_genychart_days_updated_at ON public.genychart_days;
CREATE TRIGGER trg_genychart_days_updated_at
  BEFORE UPDATE ON public.genychart_days
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

ALTER TABLE public.genychart_days ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS genychart_days_select ON public.genychart_days;
DROP POLICY IF EXISTS genychart_days_insert ON public.genychart_days;
DROP POLICY IF EXISTS genychart_days_update ON public.genychart_days;

CREATE POLICY genychart_days_select ON public.genychart_days
  FOR SELECT TO authenticated
  USING (private.has_active_membership() OR private.is_admin_or_mentor());

CREATE POLICY genychart_days_insert ON public.genychart_days
  FOR INSERT TO authenticated
  WITH CHECK (private.is_admin_or_mentor());

CREATE POLICY genychart_days_update ON public.genychart_days
  FOR UPDATE TO authenticated
  USING (private.is_admin_or_mentor())
  WITH CHECK (private.is_admin_or_mentor());

CREATE TABLE IF NOT EXISTS public.genychart_sync_state (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  last_sync_at timestamptz,
  last_sync_source text NOT NULL DEFAULT 'none',
  last_sync_status text NOT NULL DEFAULT 'idle',
  last_sync_error text NOT NULL DEFAULT '',
  last_days_count integer NOT NULL DEFAULT 0,
  last_bars_count integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_genychart_sync_state_updated_at ON public.genychart_sync_state;
CREATE TRIGGER trg_genychart_sync_state_updated_at
  BEFORE UPDATE ON public.genychart_sync_state
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

ALTER TABLE public.genychart_sync_state ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS genychart_sync_state_select ON public.genychart_sync_state;
DROP POLICY IF EXISTS genychart_sync_state_insert ON public.genychart_sync_state;
DROP POLICY IF EXISTS genychart_sync_state_update ON public.genychart_sync_state;

CREATE POLICY genychart_sync_state_select ON public.genychart_sync_state
  FOR SELECT TO authenticated
  USING (private.has_active_membership() OR private.is_admin_or_mentor());

CREATE POLICY genychart_sync_state_insert ON public.genychart_sync_state
  FOR INSERT TO authenticated
  WITH CHECK (private.is_admin_or_mentor());

CREATE POLICY genychart_sync_state_update ON public.genychart_sync_state
  FOR UPDATE TO authenticated
  USING (private.is_admin_or_mentor())
  WITH CHECK (private.is_admin_or_mentor());

INSERT INTO public.genychart_sync_state (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
