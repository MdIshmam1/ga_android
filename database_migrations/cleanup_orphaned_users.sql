-- Cleanup script to find and optionally delete orphaned users
-- Run this in Supabase SQL Editor to check for issues

-- 1. Find users in auth.users that don't have a profile in public.users
SELECT 
  au.id,
  au.email,
  au.created_at as auth_created_at,
  'Orphaned auth user (no profile)' as status
FROM auth.users au
LEFT JOIN public.users pu ON au.id = pu.id
WHERE pu.id IS NULL;

-- 2. Find users in public.users that don't have an auth user
SELECT 
  pu.id,
  pu.email,
  pu.username,
  pu.created_at as profile_created_at,
  'Orphaned profile (no auth user)' as status
FROM public.users pu
LEFT JOIN auth.users au ON pu.id = au.id
WHERE au.id IS NULL;

-- 3. Find users where email matches but IDs don't (shouldn't happen, but check)
SELECT 
  au.id as auth_id,
  au.email as auth_email,
  pu.id as profile_id,
  pu.email as profile_email,
  'Email match but ID mismatch' as status
FROM auth.users au
INNER JOIN public.users pu ON au.email = pu.email
WHERE au.id != pu.id;

-- 4. To delete a specific user completely (REPLACE 'user-email@example.com' with actual email):
-- WARNING: This will delete the user from both auth and public tables
-- Only run this if you're sure you want to delete the user

/*
-- Step 1: Delete from public.users first (due to foreign key constraints)
DELETE FROM public.users WHERE email = 'user-email@example.com';

-- Step 2: Delete from auth.users (requires admin privileges)
-- Note: This typically needs to be done via Supabase Dashboard or Admin API
-- Go to: Dashboard → Authentication → Users → Find user → Delete
*/

