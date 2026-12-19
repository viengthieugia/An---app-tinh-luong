-- Migration: Attendance quotes, anti-duplication & daily records
-- Date: 2026-12-19

ALTER TABLE public.attendance_logs
  ADD COLUMN IF NOT EXISTS quote_category TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS quote_key TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS quote_text TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS daily_record_type TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS daily_record_text TEXT DEFAULT '';

CREATE OR REPLACE FUNCTION public.get_salon_daily_attendance_quotes(
  p_salon_owner_id UUID,
  p_salon_id TEXT,
  p_work_date DATE
)
RETURNS TABLE (
  employee_id TEXT,
  type TEXT,
  time_text TEXT,
  quote_key TEXT,
  daily_record_type TEXT,
  created_at TIMESTAMPTZ
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    al.employee_id,
    al.type,
    al.time_text,
    COALESCE(al.quote_key, '') AS quote_key,
    COALESCE(al.daily_record_type, '') AS daily_record_type,
    al.created_at
  FROM public.attendance_logs al
  WHERE al.salon_owner_id = p_salon_owner_id
    AND al.salon_id = COALESCE(NULLIF(p_salon_id, ''), 'default')
    AND al.work_date = p_work_date
    AND (
      public.is_admin()
      OR public.is_active_owner(p_salon_owner_id)
      OR EXISTS (
        SELECT 1
        FROM public.staff_access sa
        WHERE sa.salon_owner_id = p_salon_owner_id
          AND COALESCE(sa.salon_id, 'default') = COALESCE(NULLIF(p_salon_id, ''), 'default')
          AND LOWER(COALESCE(sa.email, '')) = LOWER(COALESCE(auth.jwt() ->> 'email', ''))
      )
    );
$$;

REVOKE ALL ON FUNCTION public.get_salon_daily_attendance_quotes(UUID, TEXT, DATE) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_salon_daily_attendance_quotes(UUID, TEXT, DATE) TO authenticated;

NOTIFY pgrst, 'reload schema';
