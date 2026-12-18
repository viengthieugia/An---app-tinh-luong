-- Migration: Account Lock Real-time Invalidation (revoked_at, session_version, supabase_realtime)
-- Date: 2026-12-18

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS revoked_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS session_version INTEGER NOT NULL DEFAULT 1;

-- Ensure full row payload is broadcast on UPDATE for Realtime listeners
ALTER TABLE public.profiles REPLICA IDENTITY FULL;

-- Add public.profiles to supabase_realtime publication (idempotent)
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.profiles;
EXCEPTION
  WHEN duplicate_object THEN NULL;
  WHEN undefined_object THEN NULL;
END $$;
