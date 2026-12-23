-- Migration: Switch staff login_code from 10 digits to 10 uppercase letters (A-Z)
-- Keeps legacy 10-digit format readable until rotated to 10 letters.
-- Date: 2026-12-23

-- 1. Update format constraint to allow ^[A-Z]{10}$ (and legacy ^[0-9]{10}$ until rotated)
ALTER TABLE public.staff_access
  DROP CONSTRAINT IF EXISTS staff_access_login_code_format_check;

ALTER TABLE public.staff_access
  ADD CONSTRAINT staff_access_login_code_format_check
  CHECK (login_code IS NULL OR login_code ~ '^[A-Z]{10}$' OR login_code ~ '^[0-9]{10}$');

-- 2. Update RPC: generate_unique_staff_code_10() to generate 10 uppercase letters A-Z
CREATE OR REPLACE FUNCTION public.generate_unique_staff_code_10()
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_alphabet CONSTANT TEXT := 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  v_code TEXT;
  v_tries INT := 0;
  i INT;
BEGIN
  LOOP
    v_tries := v_tries + 1;
    v_code := '';
    FOR i IN 1..10 LOOP
      v_code := v_code || SUBSTR(v_alphabet, 1 + FLOOR(RANDOM() * 26)::INT, 1);
    END LOOP;

    EXIT WHEN NOT EXISTS (
      SELECT 1
      FROM public.staff_access sa
      WHERE UPPER(sa.login_code) = v_code
        AND COALESCE(sa.is_active, TRUE) = TRUE
        AND sa.deleted_at IS NULL
    );

    IF v_tries >= 100 THEN
      RAISE EXCEPTION 'Không thể sinh mã 10 chữ cái duy nhất sau 100 lần thử.';
    END IF;
  END LOOP;

  RETURN v_code;
END;
$$;

GRANT EXECUTE ON FUNCTION public.generate_unique_staff_code_10() TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
