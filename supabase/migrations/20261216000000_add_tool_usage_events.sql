-- ============================================================
-- GENY LAB — Tool Usage Analytics (tool_usage_events)
-- Tracks lightweight per-tool visits and interactions across modules
-- ============================================================

CREATE TABLE IF NOT EXISTS public.tool_usage_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  tool_key TEXT NOT NULL,
  event_type TEXT NOT NULL DEFAULT 'visit' CHECK (event_type IN ('visit', 'action')),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_tool_usage_tool_created
  ON public.tool_usage_events (tool_key, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_tool_usage_user_tool_created
  ON public.tool_usage_events (user_id, tool_key, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_tool_usage_created
  ON public.tool_usage_events (created_at DESC);

ALTER TABLE public.tool_usage_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tool_usage_events_select ON public.tool_usage_events;
CREATE POLICY tool_usage_events_select ON public.tool_usage_events
  FOR SELECT TO authenticated
  USING (((SELECT auth.uid()) = user_id) OR private.is_admin_or_mentor());

DROP POLICY IF EXISTS tool_usage_events_insert ON public.tool_usage_events;
CREATE POLICY tool_usage_events_insert ON public.tool_usage_events
  FOR INSERT TO authenticated
  WITH CHECK (((SELECT auth.uid()) = user_id) OR private.is_admin());
