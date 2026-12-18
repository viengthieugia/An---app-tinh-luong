-- Migration: Backup Super Admin support (role = 'super_admin' | 'admin') & public.is_admin()
-- Date: 2026-12-19

-- 1. Update max 5 Super Admins trigger to count both 'admin' and 'super_admin'
CREATE OR REPLACE FUNCTION public.enforce_max_super_admins()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  admin_count INTEGER;
BEGIN
  IF LOWER(COALESCE(NEW.role, '')) IN ('admin', 'super_admin')
     AND (TG_OP = 'INSERT' OR LOWER(COALESCE(OLD.role, '')) NOT IN ('admin', 'super_admin')) THEN
    SELECT COUNT(*) INTO admin_count
    FROM public.profiles
    WHERE LOWER(COALESCE(role, '')) IN ('admin', 'super_admin') AND id <> NEW.id;

    IF admin_count >= 5 THEN
      RAISE EXCEPTION 'Đã đạt giới hạn tối đa 5 tài khoản Super Admin.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- 2. public.is_admin() and public.is_super_admin() with SECURITY DEFINER (no RLS infinite recursion)
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = auth.uid()
      AND COALESCE(p.is_locked, FALSE) = FALSE
      AND (
        LOWER(COALESCE(p.email, '')) = 'viengthieugia@gmail.com'
        OR LOWER(COALESCE(p.role, '')) IN ('super_admin', 'admin')
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_admin();
$$;

-- 3. Ensure RLS policies use public.is_admin() and protect primary admin email from deletion
DROP POLICY IF EXISTS "profiles_select_own_or_admin" ON public.profiles;
CREATE POLICY "profiles_select_own_or_admin" ON public.profiles
  FOR SELECT USING (auth.uid() = id OR public.is_admin());

DROP POLICY IF EXISTS "profiles_update_admin_only" ON public.profiles;
CREATE POLICY "profiles_update_admin_only" ON public.profiles
  FOR UPDATE USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "profiles_delete_admin_only" ON public.profiles;
CREATE POLICY "profiles_delete_admin_only" ON public.profiles
  FOR DELETE USING (public.is_admin() AND LOWER(email) <> 'viengthieugia@gmail.com');

DROP POLICY IF EXISTS "daily_records_owner_or_admin" ON public.daily_records;
CREATE POLICY "daily_records_owner_or_admin" ON public.daily_records
  FOR ALL
  USING (public.is_active_owner(user_id) OR public.is_admin())
  WITH CHECK (public.is_active_owner(user_id) OR public.is_admin());

DROP POLICY IF EXISTS "user_settings_owner_or_admin" ON public.user_settings;
CREATE POLICY "user_settings_owner_or_admin" ON public.user_settings
  FOR ALL
  USING (public.is_active_owner(user_id) OR public.is_admin())
  WITH CHECK (public.is_active_owner(user_id) OR public.is_admin());

DROP POLICY IF EXISTS "staff_access_owner_staff_or_admin" ON public.staff_access;
CREATE POLICY "staff_access_owner_staff_or_admin" ON public.staff_access
  FOR ALL
  USING (
    public.is_active_owner(salon_owner_id)
    OR public.is_admin()
    OR LOWER(email) = LOWER(COALESCE(auth.jwt() ->> 'email', ''))
  )
  WITH CHECK (
    public.is_active_owner(salon_owner_id)
    OR public.is_admin()
  );
