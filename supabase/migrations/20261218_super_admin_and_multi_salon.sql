-- Migration: Super Admin (max 5), Multi-Salon Owner (1..8), Account Lock, and Strict Salon RLS
-- Date: 2026-12-18

-- 1. Extend profiles table with salon_limit, is_locked, trial_started_at, trial_ends_at
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS salon_limit INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS is_locked BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS trial_started_at TIMESTAMPTZ DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS trial_ends_at TIMESTAMPTZ DEFAULT (NOW() + INTERVAL '3 minutes'),
  ADD COLUMN IF NOT EXISTS activated_at TIMESTAMPTZ;

-- Backfill existing rows that have NULL trial timestamps
UPDATE public.profiles
SET
  trial_started_at = COALESCE(trial_started_at, created_at, NOW()),
  trial_ends_at = COALESCE(trial_ends_at, COALESCE(created_at, NOW()) + INTERVAL '3 minutes')
WHERE trial_started_at IS NULL OR trial_ends_at IS NULL;

-- Ensure salon_limit stays within 1..8
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'profiles_salon_limit_range'
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_salon_limit_range CHECK (salon_limit >= 1 AND salon_limit <= 8);
  END IF;
END $$;

-- Ensure primary admin is always approved, unlocked, and role = 'admin'
UPDATE public.profiles
SET role = 'admin', is_approved = TRUE, is_locked = FALSE, salon_limit = 8
WHERE LOWER(email) = 'viengthieugia@gmail.com';

-- 2. Enforce max 5 Super Admins at database level
CREATE OR REPLACE FUNCTION public.enforce_max_super_admins()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  admin_count INTEGER;
BEGIN
  IF NEW.role = 'admin' AND (TG_OP = 'INSERT' OR OLD.role IS DISTINCT FROM 'admin') THEN
    SELECT COUNT(*) INTO admin_count
    FROM public.profiles
    WHERE role = 'admin' AND id <> NEW.id;

    IF admin_count >= 5 THEN
      RAISE EXCEPTION 'Đã đạt giới hạn tối đa 5 tài khoản Super Admin.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_max_super_admins ON public.profiles;
CREATE TRIGGER trg_enforce_max_super_admins
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_max_super_admins();

-- 3. Helper functions for RLS
CREATE OR REPLACE FUNCTION public.is_super_admin()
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
      AND (LOWER(COALESCE(p.role, '')) = 'admin' OR LOWER(COALESCE(p.email, '')) = 'viengthieugia@gmail.com')
  );
$$;

CREATE OR REPLACE FUNCTION public.is_active_owner(target_owner_id UUID)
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
      AND p.id = target_owner_id
      AND COALESCE(p.is_locked, FALSE) = FALSE
      AND (
        COALESCE(p.is_approved, FALSE) = TRUE
        OR (p.trial_ends_at IS NOT NULL AND NOW() < p.trial_ends_at)
      )
  );
$$;

-- Ensure legacy single-salon rows have salon_id = 'default'
UPDATE public.daily_records SET salon_id = 'default' WHERE salon_id IS NULL OR salon_id = '';
UPDATE public.user_settings SET salon_id = 'default' WHERE salon_id IS NULL OR salon_id = '';

-- 4. Strict RLS Policies
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_access ENABLE ROW LEVEL SECURITY;

-- profiles
DROP POLICY IF EXISTS "profiles_select_own_or_admin" ON public.profiles;
CREATE POLICY "profiles_select_own_or_admin" ON public.profiles
  FOR SELECT USING (auth.uid() = id OR public.is_super_admin());

DROP POLICY IF EXISTS "profiles_insert_self" ON public.profiles;
CREATE POLICY "profiles_insert_self" ON public.profiles
  FOR INSERT WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "profiles_update_admin_only" ON public.profiles;
CREATE POLICY "profiles_update_admin_only" ON public.profiles
  FOR UPDATE USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

DROP POLICY IF EXISTS "profiles_delete_admin_only" ON public.profiles;
CREATE POLICY "profiles_delete_admin_only" ON public.profiles
  FOR DELETE USING (public.is_super_admin() AND LOWER(email) <> 'viengthieugia@gmail.com');

-- daily_records (strictly isolated by user_id + salon_id; Super Admin allowed for stealth inspect/edit)
DROP POLICY IF EXISTS "daily_records_owner_or_admin" ON public.daily_records;
CREATE POLICY "daily_records_owner_or_admin" ON public.daily_records
  FOR ALL
  USING (public.is_active_owner(user_id) OR public.is_super_admin())
  WITH CHECK (public.is_active_owner(user_id) OR public.is_super_admin());

-- user_settings (strictly isolated by user_id + salon_id; Super Admin allowed for stealth inspect/edit)
DROP POLICY IF EXISTS "user_settings_owner_or_admin" ON public.user_settings;
CREATE POLICY "user_settings_owner_or_admin" ON public.user_settings
  FOR ALL
  USING (public.is_active_owner(user_id) OR public.is_super_admin())
  WITH CHECK (public.is_active_owner(user_id) OR public.is_super_admin());

-- staff_access
DROP POLICY IF EXISTS "staff_access_owner_staff_or_admin" ON public.staff_access;
CREATE POLICY "staff_access_owner_staff_or_admin" ON public.staff_access
  FOR ALL
  USING (
    public.is_active_owner(salon_owner_id)
    OR public.is_super_admin()
    OR LOWER(email) = LOWER(COALESCE(auth.jwt() ->> 'email', ''))
  )
  WITH CHECK (
    public.is_active_owner(salon_owner_id)
    OR public.is_super_admin()
  );
