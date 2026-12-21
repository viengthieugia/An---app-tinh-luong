-- Migration: Staff Manager role, system-wide email uniqueness, Realtime & RLS
-- Date: 2026-12-21

-- 1. Add is_manager and role columns to public.staff_access
ALTER TABLE public.staff_access
  ADD COLUMN IF NOT EXISTS is_manager BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'staff';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'staff_access_role_check'
  ) THEN
    ALTER TABLE public.staff_access
      ADD CONSTRAINT staff_access_role_check CHECK (role IN ('staff', 'manager'));
  END IF;
END $$;

UPDATE public.staff_access
SET role = CASE WHEN is_manager THEN 'manager' ELSE 'staff' END
WHERE role IS DISTINCT FROM (CASE WHEN is_manager THEN 'manager' ELSE 'staff' END);

-- 2. Enable Realtime on public.staff_access so manager grant/revoke syncs immediately
ALTER TABLE public.staff_access REPLICA IDENTITY FULL;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.staff_access;
EXCEPTION
  WHEN duplicate_object THEN NULL;
  WHEN undefined_object THEN NULL;
END $$;

-- 3. System-wide email uniqueness for staff_access (case-insensitive)
CREATE UNIQUE INDEX IF NOT EXISTS idx_staff_access_email_lower_unique
  ON public.staff_access (LOWER(TRIM(email)))
  WHERE email IS NOT NULL AND TRIM(email) <> '';

CREATE OR REPLACE FUNCTION public.prevent_duplicate_owner_or_staff_email()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email TEXT := LOWER(TRIM(COALESCE(NEW.email, NEW.staff_email, '')));
BEGIN
  IF v_email = '' THEN
    RETURN NEW;
  END IF;

  NEW.email := v_email;
  IF NEW.staff_email IS NOT NULL AND TRIM(NEW.staff_email) <> '' THEN
    NEW.staff_email := LOWER(TRIM(NEW.staff_email));
  END IF;
  NEW.role := CASE WHEN COALESCE(NEW.is_manager, FALSE) THEN 'manager' ELSE 'staff' END;

  -- Block if email belongs to an owner/admin in profiles
  IF EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE LOWER(TRIM(COALESCE(p.email, ''))) = v_email
      AND (
        p.id = NEW.salon_owner_id
        OR p.is_approved = TRUE
        OR LOWER(COALESCE(p.role, '')) IN ('admin', 'super_admin')
      )
  ) THEN
    RAISE EXCEPTION 'Email này đã được sử dụng cho tài khoản Chủ salon/Admin.' USING ERRCODE = '23505';
  END IF;

  -- Block if email is already assigned to another staff_access row
  IF EXISTS (
    SELECT 1
    FROM public.staff_access sa
    WHERE sa.id IS DISTINCT FROM NEW.id
      AND (
        LOWER(TRIM(COALESCE(sa.email, ''))) = v_email
        OR LOWER(TRIM(COALESCE(sa.staff_email, ''))) = v_email
      )
  ) THEN
    RAISE EXCEPTION 'Email này đã được sử dụng cho tài khoản nhân viên khác.' USING ERRCODE = '23505';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_staff_access_prevent_owner_or_staff_dup ON public.staff_access;
CREATE TRIGGER trg_staff_access_prevent_owner_or_staff_dup
  BEFORE INSERT OR UPDATE ON public.staff_access
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_duplicate_owner_or_staff_email();

