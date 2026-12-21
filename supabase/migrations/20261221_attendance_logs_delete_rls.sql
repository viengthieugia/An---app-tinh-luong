-- Migration: Grant DELETE privilege & RLS policy on attendance_logs
-- Date: 2026-12-21

GRANT SELECT, INSERT, DELETE ON public.attendance_logs TO authenticated;

DROP POLICY IF EXISTS "attendance_logs_delete" ON public.attendance_logs;
CREATE POLICY "attendance_logs_delete" ON public.attendance_logs
  FOR DELETE
  TO authenticated
  USING (
    public.is_admin()
    OR public.is_active_owner(salon_owner_id)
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

NOTIFY pgrst, 'reload schema';
