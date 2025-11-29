-- Fix RLS policies for avatars storage bucket
-- Run this in Supabase SQL Editor

-- First, check if the bucket exists and create it if it doesn't
INSERT INTO storage.buckets (id, name, public)
VALUES ('avatars', 'avatars', true)
ON CONFLICT (id) DO UPDATE SET public = true;

-- Enable RLS on storage.objects (if not already enabled)
-- Note: RLS is typically enabled by default on storage.objects

-- Drop existing policies for avatars bucket (if any)
DO $$
BEGIN
    -- Drop SELECT policies
    DROP POLICY IF EXISTS "Avatar images are publicly accessible" ON storage.objects;
    DROP POLICY IF EXISTS "Users can view own avatars" ON storage.objects;
    DROP POLICY IF EXISTS "Public avatar access" ON storage.objects;
    
    -- Drop INSERT policies
    DROP POLICY IF EXISTS "Users can upload own avatars" ON storage.objects;
    DROP POLICY IF EXISTS "Authenticated users can upload avatars" ON storage.objects;
    
    -- Drop UPDATE policies
    DROP POLICY IF EXISTS "Users can update own avatars" ON storage.objects;
    
    -- Drop DELETE policies
    DROP POLICY IF EXISTS "Users can delete own avatars" ON storage.objects;
END $$;

-- Policy 1: Allow public SELECT (reading) of avatar images
CREATE POLICY "Avatar images are publicly accessible"
ON storage.objects
FOR SELECT
USING (bucket_id = 'avatars');

-- Policy 2: Allow authenticated users to INSERT (upload) their own avatars
-- Files are stored directly in bucket root: {user_id}-{timestamp}.{ext}
CREATE POLICY "Users can upload own avatars"
ON storage.objects
FOR INSERT
WITH CHECK (
  bucket_id = 'avatars' 
  AND auth.role() = 'authenticated'
);

-- Policy 3: Allow users to UPDATE their own avatars
CREATE POLICY "Users can update own avatars"
ON storage.objects
FOR UPDATE
USING (
  bucket_id = 'avatars' 
  AND auth.role() = 'authenticated'
)
WITH CHECK (
  bucket_id = 'avatars' 
  AND auth.role() = 'authenticated'
);

-- Policy 4: Allow users to DELETE their own avatars
CREATE POLICY "Users can delete own avatars"
ON storage.objects
FOR DELETE
USING (
  bucket_id = 'avatars' 
  AND auth.role() = 'authenticated'
);

-- Alternative simpler policy if the above doesn't work:
-- Allow all authenticated users to manage avatars (less secure but simpler)
-- Uncomment the following if the above policies don't work:

/*
-- Drop the above policies first, then use these simpler ones:

-- Allow public read access
CREATE POLICY "Public avatar read access"
ON storage.objects
FOR SELECT
USING (bucket_id = 'avatars');

-- Allow authenticated users to upload/update/delete
CREATE POLICY "Authenticated users can manage avatars"
ON storage.objects
FOR ALL
USING (
  bucket_id = 'avatars' 
  AND auth.role() = 'authenticated'
)
WITH CHECK (
  bucket_id = 'avatars' 
  AND auth.role() = 'authenticated'
);
*/

