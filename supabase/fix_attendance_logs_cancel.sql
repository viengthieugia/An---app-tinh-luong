-- Fix: Allow owner & staff to cancel today's attendance_logs via SECURITY DEFINER RPC + RLS
-- Self-contained: does not depend on external helper functions like is_active_owner() or is_admin()
-- Run this file in Supabase Dashboard -> SQL Editor

ALTER TABLE public.attendance_logs ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, DELETE ON public.attendance_logs TO authenticated;

DROP POLICY IF EXISTS "attendance_logs_delete" ON public.attendance_logs;
CREATE POLICY "attendance_logs_delete" ON public.attendance_logs
  FOR DELETE
  TO authenticated
  USING (
    auth.uid() = salon_owner_id
    OR EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = auth.uid()
        AND LOWER(COALESCE(p.role, '')) IN ('admin', 'super_admin')
        AND COALESCE(p.is_locked, FALSE) = FALSE
    )
    OR (
      work_date IN (CURRENT_DATE, (NOW() AT TIME ZONE 'Europe/Warsaw')::date)
      AND EXISTS (
        SELECT 1
        FROM public.staff_access sa
        WHERE sa.salon_owner_id = attendance_logs.salon_owner_id
          AND COALESCE(sa.salon_id, 'default') = attendance_logs.salon_id
          AND COALESCE(sa.employee_id, sa.staff_id, '') = attendance_logs.employee_id
          AND (
            LOWER(COALESCE(sa.email, '')) = LOWER(COALESCE(auth.jwt() ->> 'email', ''))
            OR LOWER(COALESCE(sa.staff_email, '')) = LOWER(COALESCE(auth.jwt() ->> 'email', ''))
          )
      )
    )
  );

CREATE OR REPLACE FUNCTION public.cancel_today_attendance_logs(
  p_salon_owner_id UUID,
  p_salon_id TEXT,
  p_employee_id TEXT,
  p_work_date DATE
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_salon_id TEXT := COALESCE(NULLIF(p_salon_id, ''), 'default');
  v_email TEXT := LOWER(COALESCE(auth.jwt() ->> 'email', ''));
  v_allowed BOOLEAN := FALSE;
  v_deleted INTEGER := 0;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Chưa đăng nhập.' USING ERRCODE = '42501';
  END IF;

  IF auth.uid() = p_salon_owner_id THEN
    v_allowed := TRUE;
  ELSE
    SELECT EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = auth.uid()
        AND LOWER(COALESCE(p.role, '')) IN ('admin', 'super_admin')
        AND COALESCE(p.is_locked, FALSE) = FALSE
    ) INTO v_allowed;
  END IF;

  IF NOT v_allowed AND p_work_date IN (CURRENT_DATE, (NOW() AT TIME ZONE 'Europe/Warsaw')::date) THEN
    SELECT EXISTS (
      SELECT 1
      FROM public.staff_access sa
      WHERE sa.salon_owner_id = p_salon_owner_id
        AND COALESCE(sa.salon_id, 'default') = v_salon_id
        AND COALESCE(sa.employee_id, sa.staff_id, '') = p_employee_id
        AND (
          LOWER(COALESCE(sa.email, '')) = v_email
          OR LOWER(COALESCE(sa.staff_email, '')) = v_email
        )
    ) INTO v_allowed;
  END IF;

  IF NOT v_allowed THEN
    RAISE EXCEPTION 'Không có quyền hủy chấm công.' USING ERRCODE = '42501';
  END IF;

  DELETE FROM public.attendance_logs
  WHERE salon_owner_id = p_salon_owner_id
    AND salon_id = v_salon_id
    AND employee_id = p_employee_id
    AND work_date = p_work_date;

  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$$;

REVOKE ALL ON FUNCTION public.cancel_today_attendance_logs(UUID, TEXT, TEXT, DATE) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.cancel_today_attendance_logs(UUID, TEXT, TEXT, DATE) TO authenticated;

NOTIFY pgrst, 'reload schema';
