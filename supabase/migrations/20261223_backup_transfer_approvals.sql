-- Migration: One-time Admin-approved backup transfer codes
-- Date: 2026-12-23

CREATE TABLE IF NOT EXISTS public.backup_transfer_approvals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  from_owner_user_id UUID NOT NULL,
  to_email TEXT NOT NULL,
  to_user_id UUID,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_by_admin UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_backup_transfer_approvals_lookup
  ON public.backup_transfer_approvals (code, from_owner_user_id, to_email);

ALTER TABLE public.backup_transfer_approvals ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "backup_transfer_approvals_admin_all" ON public.backup_transfer_approvals;
CREATE POLICY "backup_transfer_approvals_admin_all" ON public.backup_transfer_approvals
  FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE OR REPLACE FUNCTION public.create_backup_transfer_code(
  p_from_owner_user_id UUID,
  p_to_email TEXT,
  p_hours INTEGER DEFAULT 24
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_to_email TEXT;
  v_hours INTEGER;
  v_expires_at TIMESTAMPTZ;
  v_code TEXT;
BEGIN
  IF NOT public.is_admin() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Chỉ Admin hệ thống mới có quyền tạo mã chuyển giao.');
  END IF;

  IF p_from_owner_user_id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Thiếu UUID tài khoản nguồn (from_owner_user_id).');
  END IF;

  v_to_email := LOWER(TRIM(COALESCE(p_to_email, '')));
  IF v_to_email = '' OR POSITION('@' IN v_to_email) = 0 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Email nhận chuyển giao không hợp lệ.');
  END IF;

  v_hours := GREATEST(1, LEAST(COALESCE(p_hours, 24), 168));
  v_expires_at := NOW() + make_interval(hours => v_hours);

  LOOP
    v_code := 'TR-' || UPPER(SUBSTRING(REPLACE(gen_random_uuid()::TEXT, '-', '') FROM 1 FOR 8));
    EXIT WHEN NOT EXISTS (
      SELECT 1 FROM public.backup_transfer_approvals b WHERE b.code = v_code
    );
  END LOOP;

  INSERT INTO public.backup_transfer_approvals (
    code,
    from_owner_user_id,
    to_email,
    expires_at,
    created_by_admin
  ) VALUES (
    v_code,
    p_from_owner_user_id,
    v_to_email,
    v_expires_at,
    auth.uid()
  );

  RETURN jsonb_build_object(
    'ok', true,
    'code', v_code,
    'from_owner_user_id', p_from_owner_user_id,
    'to_email', v_to_email,
    'expires_at', v_expires_at
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.create_backup_transfer_code_by_email(
  p_from_email TEXT,
  p_to_email TEXT,
  p_hours INTEGER DEFAULT 24
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_from_email TEXT;
  v_from_uid UUID;
  v_res JSONB;
BEGIN
  IF NOT public.is_admin() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Chỉ Admin hệ thống mới có quyền tạo mã chuyển giao.');
  END IF;

  v_from_email := LOWER(TRIM(COALESCE(p_from_email, '')));
  IF v_from_email = '' OR POSITION('@' IN v_from_email) = 0 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Email cũ (tài khoản nguồn) không hợp lệ.');
  END IF;

  SELECT p.id
    INTO v_from_uid
  FROM public.profiles p
  WHERE LOWER(TRIM(COALESCE(p.email, ''))) = v_from_email
  LIMIT 1;

  IF v_from_uid IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Không tìm thấy tài khoản nguồn với email: ' || v_from_email);
  END IF;

  v_res := public.create_backup_transfer_code(v_from_uid, p_to_email, p_hours);
  IF COALESCE((v_res ->> 'ok')::BOOLEAN, false) THEN
    v_res := v_res || jsonb_build_object('from_email', v_from_email);
  END IF;
  RETURN v_res;
END;
$$;

CREATE OR REPLACE FUNCTION public.verify_and_consume_backup_transfer_code(
  p_code TEXT,
  p_from_owner_user_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID;
  v_caller_email TEXT;
  v_code TEXT;
  v_row public.backup_transfer_approvals%ROWTYPE;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Bạn cần đăng nhập để xác thực mã chuyển giao.');
  END IF;

  v_caller_email := LOWER(TRIM(COALESCE(auth.jwt() ->> 'email', '')));
  IF v_caller_email = '' THEN
    SELECT LOWER(TRIM(COALESCE(p.email, '')))
      INTO v_caller_email
    FROM public.profiles p
    WHERE p.id = v_uid
    LIMIT 1;
  END IF;

  IF v_caller_email = '' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Không xác định được email tài khoản đang đăng nhập.');
  END IF;

  v_code := UPPER(TRIM(COALESCE(p_code, '')));
  IF v_code = '' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Vui lòng nhập mã xác nhận chuyển giao.');
  END IF;

  IF p_from_owner_user_id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'File sao lưu thiếu mã định danh tài khoản gốc (backupOwnerUserId).');
  END IF;

  SELECT *
    INTO v_row
  FROM public.backup_transfer_approvals b
  WHERE UPPER(TRIM(b.code)) = v_code
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Mã xác nhận không tồn tại.');
  END IF;

  IF v_row.used_at IS NOT NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Mã xác nhận này đã được sử dụng.');
  END IF;

  IF v_row.expires_at <= NOW() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Mã xác nhận đã hết hạn.');
  END IF;

  IF v_row.from_owner_user_id <> p_from_owner_user_id THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Mã xác nhận không khớp tài khoản nguồn của file sao lưu.');
  END IF;

  IF LOWER(TRIM(v_row.to_email)) <> v_caller_email THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Mã xác nhận không khớp email đang đăng nhập (' || v_caller_email || ').');
  END IF;

  IF v_row.to_user_id IS NOT NULL AND v_row.to_user_id <> v_uid THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Mã xác nhận này chỉ áp dụng cho tài khoản đích đã chỉ định.');
  END IF;

  UPDATE public.backup_transfer_approvals
  SET used_at = NOW(),
      to_user_id = v_uid
  WHERE id = v_row.id;

  RETURN jsonb_build_object(
    'ok', true,
    'code', v_row.code,
    'to_email', v_caller_email,
    'used_at', NOW()
  );
END;
$$;

REVOKE ALL ON FUNCTION public.create_backup_transfer_code(UUID, TEXT, INTEGER) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_backup_transfer_code(UUID, TEXT, INTEGER) TO authenticated;

REVOKE ALL ON FUNCTION public.create_backup_transfer_code_by_email(TEXT, TEXT, INTEGER) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_backup_transfer_code_by_email(TEXT, TEXT, INTEGER) TO authenticated;

REVOKE ALL ON FUNCTION public.verify_and_consume_backup_transfer_code(TEXT, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.verify_and_consume_backup_transfer_code(TEXT, UUID) TO authenticated;

NOTIFY pgrst, 'reload schema';
