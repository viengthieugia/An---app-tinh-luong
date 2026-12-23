-- Migration: Create public 'salon-logos' Storage bucket & RLS policies
-- Date: 2026-12-23

INSERT INTO storage.buckets (id, name, public)
VALUES ('salon-logos', 'salon-logos', true)
ON CONFLICT (id) DO UPDATE SET public = true;

DROP POLICY IF EXISTS "salon_logos_public_read" ON storage.objects;
CREATE POLICY "salon_logos_public_read" ON storage.objects
  FOR SELECT
  USING (bucket_id = 'salon-logos');

DROP POLICY IF EXISTS "salon_logos_owner_insert" ON storage.objects;
CREATE POLICY "salon_logos_owner_insert" ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'salon-logos'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.is_admin()
    )
  );

DROP POLICY IF EXISTS "salon_logos_owner_update" ON storage.objects;
CREATE POLICY "salon_logos_owner_update" ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'salon-logos'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.is_admin()
    )
  )
  WITH CHECK (
    bucket_id = 'salon-logos'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.is_admin()
    )
  );

DROP POLICY IF EXISTS "salon_logos_owner_delete" ON storage.objects;
CREATE POLICY "salon_logos_owner_delete" ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'salon-logos'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.is_admin()
    )
  );