-- 4. RPC to check email availability before provisioning
CREATE OR REPLACE FUNCTION public.check_email_available_for_staff(
  p_email TEXT,
  p_salon_owner_id UUID DEFAULT NULL,
  p_salon_id TEXT DEFAULT NULL,
  p_employee_id TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email TEXT := LOWER(TRIM(COALESCE(p_email, '')));
  v_salon_id TEXT := COALESCE(NULLIF(TRIM(p_salon_id), ''), 'default');
  v_emp_id TEXT := TRIM(COALESCE(p_employee_id, ''));
BEGIN
  IF v_email = '' OR POSITION('@' IN v_email) = 0 THEN
    RETURN jsonb_build_object('available', FALSE, 'reason', 'Email không hợp lệ.');
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE LOWER(TRIM(COALESCE(p.email, ''))) = v_email
      AND (
        p.is_approved = TRUE
        OR LOWER(COALESCE(p.role, '')) IN ('admin', 'super_admin')
        OR (p_salon_owner_id IS NOT NULL AND p.id = p_salon_owner_id)
      )
  ) THEN
    RETURN jsonb_build_object('available', FALSE, 'reason', 'Email này đã được sử dụng cho tài khoản khác.');
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.staff_access sa
    WHERE (
      LOWER(TRIM(COALESCE(sa.email, ''))) = v_email
      OR LOWER(TRIM(COALESCE(sa.staff_email, ''))) = v_email
    )
    AND NOT (
      p_salon_owner_id IS NOT NULL
      AND sa.salon_owner_id = p_salon_owner_id
      AND COALESCE(NULLIF(TRIM(sa.salon_id), ''), 'default') = v_salon_id
      AND COALESCE(sa.employee_id, sa.staff_id, '') = v_emp_id
    )
  ) THEN
    RETURN jsonb_build_object('available', FALSE, 'reason', 'Email này đã được sử dụng cho tài khoản khác.');
  END IF;

  RETURN jsonb_build_object('available', TRUE, 'reason', '');
END;
$$;

REVOKE ALL ON FUNCTION public.check_email_available_for_staff(TEXT, UUID, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.check_email_available_for_staff(TEXT, UUID, TEXT, TEXT) TO authenticated;

-- 5. RLS protection on daily_records for Manager (today only, scoped to salon_owner_id + salon_id)
DROP POLICY IF EXISTS "daily_records_manager_today_select" ON public.daily_records;
CREATE POLICY "daily_records_manager_today_select" ON public.daily_records
  FOR SELECT
  TO authenticated
  USING (
    work_date IN (CURRENT_DATE, (NOW() AT TIME ZONE 'Europe/Warsaw')::date)
    AND EXISTS (
      SELECT 1
      FROM public.staff_access sa
      WHERE sa.salon_owner_id = daily_records.user_id
        AND COALESCE(sa.salon_id, 'default') = COALESCE(daily_records.salon_id, 'default')
        AND COALESCE(sa.is_manager, FALSE) = TRUE
        AND (
          LOWER(COALESCE(sa.email, '')) = LOWER(COALESCE(auth.jwt() ->> 'email', ''))
          OR LOWER(COALESCE(sa.staff_email, '')) = LOWER(COALESCE(auth.jwt() ->> 'email', ''))
        )
    )
  );

DROP POLICY IF EXISTS "daily_records_manager_today_write" ON public.daily_records;
CREATE POLICY "daily_records_manager_today_write" ON public.daily_records
  FOR ALL
  TO authenticated
  USING (
    work_date IN (CURRENT_DATE, (NOW() AT TIME ZONE 'Europe/Warsaw')::date)
    AND EXISTS (
      SELECT 1
      FROM public.staff_access sa
      WHERE sa.salon_owner_id = daily_records.user_id
        AND COALESCE(sa.salon_id, 'default') = COALESCE(daily_records.salon_id, 'default')
        AND COALESCE(sa.is_manager, FALSE) = TRUE
        AND (
          LOWER(COALESCE(sa.email, '')) = LOWER(COALESCE(auth.jwt() ->> 'email', ''))
          OR LOWER(COALESCE(sa.staff_email, '')) = LOWER(COALESCE(auth.jwt() ->> 'email', ''))
        )
    )
  )
  WITH CHECK (
    work_date IN (CURRENT_DATE, (NOW() AT TIME ZONE 'Europe/Warsaw')::date)
    AND EXISTS (
      SELECT 1
      FROM public.staff_access sa
      WHERE sa.salon_owner_id = daily_records.user_id
        AND COALESCE(sa.salon_id, 'default') = COALESCE(daily_records.salon_id, 'default')
        AND COALESCE(sa.is_manager, FALSE) = TRUE
        AND (
          LOWER(COALESCE(sa.email, '')) = LOWER(COALESCE(auth.jwt() ->> 'email', ''))
          OR LOWER(COALESCE(sa.staff_email, '')) = LOWER(COALESCE(auth.jwt() ->> 'email', ''))
        )
    )
  );

NOTIFY pgrst, 'reload schema';
