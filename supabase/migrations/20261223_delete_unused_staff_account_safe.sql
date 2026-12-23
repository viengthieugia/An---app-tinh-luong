-- Migration: Safe deletion RPC for unused staff login accounts & old 10-digit codes
-- Preserves historical payroll & close-day records; blocks Owner / Super Admin deletion.
-- Date: 2026-12-23

CREATE OR REPLACE FUNCTION public.delete_unused_staff_account_safe(
  p_staff_access_id UUID DEFAULT NULL,
  p_email TEXT DEFAULT NULL,
  p_employee_id TEXT DEFAULT NULL,
  p_keep_staff_access BOOLEAN DEFAULT FALSE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_caller_id UUID;
  v_is_admin BOOLEAN;
  v_email TEXT;
  v_emp_id TEXT;
  v_sa_row public.staff_access%ROWTYPE;
  v_target_uid UUID;
  v_target_role TEXT;
  v_has_owner_data BOOLEAN := FALSE;
  v_deleted_auth BOOLEAN := FALSE;
BEGIN
  v_caller_id := auth.uid();
  IF v_caller_id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Bạn cần đăng nhập để thực hiện thao tác này.');
  END IF;

  v_is_admin := public.is_admin();
  v_email := LOWER(TRIM(COALESCE(p_email, '')));
  v_emp_id := TRIM(COALESCE(p_employee_id, ''));

  IF p_staff_access_id IS NOT NULL THEN
    SELECT *
      INTO v_sa_row
    FROM public.staff_access sa
    WHERE sa.id = p_staff_access_id
    LIMIT 1;

    IF FOUND THEN
      IF NOT v_is_admin AND v_sa_row.salon_owner_id <> v_caller_id THEN
        RETURN jsonb_build_object('ok', false, 'error', 'Không có quyền xóa tài khoản nhân viên thuộc salon khác.');
      END IF;
      IF v_email = '' THEN
        v_email := LOWER(TRIM(COALESCE(v_sa_row.email, '')));
      END IF;
    END IF;
  END IF;

  IF v_email = '' AND v_emp_id <> '' THEN
    SELECT LOWER(TRIM(COALESCE(sa.email, '')))
      INTO v_email
    FROM public.staff_access sa
    WHERE sa.employee_id = v_emp_id
      AND (v_is_admin OR sa.salon_owner_id = v_caller_id)
    LIMIT 1;
  END IF;

  IF v_email = '' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Thiếu email tài khoản nhân viên cần xóa.');
  END IF;

  IF v_email = 'viengthieugia@gmail.com' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Không được phép xóa tài khoản Super Admin gốc.');
  END IF;

  SELECT p.id, LOWER(TRIM(COALESCE(p.role, '')))
    INTO v_target_uid, v_target_role
  FROM public.profiles p
  WHERE LOWER(TRIM(COALESCE(p.email, ''))) = v_email
  LIMIT 1;

  IF v_target_uid IS NULL THEN
    SELECT u.id
      INTO v_target_uid
    FROM auth.users u
    WHERE LOWER(TRIM(COALESCE(u.email, ''))) = v_email
    LIMIT 1;
  END IF;

  IF v_target_role IN ('admin', 'super_admin') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Không được phép xóa tài khoản Admin hệ thống.');
  END IF;

  IF v_target_uid IS NOT NULL THEN
    IF v_target_uid = v_caller_id THEN
      RETURN jsonb_build_object('ok', false, 'error', 'Không thể tự xóa tài khoản đang đăng nhập.');
    END IF;

    SELECT EXISTS (
      SELECT 1 FROM public.daily_records dr WHERE dr.user_id = v_target_uid
      UNION ALL
      SELECT 1 FROM public.user_settings us WHERE us.user_id = v_target_uid
      UNION ALL
      SELECT 1 FROM public.staff_access sa2 WHERE sa2.salon_owner_id = v_target_uid
    ) INTO v_has_owner_data;

    IF v_has_owner_data OR v_target_role = 'owner' THEN
      RETURN jsonb_build_object('ok', false, 'error', 'Email này đang gắn với dữ liệu Chủ salon, không thể xóa qua luồng nhân viên.');
    END IF;
  END IF;

  IF NOT COALESCE(p_keep_staff_access, FALSE) THEN
    IF p_staff_access_id IS NOT NULL THEN
      DELETE FROM public.staff_access
      WHERE id = p_staff_access_id
        AND (v_is_admin OR salon_owner_id = v_caller_id);
    ELSIF v_emp_id <> '' THEN
      DELETE FROM public.staff_access
      WHERE (LOWER(TRIM(COALESCE(email, ''))) = v_email OR employee_id = v_emp_id)
        AND (v_is_admin OR salon_owner_id = v_caller_id);
    ELSE
      DELETE FROM public.staff_access
      WHERE LOWER(TRIM(COALESCE(email, ''))) = v_email
        AND (v_is_admin OR salon_owner_id = v_caller_id);
    END IF;
  END IF;

  IF v_target_uid IS NOT NULL AND (
    COALESCE(p_keep_staff_access, FALSE)
    OR NOT EXISTS (
      SELECT 1 FROM public.staff_access sa3 WHERE LOWER(TRIM(COALESCE(sa3.email, ''))) = v_email
    )
  ) THEN
    BEGIN
      DELETE FROM public.profiles WHERE id = v_target_uid;
      DELETE FROM auth.users WHERE id = v_target_uid;
      v_deleted_auth := TRUE;
    EXCEPTION WHEN foreign_key_violation THEN
      RETURN jsonb_build_object(
        'ok', true,
        'deleted_staff_access', NOT COALESCE(p_keep_staff_access, FALSE),
        'deleted_auth', false,
        'warning', 'Đã thu hồi quyền đăng nhập, nhưng tài khoản Auth còn ràng buộc khóa ngoại lịch sử nên được giữ lại để bảo toàn dữ liệu cũ.'
      );
    END;
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'deleted_staff_access', NOT COALESCE(p_keep_staff_access, FALSE),
    'deleted_auth', v_deleted_auth,
    'email', v_email
  );
END;
$$;

REVOKE ALL ON FUNCTION public.delete_unused_staff_account_safe(UUID, TEXT, TEXT, BOOLEAN) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.delete_unused_staff_account_safe(UUID, TEXT, TEXT, BOOLEAN) TO authenticated;

NOTIFY pgrst, 'reload schema';
