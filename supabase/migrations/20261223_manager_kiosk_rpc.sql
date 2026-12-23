-- Migration: Secure Kiosk status & PIN verification RPCs for Manager (never exposes kiosk_pin or recovery code)
-- Date: 2026-12-23

CREATE OR REPLACE FUNCTION public.get_manager_kiosk_status()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email TEXT := LOWER(TRIM(COALESCE(auth.jwt() ->> 'email', '')));
  v_owner_id UUID;
  v_salon_id TEXT;
  v_is_mgr BOOLEAN := FALSE;
  v_pin TEXT := '';
BEGIN
  IF auth.uid() IS NULL OR v_email = '' THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '42501';
  END IF;

  SELECT
    sa.salon_owner_id,
    COALESCE(NULLIF(TRIM(sa.salon_id), ''), 'default'),
    (COALESCE(sa.is_manager, FALSE) = TRUE OR LOWER(COALESCE(sa.role, '')) = 'manager')
  INTO v_owner_id, v_salon_id, v_is_mgr
  FROM public.staff_access sa
  WHERE LOWER(TRIM(COALESCE(sa.email, ''))) = v_email
     OR LOWER(TRIM(COALESCE(sa.staff_email, ''))) = v_email
  LIMIT 1;

  IF v_owner_id IS NULL OR NOT v_is_mgr THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Không có quyền Quản lý.');
  END IF;

  SELECT TRIM(COALESCE(us.data -> 'settings' ->> 'kiosk_pin', ''))
  INTO v_pin
  FROM public.user_settings us
  WHERE us.user_id = v_owner_id
    AND COALESCE(NULLIF(TRIM(us.salon_id), ''), 'default') = v_salon_id
  ORDER BY us.updated_at DESC NULLS LAST
  LIMIT 1;

  RETURN jsonb_build_object(
    'ok', TRUE,
    'has_pin', (v_pin ~ '^[0-9]{6}$')
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_manager_kiosk_status() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_manager_kiosk_status() TO authenticated;

CREATE OR REPLACE FUNCTION public.verify_manager_kiosk_pin(
  p_pin TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email TEXT := LOWER(TRIM(COALESCE(auth.jwt() ->> 'email', '')));
  v_owner_id UUID;
  v_salon_id TEXT;
  v_is_mgr BOOLEAN := FALSE;
  v_pin TEXT := '';
  v_entered TEXT := TRIM(COALESCE(p_pin, ''));
BEGIN
  IF auth.uid() IS NULL OR v_email = '' THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '42501';
  END IF;

  SELECT
    sa.salon_owner_id,
    COALESCE(NULLIF(TRIM(sa.salon_id), ''), 'default'),
    (COALESCE(sa.is_manager, FALSE) = TRUE OR LOWER(COALESCE(sa.role, '')) = 'manager')
  INTO v_owner_id, v_salon_id, v_is_mgr
  FROM public.staff_access sa
  WHERE LOWER(TRIM(COALESCE(sa.email, ''))) = v_email
     OR LOWER(TRIM(COALESCE(sa.staff_email, ''))) = v_email
  LIMIT 1;

  IF v_owner_id IS NULL OR NOT v_is_mgr THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Không có quyền Quản lý.');
  END IF;

  IF v_entered !~ '^[0-9]{6}$' THEN
    RETURN jsonb_build_object('ok', TRUE, 'valid', FALSE);
  END IF;

  SELECT TRIM(COALESCE(us.data -> 'settings' ->> 'kiosk_pin', ''))
  INTO v_pin
  FROM public.user_settings us
  WHERE us.user_id = v_owner_id
    AND COALESCE(NULLIF(TRIM(us.salon_id), ''), 'default') = v_salon_id
  ORDER BY us.updated_at DESC NULLS LAST
  LIMIT 1;

  RETURN jsonb_build_object(
    'ok', TRUE,
    'valid', (v_pin ~ '^[0-9]{6}$' AND v_entered = v_pin)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.verify_manager_kiosk_pin(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.verify_manager_kiosk_pin(TEXT) TO authenticated;

NOTIFY pgrst, 'reload schema';
