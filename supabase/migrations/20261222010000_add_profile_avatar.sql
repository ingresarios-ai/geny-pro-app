-- Add persistent avatar selection for traders (used across V3 Roadmap, Sidebar, and Reto 1K-10K Ranking)
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS avatar_id TEXT NOT NULL DEFAULT 'estratega';
