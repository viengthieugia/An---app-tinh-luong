-- Migration: Harden Manager data isolation (strip sensitive fields on server, drop direct user_settings SELECT)
--            Add 7-day staffDayEntries to manager snapshot, server-side closedPeriods lock check, and undo_manager_staff_close_day RPC
-- Date: 2026-12-23

-- 1. Remove direct SELECT policy on user_settings for Managers so sensitive fields cannot be queried via PostgREST/Realtime
DROP POLICY IF EXISTS "user_settings_manager_select" ON public.user_settings;

-- 2. Harden get_manager_salon_snapshot: strip sensitive data on server + include last 7 days staffDayEntries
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
  v_emp_id TEXT := '';
  v_is_mgr BOOLEAN := FALSE;
  v_today_date DATE := COALESCE(p_today, (NOW() AT TIME ZONE 'Europe/Warsaw')::date, CURRENT_DATE);
  v_settings JSONB := NULL;
  v_sanitized_employees JSONB := '[]'::jsonb;
  v_today_data JSONB := NULL;
  v_month_start DATE := date_trunc('month', v_today_date)::date;
  v_month_end DATE := (date_trunc('month', v_today_date) + INTERVAL '1 month - 1 day')::date;
  v_month_entries JSONB := '[]'::jsonb;
  v_recent_staff_day_entries JSONB := '[]'::jsonb;
