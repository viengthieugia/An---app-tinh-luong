-- Migration: Enable Supabase Realtime for attendance_logs
-- Date: 2026-12-21

ALTER TABLE public.attendance_logs REPLICA IDENTITY FULL;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.attendance_logs;
EXCEPTION
  WHEN duplicate_object THEN NULL;
  WHEN undefined_object THEN NULL;
END $$;
