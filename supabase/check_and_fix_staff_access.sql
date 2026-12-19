-- =====================================================================
-- Kiểm tra & chuẩn hóa dữ liệu bảng public.staff_access (Sổ lương)
-- Chạy trong Supabase Dashboard -> SQL Editor
-- =====================================================================

-- 1. Chuẩn hóa email (lowercase + trim) và salon_id mặc định trên staff_access
UPDATE public.staff_access
SET
  email = LOWER(TRIM(email)),
  salon_id = COALESCE(NULLIF(TRIM(salon_id), ''), 'default'),
  updated_at = NOW()
WHERE
  email IS NOT NULL
  AND (
    email <> LOWER(TRIM(email))
    OR salon_id IS NULL
    OR TRIM(salon_id) = ''
  );

-- 2. Kiểm tra các dòng staff_access bị thiếu salon_owner_id hoặc employee_id (nguyên nhân 403 staff_access_missing_owner_or_employee)
SELECT
  id,
  email,
  salon_owner_id,
  salon_id,
  employee_id,
  code_version,
  updated_at
FROM public.staff_access
WHERE
  salon_owner_id IS NULL
  OR TRIM(salon_owner_id::text) = ''
  OR employee_id IS NULL
  OR TRIM(employee_id) = '';

-- 3. Kiểm tra tài khoản nhân viên trong auth.users nhưng chưa có dòng trong staff_access (nguyên nhân 403 staff_access_not_found)
SELECT
  u.id AS auth_user_id,
  LOWER(TRIM(u.email)) AS auth_email,
  u.raw_user_meta_data ->> 'role' AS meta_role,
  u.raw_user_meta_data ->> 'salon_owner_id' AS meta_owner_id,
  u.raw_user_meta_data ->> 'employee_id' AS meta_employee_id,
  sa.id AS staff_access_id
FROM auth.users u
LEFT JOIN public.staff_access sa
  ON LOWER(TRIM(sa.email)) = LOWER(TRIM(u.email))
WHERE
  LOWER(COALESCE(u.raw_user_meta_data ->> 'role', '')) = 'staff'
  AND sa.id IS NULL;
