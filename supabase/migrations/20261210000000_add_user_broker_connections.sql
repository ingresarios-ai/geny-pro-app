-- GenyChart Hybrid Live Feed: per-user encrypted tastytrade OAuth credentials

CREATE TABLE IF NOT EXISTS public.user_broker_connections (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  provider text NOT NULL CHECK (provider IN ('tastytrade')),
  environment text NOT NULL DEFAULT 'prod' CHECK (environment IN ('prod', 'cert')),
  client_id text NOT NULL DEFAULT '',
  client_secret_enc text NOT NULL DEFAULT '',
  refresh_token_enc text NOT NULL DEFAULT '',
  account_label text NOT NULL DEFAULT '',
  last_verified_at timestamptz,
  last_error text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, provider)
);

DROP TRIGGER IF EXISTS trg_user_broker_connections_updated_at ON public.user_broker_connections;
CREATE TRIGGER trg_user_broker_connections_updated_at
  BEFORE UPDATE ON public.user_broker_connections
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

ALTER TABLE public.user_broker_connections ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS user_broker_connections_select ON public.user_broker_connections;
DROP POLICY IF EXISTS user_broker_connections_insert ON public.user_broker_connections;
DROP POLICY IF EXISTS user_broker_connections_update ON public.user_broker_connections;
DROP POLICY IF EXISTS user_broker_connections_delete ON public.user_broker_connections;

CREATE POLICY user_broker_connections_select ON public.user_broker_connections
  FOR SELECT TO authenticated
  USING ((select auth.uid()) = user_id);

CREATE POLICY user_broker_connections_insert ON public.user_broker_connections
  FOR INSERT TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY user_broker_connections_update ON public.user_broker_connections
  FOR UPDATE TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY user_broker_connections_delete ON public.user_broker_connections
  FOR DELETE TO authenticated
  USING ((select auth.uid()) = user_id);
