-- ============================================
-- Supabase RLS Policy Fixes
-- Run this in Supabase SQL Editor
-- ============================================

-- 1. FIX: Add INSERT policy for exercises table
-- The code tries to insert exercises if they don't exist, but there's no INSERT policy
-- Drop policy if it exists, then create it
DROP POLICY IF EXISTS "Anyone can insert exercises" ON public.exercises;
CREATE POLICY "Anyone can insert exercises" 
ON public.exercises
FOR INSERT
TO public
WITH CHECK (true);

-- 2. FIX: Add UPDATE policy for exercises table (in case exercises need updates)
-- Drop policy if it exists, then create it
DROP POLICY IF EXISTS "Anyone can update exercises" ON public.exercises;
CREATE POLICY "Anyone can update exercises" 
ON public.exercises
FOR UPDATE
TO public
USING (true)
WITH CHECK (true);

-- 3. VERIFY: Check if RLS is enabled on exercises table
-- If RLS is disabled, enable it:
ALTER TABLE public.exercises ENABLE ROW LEVEL SECURITY;

-- ============================================
-- Verification Queries (run these to check)
-- ============================================

-- Check all policies on exercises table
SELECT 
  schemaname,
  tablename,
  policyname,
  cmd,
  qual,
  with_check
FROM pg_policies
WHERE tablename = 'exercises'
ORDER BY policyname;

-- Check if RLS is enabled on all tables
SELECT 
  schemaname,
  tablename,
  rowsecurity
FROM pg_tables
WHERE schemaname = 'public'
ORDER BY tablename;

-- ============================================
-- Additional Recommendations
-- ============================================

-- If you're still having issues with group_members count queries,
-- you might need to ensure the policy allows count operations.
-- The current policy should work, but if issues persist, you can verify:

-- Current policy: "Users can view group members" with qual: true
-- This should allow count queries, but if not, you might need to adjust

-- If challenge_participants batch inserts are failing, ensure each row
-- is checked individually. The current policy should handle this, but
-- you might need to verify the WITH CHECK clause works for batch inserts.

