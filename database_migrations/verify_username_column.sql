-- Verification Query: Check username column and RLS policies
-- Run this in Supabase SQL Editor to diagnose username saving issues

-- ============================================================================
-- 1. CHECK IF USERNAME COLUMN EXISTS AND ITS PROPERTIES
-- ============================================================================
SELECT 
    column_name,
    data_type,
    is_nullable,
    column_default,
    character_maximum_length
FROM information_schema.columns
WHERE table_schema = 'public' 
  AND table_name = 'users'
  AND column_name = 'username';

-- Expected result: Should show username column with:
-- - data_type: 'text' or 'character varying'
-- - is_nullable: 'YES' (should be nullable since it was optional)
-- - character_maximum_length: NULL (for TEXT) or a number (for VARCHAR)

-- ============================================================================
-- 2. CHECK ALL COLUMNS IN USERS TABLE (for reference)
-- ============================================================================
SELECT 
    column_name,
    data_type,
    is_nullable,
    column_default
FROM information_schema.columns
WHERE table_schema = 'public' 
  AND table_name = 'users'
ORDER BY ordinal_position;

-- ============================================================================
-- 3. CHECK FOR UNIQUE CONSTRAINT ON USERNAME
-- ============================================================================
SELECT 
    tc.constraint_name,
    tc.constraint_type,
    kcu.column_name
FROM information_schema.table_constraints tc
JOIN information_schema.key_column_usage kcu 
    ON tc.constraint_name = kcu.constraint_name
    AND tc.table_schema = kcu.table_schema
WHERE tc.table_schema = 'public'
  AND tc.table_name = 'users'
  AND kcu.column_name = 'username';

-- Expected result: Should show a UNIQUE constraint if username uniqueness is enforced

-- ============================================================================
-- 4. CHECK RLS POLICIES FOR UPDATE ON USERS TABLE
-- ============================================================================
SELECT 
    schemaname,
    tablename,
    policyname,
    cmd,
    qual,
    with_check
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename = 'users'
  AND cmd = 'UPDATE'
ORDER BY policyname;

-- Expected result: Should show "Users can update their own profile" policy with:
-- - qual: (auth.uid() = id)
-- - with_check: (auth.uid() = id)

-- ============================================================================
-- 5. CHECK IF RLS IS ENABLED ON USERS TABLE
-- ============================================================================
SELECT 
    schemaname,
    tablename,
    rowsecurity
FROM pg_tables
WHERE schemaname = 'public'
  AND tablename = 'users';

-- Expected result: rowsecurity should be 't' (true) if RLS is enabled

-- ============================================================================
-- 6. TEST QUERY: Try to see a sample user record
-- ============================================================================
-- Uncomment to see actual user data (replace with a test user ID if needed)
-- SELECT id, email, username, created_at 
-- FROM users 
-- ORDER BY created_at DESC 
-- LIMIT 5;

-- ============================================================================
-- SUMMARY
-- ============================================================================
-- After running these queries, check:
-- 1. Does username column exist? (Query 1)
-- 2. Is it nullable? (Query 1 - should be YES)
-- 3. What data type is it? (Query 1 - should be TEXT or VARCHAR)
-- 4. Is there a UNIQUE constraint? (Query 3)
-- 5. Does UPDATE RLS policy exist? (Query 4)
-- 6. Is RLS enabled? (Query 5 - should be true)

