-- Migration: QR Attendance Logs table and RLS policies
-- Date: 2026-12-19

CREATE TABLE IF NOT EXISTS public.attendance_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  salon_owner_id UUID NOT NULL,
  salon_id TEXT NOT NULL DEFAULT 'default',
  employee_id TEXT NOT NULL,
  employee_name TEXT NOT NULL DEFAULT '',
  staff_email TEXT NOT NULL DEFAULT '',
  type TEXT NOT NULL CHECK (type IN ('in', 'out')),
  work_date DATE NOT NULL,
  time_text TEXT NOT NULL,
  qr_token TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_attendance_logs_owner_salon_date
  ON public.attendance_logs (salon_owner_id, salon_id, work_date DESC, created_at DESC);

ALTER TABLE public.attendance_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "attendance_logs_select" ON public.attendance_logs;
CREATE POLICY "attendance_logs_select" ON public.attendance_logs
  FOR SELECT
  USING (
    public.is_admin()
    OR public.is_active_owner(salon_owner_id)
    OR EXISTS (
      SELECT 1
      FROM public.staff_access sa
      WHERE sa.salon_owner_id = attendance_logs.salon_owner_id
        AND COALESCE(sa.salon_id, 'default') = attendance_logs.salon_id
        AND (
          LOWER(COALESCE(sa.email, '')) = LOWER(COALESCE(auth.jwt() ->> 'email', ''))
          OR LOWER(COALESCE(sa.staff_email, '')) = LOWER(COALESCE(auth.jwt() ->> 'email', ''))
        )
    )
  );

DROP POLICY IF EXISTS "attendance_logs_insert" ON public.attendance_logs;
CREATE POLICY "attendance_logs_insert" ON public.attendance_logs
  FOR INSERT
  WITH CHECK (
    public.is_active_owner(salon_owner_id)
    OR EXISTS (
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
  );