BEGIN
  IF auth.uid() IS NULL OR v_email = '' THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '42501';
  END IF;

  SELECT
    sa.salon_owner_id,
    COALESCE(NULLIF(TRIM(sa.salon_id), ''), 'default'),
    COALESCE(NULLIF(TRIM(sa.employee_id), ''), NULLIF(TRIM(sa.staff_id), ''), ''),
    (COALESCE(sa.is_manager, FALSE) = TRUE OR LOWER(COALESCE(sa.role, '')) = 'manager')
  INTO v_owner_id, v_salon_id, v_emp_id, v_is_mgr
  FROM public.staff_access sa
  WHERE LOWER(TRIM(COALESCE(sa.email, ''))) = v_email
     OR LOWER(TRIM(COALESCE(sa.staff_email, ''))) = v_email
  LIMIT 1;

  IF v_owner_id IS NULL OR NOT v_is_mgr THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Không có quyền Quản lý.');
  END IF;

  SELECT us.data
  INTO v_settings
  FROM public.user_settings us
  WHERE us.user_id = v_owner_id
    AND COALESCE(NULLIF(TRIM(us.salon_id), ''), 'default') = v_salon_id
  ORDER BY us.updated_at DESC NULLS LAST
  LIMIT 1;

  IF v_settings IS NOT NULL AND jsonb_typeof(v_settings) = 'object' THEN
    -- Strip sensitive top-level salon finance & locked period snapshots
    v_settings := v_settings - 'salonExpenses' - 'closedPeriods' - 'periodSupports';

    -- Strip sensitive settings keys (kiosk PIN, recovery codes, AI API key)
    IF (v_settings ? 'settings') AND jsonb_typeof(v_settings -> 'settings') = 'object' THEN
      v_settings := jsonb_set(
        v_settings,
        ARRAY['settings'],
        (v_settings -> 'settings') - 'kiosk_pin' - 'kiosk_pin_reset' - 'kiosk_recovery_code' - 'geminiApiKey',
        TRUE
      );
    END IF;

    -- Strip sensitive employee fields (baseSalary, phone, email, etc.) for other employees
    IF (v_settings ? 'employees') AND jsonb_typeof(v_settings -> 'employees') = 'array' THEN
      SELECT COALESCE(
        jsonb_agg(
          CASE
            WHEN v_emp_id <> '' AND COALESCE(emp ->> 'id', '') = v_emp_id THEN emp
            ELSE jsonb_strip_nulls(
              jsonb_build_object(
                'id', emp -> 'id',
                'name', emp -> 'name',
                'isHidden', emp -> 'isHidden',
                'periodStart', emp -> 'periodStart',
                'periodEnd', emp -> 'periodEnd',
                'createdAt', emp -> 'createdAt',
                'updatedAt', emp -> 'updatedAt',
                'mascot', emp -> 'mascot',
                'avatar', emp -> 'avatar'
              )
            )
          END
        ),
        '[]'::jsonb
      )
      INTO v_sanitized_employees
      FROM jsonb_array_elements(v_settings -> 'employees') AS emp;

      v_settings := jsonb_set(v_settings, ARRAY['employees'], v_sanitized_employees, TRUE);
    END IF;
  END IF;

  SELECT dr.data
  INTO v_today_data
  FROM public.daily_records dr
  WHERE dr.user_id = v_owner_id
    AND COALESCE(NULLIF(TRIM(dr.salon_id), ''), 'default') = v_salon_id
    AND dr.work_date = v_today_date
  LIMIT 1;

  SELECT COALESCE(
    jsonb_agg(entry_item),
    '[]'::jsonb
  )
  INTO v_month_entries
  FROM public.daily_records dr,
       LATERAL jsonb_array_elements(
         COALESCE(dr.data -> 'dailyEntries', '[]'::jsonb)
       ) AS entry_item
  WHERE dr.user_id = v_owner_id
    AND COALESCE(NULLIF(TRIM(dr.salon_id), ''), 'default') = v_salon_id
    AND dr.work_date BETWEEN v_month_start AND v_month_end;

  SELECT COALESCE(
    jsonb_agg(staff_day_item),
    '[]'::jsonb
  )
  INTO v_recent_staff_day_entries
  FROM public.daily_records dr,
       LATERAL jsonb_array_elements(
         COALESCE(dr.data -> 'staffDayEntries', '[]'::jsonb)
       ) AS staff_day_item
  WHERE dr.user_id = v_owner_id
    AND COALESCE(NULLIF(TRIM(dr.salon_id), ''), 'default') = v_salon_id
    AND dr.work_date BETWEEN (v_today_date - INTERVAL '6 days')::date AND v_today_date;

  RETURN jsonb_build_object(
    'ok', TRUE,
    'salon_id', v_salon_id,
    'settings', v_settings,
    'today_data', v_today_data,
    'month_entries', v_month_entries,
    'recent_staff_day_entries', v_recent_staff_day_entries
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_manager_salon_snapshot(DATE) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_manager_salon_snapshot(DATE) TO authenticated;

-- 3. Update save_manager_today_daily to enforce server-side closedPeriods lock check
CREATE OR REPLACE FUNCTION public.save_manager_today_daily(
  p_work_date DATE,
  p_payload JSONB,
  p_affected_employee_ids JSONB DEFAULT NULL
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
  v_affected_ids TEXT[];
  v_arr_key TEXT;
  v_arr_keys TEXT[] := ARRAY['dailyEntries', 'staffDayEntries', 'bonuses', 'penalties', 'advances', 'zus', 'ratings'];
  v_merged_arr JSONB;
  v_closed_periods JSONB := '[]'::jsonb;
  v_work_date_str TEXT;
  v_has_locked_period BOOLEAN := FALSE;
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

  v_work_date_str := to_char(p_work_date, 'YYYY-MM-DD');

  IF p_affected_employee_ids IS NOT NULL AND jsonb_typeof(p_affected_employee_ids) = 'array' AND jsonb_array_length(p_affected_employee_ids) > 0 THEN
    SELECT ARRAY_AGG(DISTINCT val)
    INTO v_affected_ids
    FROM jsonb_array_elements_text(p_affected_employee_ids) AS val
    WHERE NULLIF(TRIM(val), '') IS NOT NULL;
  END IF;

  SELECT COALESCE(us.data -> 'closedPeriods', '[]'::jsonb)
  INTO v_closed_periods
  FROM public.user_settings us
  WHERE us.user_id = v_owner_id
    AND COALESCE(NULLIF(TRIM(us.salon_id), ''), 'default') = v_salon_id
  ORDER BY us.updated_at DESC NULLS LAST
  LIMIT 1;

  IF v_affected_ids IS NOT NULL AND array_length(v_affected_ids, 1) > 0 AND jsonb_typeof(v_closed_periods) = 'array' THEN
    SELECT EXISTS (
      SELECT 1
      FROM jsonb_array_elements(v_closed_periods) AS cp
      WHERE COALESCE(cp ->> 'employeeId', '') = ANY(v_affected_ids)
        AND COALESCE(cp ->> 'status', '') IN ('locked', 'paid')
        AND v_work_date_str >= COALESCE(cp ->> 'startDate', '')
        AND v_work_date_str <= COALESCE(cp ->> 'endDate', '')
    )
    INTO v_has_locked_period;

    IF v_has_locked_period THEN
      RETURN jsonb_build_object('ok', FALSE, 'error', 'Ngày này nằm trong kỳ lương đã chốt của nhân viên, không thể lưu hoặc ghi đè.');
    END IF;
  END IF;

  SELECT COALESCE(dr.data, '{}'::jsonb)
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
    'salonClosedOverrides', COALESCE(p_payload -> 'salonClosedOverrides', v_existing -> 'salonClosedOverrides', 'null'::jsonb),
    'salonDailyFinance', COALESCE(p_payload -> 'salonDailyFinance', v_existing -> 'salonDailyFinance', 'null'::jsonb),
    'salonDailyExpenses', COALESCE(p_payload -> 'salonDailyExpenses', v_existing -> 'salonDailyExpenses', 'null'::jsonb),
    'salonDayNote', COALESCE(p_payload -> 'salonDayNote', v_existing -> 'salonDayNote', 'null'::jsonb)
  );

  IF v_affected_ids IS NOT NULL AND array_length(v_affected_ids, 1) > 0 THEN
    FOREACH v_arr_key IN ARRAY v_arr_keys LOOP
      SELECT COALESCE(jsonb_agg(item), '[]'::jsonb)
      INTO v_merged_arr
      FROM (
        SELECT elem AS item
        FROM jsonb_array_elements(COALESCE(v_existing -> v_arr_key, '[]'::jsonb)) AS elem
        WHERE COALESCE(elem ->> 'employeeId', '') <> ALL(v_affected_ids)
        UNION ALL
        SELECT elem AS item
        FROM jsonb_array_elements(COALESCE(p_payload -> v_arr_key, '[]'::jsonb)) AS elem
        WHERE COALESCE(elem ->> 'employeeId', '') = ANY(v_affected_ids)
      ) AS combined;
      v_next := jsonb_set(v_next, ARRAY[v_arr_key], COALESCE(v_merged_arr, '[]'::jsonb), TRUE);
    END LOOP;
  END IF;

  INSERT INTO public.daily_records (user_id, salon_id, work_date, data, updated_at)
  VALUES (v_owner_id, v_salon_id, p_work_date, v_next, NOW())
  ON CONFLICT (user_id, salon_id, work_date)
  DO UPDATE SET
    data = EXCLUDED.data,
    updated_at = NOW();

  RETURN jsonb_build_object('ok', TRUE, 'work_date', p_work_date, 'data', v_next);
END;
$$;

REVOKE ALL ON FUNCTION public.save_manager_today_daily(DATE, JSONB, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.save_manager_today_daily(DATE, JSONB, JSONB) TO authenticated;

-- 4. RPC for Manager to undo staff daily close within the last 7 days (with closedPeriods lock check)
CREATE OR REPLACE FUNCTION public.undo_manager_staff_close_day(
  p_employee_id TEXT,
  p_work_date DATE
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
  v_today_warsaw DATE := (NOW() AT TIME ZONE 'Europe/Warsaw')::date;
  v_emp_id TEXT := TRIM(COALESCE(p_employee_id, ''));
  v_work_date_str TEXT;
  v_closed_periods JSONB := '[]'::jsonb;
  v_has_locked_period BOOLEAN := FALSE;
  v_existing JSONB := '{}'::jsonb;
  v_staff_arr JSONB := '[]'::jsonb;
  v_next_staff_arr JSONB := '[]'::jsonb;
  v_found BOOLEAN := FALSE;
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

  IF v_emp_id = '' OR p_work_date IS NULL THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Thiếu thông tin nhân viên hoặc ngày cần hoàn tác.');
  END IF;

  IF NOT (
    (p_work_date BETWEEN (v_today_warsaw - INTERVAL '6 days')::date AND v_today_warsaw)
    OR (p_work_date BETWEEN (CURRENT_DATE - INTERVAL '6 days')::date AND CURRENT_DATE)
  ) THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Quản lý chỉ được hoàn tác chốt sổ trong phạm vi 7 ngày gần nhất.');
  END IF;

  v_work_date_str := to_char(p_work_date, 'YYYY-MM-DD');

  SELECT COALESCE(us.data -> 'closedPeriods', '[]'::jsonb)
  INTO v_closed_periods
  FROM public.user_settings us
  WHERE us.user_id = v_owner_id
    AND COALESCE(NULLIF(TRIM(us.salon_id), ''), 'default') = v_salon_id
  ORDER BY us.updated_at DESC NULLS LAST
  LIMIT 1;

  IF jsonb_typeof(v_closed_periods) = 'array' THEN
    SELECT EXISTS (
      SELECT 1
      FROM jsonb_array_elements(v_closed_periods) AS cp
      WHERE COALESCE(cp ->> 'employeeId', '') = v_emp_id
        AND COALESCE(cp ->> 'status', '') IN ('locked', 'paid')
        AND v_work_date_str >= COALESCE(cp ->> 'startDate', '')
        AND v_work_date_str <= COALESCE(cp ->> 'endDate', '')
    )
    INTO v_has_locked_period;

    IF v_has_locked_period THEN
      RETURN jsonb_build_object('ok', FALSE, 'error', 'Ngày này nằm trong kỳ lương đã chốt của nhân viên, không thể hoàn tác.');
    END IF;
  END IF;

  SELECT COALESCE(dr.data, '{}'::jsonb)
  INTO v_existing
  FROM public.daily_records dr
  WHERE dr.user_id = v_owner_id
    AND COALESCE(NULLIF(TRIM(dr.salon_id), ''), 'default') = v_salon_id
    AND dr.work_date = p_work_date
  LIMIT 1;

  v_staff_arr := COALESCE(v_existing -> 'staffDayEntries', '[]'::jsonb);
  IF jsonb_typeof(v_staff_arr) <> 'array' THEN
    v_staff_arr := '[]'::jsonb;
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM jsonb_array_elements(v_staff_arr) AS elem
    WHERE COALESCE(elem ->> 'employeeId', '') = v_emp_id
  )
  INTO v_found;

  IF NOT v_found THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Không tìm thấy bản ghi chốt sổ của nhân viên trong ngày này.');
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      CASE
        WHEN COALESCE(elem ->> 'employeeId', '') = v_emp_id THEN
          elem || jsonb_build_object(
            'isClosed', FALSE,
            'closedAt', '',
            'unlockRequested', FALSE,
            'unlockRequestedAt', '',
            'reopenedFromClose', TRUE
          )
        ELSE elem
      END
    ),
    '[]'::jsonb
  )
  INTO v_next_staff_arr
  FROM jsonb_array_elements(v_staff_arr) AS elem;

  v_next := v_existing || jsonb_build_object('staffDayEntries', v_next_staff_arr);

  UPDATE public.daily_records
  SET data = v_next, updated_at = NOW()
  WHERE user_id = v_owner_id
    AND COALESCE(NULLIF(TRIM(salon_id), ''), 'default') = v_salon_id
    AND work_date = p_work_date;

  RETURN jsonb_build_object('ok', TRUE, 'work_date', p_work_date, 'data', v_next);
END;
$$;

REVOKE ALL ON FUNCTION public.undo_manager_staff_close_day(TEXT, DATE) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.undo_manager_staff_close_day(TEXT, DATE) TO authenticated;

NOTIFY pgrst, 'reload schema';
