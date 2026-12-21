-- Migration: Allow Manager to read full salon employees & today/month snapshot within their assigned salon_id
-- Date: 2026-12-21

-- 1. RLS on user_settings so Manager can SELECT settings/employees of their assigned salon only
DROP POLICY IF EXISTS "user_settings_manager_select" ON public.user_settings;
CREATE POLICY "user_settings_manager_select" ON public.user_settings
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.staff_access sa
      WHERE sa.salon_owner_id = user_settings.user_id
        AND COALESCE(NULLIF(TRIM(sa.salon_id), ''), 'default') = COALESCE(NULLIF(TRIM(user_settings.salon_id), ''), 'default')
        AND COALESCE(sa.is_manager, FALSE) = TRUE
        AND (
          LOWER(COALESCE(sa.email, '')) = LOWER(COALESCE(auth.jwt() ->> 'email', ''))
          OR LOWER(COALESCE(sa.staff_email, '')) = LOWER(COALESCE(auth.jwt() ->> 'email', ''))
        )
    )
  );

-- 2. SECURITY DEFINER RPC returning safe Manager snapshot (all employees of assigned salon + today record + month revenue entries)
CREATE OR REPLACE FUNCTION public.get_manager_salon_snapshot(
  p_today DATE DEFAULT CURRENT_DATE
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
  v_settings JSONB := NULL;
  v_today_data JSONB := NULL;
  v_month_start DATE := date_trunc('month', COALESCE(p_today, CURRENT_DATE))::date;
  v_month_end DATE := (date_trunc('month', COALESCE(p_today, CURRENT_DATE)) + INTERVAL '1 month - 1 day')::date;
  v_month_entries JSONB := '[]'::jsonb;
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

  SELECT COALESCE(us.data, us.settings_data, us.settings, us.payload)
  INTO v_settings
  FROM public.user_settings us
  WHERE us.user_id = v_owner_id
    AND COALESCE(NULLIF(TRIM(us.salon_id), ''), 'default') = v_salon_id
  ORDER BY us.updated_at DESC NULLS LAST
  LIMIT 1;

  SELECT COALESCE(dr.data, dr.record_data, dr.payload)
  INTO v_today_data
  FROM public.daily_records dr
  WHERE dr.user_id = v_owner_id
    AND COALESCE(NULLIF(TRIM(dr.salon_id), ''), 'default') = v_salon_id
    AND dr.work_date = COALESCE(p_today, CURRENT_DATE)
  LIMIT 1;

  SELECT COALESCE(
    jsonb_agg(entry_item),
    '[]'::jsonb
  )
  INTO v_month_entries
  FROM public.daily_records dr,
       LATERAL jsonb_array_elements(
         COALESCE(COALESCE(dr.data, dr.record_data, dr.payload) -> 'dailyEntries', '[]'::jsonb)
       ) AS entry_item
  WHERE dr.user_id = v_owner_id
    AND COALESCE(NULLIF(TRIM(dr.salon_id), ''), 'default') = v_salon_id
    AND dr.work_date BETWEEN v_month_start AND v_month_end;

  RETURN jsonb_build_object(
    'ok', TRUE,
    'salon_id', v_salon_id,
    'settings', v_settings,
    'today_data', v_today_data,
    'month_entries', v_month_entries
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_manager_salon_snapshot(DATE) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_manager_salon_snapshot(DATE) TO authenticated;

-- 3. SECURITY DEFINER RPC for Manager to save ONLY today's daily_records (preserving salon finance)
CREATE OR REPLACE FUNCTION public.save_manager_today_daily(
  p_work_date DATE,
  p_payload JSONB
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
  v_existing JSONB := '{}'::jsonb;
  v_next JSONB;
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

  IF p_work_date IS NULL OR p_work_date NOT IN (CURRENT_DATE, (NOW() AT TIME ZONE 'Europe/Warsaw')::date) THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Quản lý chỉ được chỉnh sửa dữ liệu trong ngày hiện tại.');
  END IF;

  SELECT COALESCE(dr.data, dr.record_data, dr.payload, '{}'::jsonb)
  INTO v_existing
  FROM public.daily_records dr
  WHERE dr.user_id = v_owner_id
    AND COALESCE(NULLIF(TRIM(dr.salon_id), ''), 'default') = v_salon_id
    AND dr.work_date = p_work_date
  LIMIT 1;

  v_existing := COALESCE(v_existing, '{}'::jsonb);
  v_next := v_existing || jsonb_build_object(
    'dailyEntries', COALESCE(p_payload -> 'dailyEntries', v_existing -> 'dailyEntries', '[]'::jsonb),
    'staffDayEntries', COALESCE(p_payload -> 'staffDayEntries', v_existing -> 'staffDayEntries', '[]'::jsonb),
    'bonuses', COALESCE(p_payload -> 'bonuses', v_existing -> 'bonuses', '[]'::jsonb),
    'penalties', COALESCE(p_payload -> 'penalties', v_existing -> 'penalties', '[]'::jsonb),
    'advances', COALESCE(p_payload -> 'advances', v_existing -> 'advances', '[]'::jsonb),
    'zus', COALESCE(p_payload -> 'zus', v_existing -> 'zus', '[]'::jsonb),
    'ratings', COALESCE(p_payload -> 'ratings', v_existing -> 'ratings', '[]'::jsonb),
    'isSalonClosed', COALESCE(p_payload -> 'isSalonClosed', v_existing -> 'isSalonClosed', 'false'::jsonb),
    'salonClosedOverrides', COALESCE(p_payload -> 'salonClosedOverrides', v_existing -> 'salonClosedOverrides', 'null'::jsonb)
  );

  INSERT INTO public.daily_records (user_id, salon_id, work_date, data, updated_at)
  VALUES (v_owner_id, v_salon_id, p_work_date, v_next, NOW())
  ON CONFLICT (user_id, salon_id, work_date)
  DO UPDATE SET
    data = EXCLUDED.data,
    updated_at = NOW();

  RETURN jsonb_build_object('ok', TRUE, 'work_date', p_work_date);
END;
$$;

REVOKE ALL ON FUNCTION public.save_manager_today_daily(DATE, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.save_manager_today_daily(DATE, JSONB) TO authenticated;

NOTIFY pgrst, 'reload schema';
