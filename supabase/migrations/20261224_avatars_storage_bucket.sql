-- Migration: Add avatar_url to staff_access + create 'avatars' Storage bucket & RLS policies
-- Date: 2026-12-24

ALTER TABLE public.staff_access
  ADD COLUMN IF NOT EXISTS avatar_url TEXT;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'avatars',
  'avatars',
  true,
  5242880,
  ARRAY['image/webp', 'image/jpeg', 'image/png']
)
ON CONFLICT (id) DO UPDATE
SET public = true,
    file_size_limit = 5242880,
    allowed_mime_types = ARRAY['image/webp', 'image/jpeg', 'image/png'];

DROP POLICY IF EXISTS "avatars_public_read" ON storage.objects;
CREATE POLICY "avatars_public_read" ON storage.objects
  FOR SELECT
  USING (bucket_id = 'avatars');

DROP POLICY IF EXISTS "avatars_owner_or_self_insert" ON storage.objects;
CREATE POLICY "avatars_owner_or_self_insert" ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'avatars'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.is_admin()
      OR EXISTS (
        SELECT 1
        FROM public.staff_access sa
        WHERE sa.is_active IS NOT FALSE
          AND sa.deleted_at IS NULL
          AND (
            LOWER(TRIM(COALESCE(sa.email, ''))) = LOWER(TRIM(COALESCE(auth.jwt() ->> 'email', '')))
            OR LOWER(TRIM(COALESCE(sa.staff_email, ''))) = LOWER(TRIM(COALESCE(auth.jwt() ->> 'email', '')))
          )
          AND (storage.foldername(name))[1] = sa.salon_owner_id::text
          AND storage.filename(name) = (COALESCE(NULLIF(TRIM(sa.employee_id), ''), TRIM(sa.staff_id)) || '.webp')
      )
    )
  );

DROP POLICY IF EXISTS "avatars_owner_or_self_update" ON storage.objects;
CREATE POLICY "avatars_owner_or_self_update" ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.is_admin()
      OR EXISTS (
        SELECT 1
        FROM public.staff_access sa
        WHERE sa.is_active IS NOT FALSE
          AND sa.deleted_at IS NULL
          AND (
            LOWER(TRIM(COALESCE(sa.email, ''))) = LOWER(TRIM(COALESCE(auth.jwt() ->> 'email', '')))
            OR LOWER(TRIM(COALESCE(sa.staff_email, ''))) = LOWER(TRIM(COALESCE(auth.jwt() ->> 'email', '')))
          )
          AND (storage.foldername(name))[1] = sa.salon_owner_id::text
          AND storage.filename(name) = (COALESCE(NULLIF(TRIM(sa.employee_id), ''), TRIM(sa.staff_id)) || '.webp')
      )
    )
  )
  WITH CHECK (
    bucket_id = 'avatars'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.is_admin()
      OR EXISTS (
        SELECT 1
        FROM public.staff_access sa
        WHERE sa.is_active IS NOT FALSE
          AND sa.deleted_at IS NULL
          AND (
            LOWER(TRIM(COALESCE(sa.email, ''))) = LOWER(TRIM(COALESCE(auth.jwt() ->> 'email', '')))
            OR LOWER(TRIM(COALESCE(sa.staff_email, ''))) = LOWER(TRIM(COALESCE(auth.jwt() ->> 'email', '')))
          )
          AND (storage.foldername(name))[1] = sa.salon_owner_id::text
          AND storage.filename(name) = (COALESCE(NULLIF(TRIM(sa.employee_id), ''), TRIM(sa.staff_id)) || '.webp')
      )
    )
  );

DROP POLICY IF EXISTS "avatars_owner_or_self_delete" ON storage.objects;
CREATE POLICY "avatars_owner_or_self_delete" ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.is_admin()
      OR EXISTS (
        SELECT 1
        FROM public.staff_access sa
        WHERE sa.is_active IS NOT FALSE
          AND sa.deleted_at IS NULL
          AND (
            LOWER(TRIM(COALESCE(sa.email, ''))) = LOWER(TRIM(COALESCE(auth.jwt() ->> 'email', '')))
            OR LOWER(TRIM(COALESCE(sa.staff_email, ''))) = LOWER(TRIM(COALESCE(auth.jwt() ->> 'email', '')))
          )
          AND (storage.foldername(name))[1] = sa.salon_owner_id::text
          AND storage.filename(name) = (COALESCE(NULLIF(TRIM(sa.employee_id), ''), TRIM(sa.staff_id)) || '.webp')
      )
    )
  );
