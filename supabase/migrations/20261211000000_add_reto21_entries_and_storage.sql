-- Reto 21 v2: structured daily entries, cycle tracking, RLS policies, and screenshot Storage bucket

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS reto21_active_cycle integer NOT NULL DEFAULT 1;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'profiles_reto21_active_cycle_check'
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_reto21_active_cycle_check CHECK (reto21_active_cycle >= 1);
  END IF;
END
$$;

CREATE TABLE IF NOT EXISTS public.reto21_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  cycle_number integer NOT NULL DEFAULT 1 CHECK (cycle_number >= 1),
  entry_date date NOT NULL,
  did_trade boolean NOT NULL DEFAULT true,
  had_plan text NOT NULL DEFAULT 'Sí, lo cumplí al pie de la letra',
  account_type text NOT NULL DEFAULT 'Demo'
    CHECK (account_type IN ('Real/PA', 'Prueba de Fondeo', 'Demo', 'Desconocido')),
  trade_count integer NOT NULL DEFAULT 0 CHECK (trade_count >= 0),
  positive_trades integer NOT NULL DEFAULT 0 CHECK (positive_trades >= 0),
  total_gains numeric(14,2) NOT NULL DEFAULT 0 CHECK (total_gains >= 0),
  negative_trades integer NOT NULL DEFAULT 0 CHECK (negative_trades >= 0),
  total_losses numeric(14,2) NOT NULL DEFAULT 0 CHECK (total_losses >= 0),
  market text NOT NULL DEFAULT '',
  strategy_type text NOT NULL DEFAULT 'Discrecional',
  sentiments text[] NOT NULL DEFAULT '{}',
  account_screenshot_url text NOT NULL DEFAULT '',
  playbook_screenshot_url text NOT NULL DEFAULT '',
  observations text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, cycle_number, entry_date)
);

CREATE INDEX IF NOT EXISTS idx_reto21_entries_user_cycle_date
  ON public.reto21_entries (user_id, cycle_number, entry_date DESC);

CREATE INDEX IF NOT EXISTS idx_reto21_entries_date
  ON public.reto21_entries (entry_date DESC);

DROP TRIGGER IF EXISTS trg_reto21_entries_updated_at ON public.reto21_entries;
CREATE TRIGGER trg_reto21_entries_updated_at
  BEFORE UPDATE ON public.reto21_entries
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

ALTER TABLE public.reto21_entries ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "reto21_entries_select_own_or_staff" ON public.reto21_entries;
CREATE POLICY "reto21_entries_select_own_or_staff"
  ON public.reto21_entries FOR SELECT
  USING (auth.uid() = user_id OR private.is_admin_or_mentor());

DROP POLICY IF EXISTS "reto21_entries_insert_own" ON public.reto21_entries;
CREATE POLICY "reto21_entries_insert_own"
  ON public.reto21_entries FOR INSERT
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "reto21_entries_update_own" ON public.reto21_entries;
CREATE POLICY "reto21_entries_update_own"
  ON public.reto21_entries FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "reto21_entries_delete_own" ON public.reto21_entries;
CREATE POLICY "reto21_entries_delete_own"
  ON public.reto21_entries FOR DELETE
  USING (auth.uid() = user_id);

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'reto21-evidences',
  'reto21-evidences',
  true,
  2097152,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE
SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "reto21_evidences_public_read" ON storage.objects;
CREATE POLICY "reto21_evidences_public_read"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'reto21-evidences');

DROP POLICY IF EXISTS "reto21_evidences_auth_insert" ON storage.objects;
CREATE POLICY "reto21_evidences_auth_insert"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'reto21-evidences'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "reto21_evidences_auth_update" ON storage.objects;
CREATE POLICY "reto21_evidences_auth_update"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'reto21-evidences'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "reto21_evidences_auth_delete" ON storage.objects;
CREATE POLICY "reto21_evidences_auth_delete"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'reto21-evidences'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );
