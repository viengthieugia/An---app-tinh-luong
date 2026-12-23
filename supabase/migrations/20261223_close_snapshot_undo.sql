-- Migration: Save previousCloseSnapshot & closeCount when Manager undoes staff daily close
-- Date: 2026-12-23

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
            'previousCloseSnapshot', (
              SELECT jsonb_build_object(
                'closedAt', COALESCE(elem ->> 'closedAt', ''),
                'itemCount', CASE WHEN jsonb_typeof(elem -> 'items') = 'array' THEN jsonb_array_length(elem -> 'items') ELSE 0 END,
                'totalCash', COALESCE(SUM(CASE WHEN COALESCE(it ->> 'paymentMethod', 'cash') <> 'card' THEN GREATEST(0, COALESCE((it ->> 'amount')::int, 0)) ELSE 0 END), 0),
                'totalCard', COALESCE(SUM(CASE WHEN COALESCE(it ->> 'paymentMethod', 'cash') = 'card' THEN GREATEST(0, COALESCE((it ->> 'amount')::int, 0)) ELSE 0 END), 0),
                'totalRevenue', COALESCE(SUM(GREATEST(0, COALESCE((it ->> 'amount')::int, 0))), 0),
                'totalTip', COALESCE(SUM(GREATEST(0, COALESCE((it ->> 'tip')::int, 0))), 0),
                'advanceAmount', GREATEST(0, COALESCE((elem ->> 'advanceAmount')::int, 0))
              )
              FROM jsonb_array_elements(CASE WHEN jsonb_typeof(elem -> 'items') = 'array' THEN elem -> 'items' ELSE '[]'::jsonb END) AS it
            ),
            'closeCount', GREATEST(1, COALESCE((elem ->> 'closeCount')::int, 1)),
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
