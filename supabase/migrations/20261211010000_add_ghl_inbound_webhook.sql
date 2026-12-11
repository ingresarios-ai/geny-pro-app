-- GHL Inbound Tag Webhook settings & allow 'ghl' as a membership source

ALTER TABLE public.app_settings
  ADD COLUMN IF NOT EXISTS ghl_inbound_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS ghl_inbound_secret text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS ghl_tag_pro text NOT NULL DEFAULT 'activa genylab pro',
  ADD COLUMN IF NOT EXISTS ghl_tag_core text NOT NULL DEFAULT 'activa genylab core';

ALTER TABLE public.memberships
  DROP CONSTRAINT IF EXISTS memberships_source_check;

ALTER TABLE public.memberships
  ADD CONSTRAINT memberships_source_check
  CHECK (source IN ('hotmart', 'whop', 'ghl', 'manual'));

ALTER TABLE public.pending_memberships
  DROP CONSTRAINT IF EXISTS pending_memberships_source_check;

ALTER TABLE public.pending_memberships
  ADD CONSTRAINT pending_memberships_source_check
  CHECK (source IN ('hotmart', 'whop', 'ghl', 'manual'));
