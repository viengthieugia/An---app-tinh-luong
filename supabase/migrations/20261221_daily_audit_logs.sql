-- Migration: Daily Audit Logs table & RLS for "Xem lịch sử" in Ghi sổ
-- Date: 2026-12-21

CREATE TABLE IF NOT EXISTS public.daily_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id UUID NOT NULL,
  salon_id TEXT NOT NULL DEFAULT 'default',
  work_date DATE NOT NULL,
  actor_role TEXT NOT NULL DEFAULT 'owner',
  actor_email TEXT NOT NULL DEFAULT '',
  actor_name TEXT NOT NULL DEFAULT '',
  action_type TEXT NOT NULL DEFAULT '',
  summary_text TEXT NOT NULL DEFAULT '',
  summary_json JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_daily_audit_logs_lookup
  ON public.daily_audit_logs (owner_user_id, salon_id, work_date, created_at DESC);

ALTER TABLE public.daily_audit_logs ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT ON public.daily_audit_logs TO authenticated;

-- Only Salon Owner or Admin/Super Admin can SELECT audit logs (Managers/Staff cannot read past days' logs)
DROP POLICY IF EXISTS "daily_audit_logs_select" ON public.daily_audit_logs;
CREATE POLICY "daily_audit_logs_select" ON public.daily_audit_logs
  FOR SELECT
  TO authenticated
  USING (
    auth.uid() = owner_user_id
    OR EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = auth.uid()
        AND LOWER(COALESCE(p.role, '')) IN ('admin', 'super_admin')
        AND COALESCE(p.is_locked, FALSE) = FALSE
    )
  );

-- Owner, Admin, or authenticated staff/manager of that salon can INSERT audit logs
DROP POLICY IF EXISTS "daily_audit_logs_insert" ON public.daily_audit_logs;
CREATE POLICY "daily_audit_logs_insert" ON public.daily_audit_logs
  FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = owner_user_id
    OR EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = auth.uid()
        AND LOWER(COALESCE(p.role, '')) IN ('admin', 'super_admin')
        AND COALESCE(p.is_locked, FALSE) = FALSE
    )
    OR EXISTS (
      SELECT 1
      FROM public.staff_access sa
      WHERE sa.salon_owner_id = daily_audit_logs.owner_user_id
        AND COALESCE(NULLIF(TRIM(sa.salon_id), ''), 'default') = COALESCE(NULLIF(TRIM(daily_audit_logs.salon_id), ''), 'default')
        AND (
          LOWER(COALESCE(sa.email, '')) = LOWER(COALESCE(auth.jwt() ->> 'email', ''))
          OR LOWER(COALESCE(sa.staff_email, '')) = LOWER(COALESCE(auth.jwt() ->> 'email', ''))
        )
    )
  );

NOTIFY pgrst, 'reload schema';
