-- Migration: 10-digit single login_code for staff_access (backward compatible with legacy email)
-- Date: 2026-12-21

-- 1. Add login_code, is_active, deleted_at columns to public.staff_access
ALTER TABLE public.staff_access
  ADD COLUMN IF NOT EXISTS login_code TEXT,
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

-- Enforce exact 10-digit format when login_code is set
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'staff_access_login_code_format_check'
  ) THEN
    ALTER TABLE public.staff_access
      ADD CONSTRAINT staff_access_login_code_format_check
      CHECK (login_code IS NULL OR login_code ~ '^[0-9]{10}$');
  END IF;
END $$;

-- 2. Partial Unique Index on active, non-deleted login_code
CREATE UNIQUE INDEX IF NOT EXISTS idx_staff_access_login_code_active_unique
  ON public.staff_access (login_code)
  WHERE login_code IS NOT NULL AND is_active = TRUE AND deleted_at IS NULL;

-- 3. RPC: generate_unique_staff_code_10()
CREATE OR REPLACE FUNCTION public.generate_unique_staff_code_10()
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_code TEXT;
  v_tries INT := 0;
BEGIN
  LOOP
    v_tries := v_tries + 1;
    v_code := LPAD((FLOOR(RANDOM() * 10000000000))::BIGINT::TEXT, 10, '0');

    EXIT WHEN NOT EXISTS (
      SELECT 1
      FROM public.staff_access sa
      WHERE sa.login_code = v_code
        AND COALESCE(sa.is_active, TRUE) = TRUE
        AND sa.deleted_at IS NULL
    );

    IF v_tries >= 100 THEN
      RAISE EXCEPTION 'Không thể sinh mã 10 số duy nhất sau 100 lần thử.';
    END IF;
  END LOOP;

  RETURN v_code;
END;
$$;

GRANT EXECUTE ON FUNCTION public.generate_unique_staff_code_10() TO authenticated, service_role;

-- 4. Backfill existing staff_access rows (keep id, employee_id, email, and all payroll/attendance data intact)
DO $$
DECLARE
  r RECORD;
  v_new_code TEXT;
BEGIN
  FOR r IN
    SELECT id
    FROM public.staff_access
    WHERE (login_code IS NULL OR login_code !~ '^[0-9]{10}$')
      AND COALESCE(is_active, TRUE) = TRUE
      AND deleted_at IS NULL
  LOOP
    v_new_code := public.generate_unique_staff_code_10();
    UPDATE public.staff_access
    SET
      login_code = v_new_code,
      updated_at = NOW()
    WHERE id = r.id;
  END LOOP;
END $$;
