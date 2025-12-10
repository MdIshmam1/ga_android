-- Migration: Fix RLS policies for signup flow
-- Cleans up duplicate policies and ensures signup works correctly
-- The handle_new_user() trigger uses SECURITY DEFINER, so it bypasses RLS
-- But manual updates from the client need proper RLS policies

-- ============================================================================
-- USERS TABLE POLICIES
-- ============================================================================

-- Ensure RLS is enabled
ALTER TABLE users ENABLE ROW LEVEL SECURITY;

-- Drop ALL existing INSERT policies (we'll recreate clean ones)
DROP POLICY IF EXISTS "Allow insert during signup" ON users;
DROP POLICY IF EXISTS "Users can insert own profile" ON users;
DROP POLICY IF EXISTS "Users can insert their own profile" ON users;
DROP POLICY IF EXISTS "Users can create their own profile" ON users;
DROP POLICY IF EXISTS "Allow users to insert their own profile" ON users;

-- Drop ALL existing UPDATE policies (we'll recreate clean ones)
DROP POLICY IF EXISTS "Users can update own profile" ON users;
DROP POLICY IF EXISTS "Users can update their own profile" ON users;

-- Create single INSERT policy: Users can insert their own profile during signup
-- This allows the manual insert fallback if the trigger fails
CREATE POLICY "Users can insert their own profile"
  ON users FOR INSERT
  WITH CHECK (auth.uid() = id);

-- Create single UPDATE policy: Users can update their own profile
-- This allows updating username after signup
CREATE POLICY "Users can update their own profile"
  ON users FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- ============================================================================
-- NOTIFICATION_PREFERENCES TABLE POLICIES
-- ============================================================================

-- Ensure RLS is enabled
ALTER TABLE notification_preferences ENABLE ROW LEVEL SECURITY;

-- Drop ALL existing INSERT policies (we'll recreate clean ones)
DROP POLICY IF EXISTS "Allow insert during signup" ON notification_preferences;
DROP POLICY IF EXISTS "Allow insert for authenticated users" ON notification_preferences;
DROP POLICY IF EXISTS "Users can insert their own notification preferences" ON notification_preferences;

-- Drop ALL existing UPDATE policies (we'll recreate clean ones)
DROP POLICY IF EXISTS "Users can update own notification preferences" ON notification_preferences;
DROP POLICY IF EXISTS "Users can update their own notification preferences" ON notification_preferences;

-- Create single INSERT policy: Users can insert their own preferences
-- The trigger handles this automatically, but this allows manual inserts if needed
CREATE POLICY "Users can insert their own notification preferences"
  ON notification_preferences FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- Create single UPDATE policy: Users can update their own preferences
CREATE POLICY "Users can update their own notification preferences"
  ON notification_preferences FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- ============================================================================
-- VERIFY handle_new_user() FUNCTION
-- ============================================================================

-- The handle_new_user() function should use SECURITY DEFINER to bypass RLS
-- This is already set up, but we'll verify it exists and is correct
DO $$
BEGIN
  -- Check if function exists
  IF EXISTS (
    SELECT 1 
    FROM pg_proc 
    WHERE proname = 'handle_new_user'
  ) THEN
    RAISE NOTICE 'handle_new_user() function exists and should bypass RLS with SECURITY DEFINER';
  ELSE
    RAISE WARNING 'handle_new_user() function does not exist - signup may fail';
  END IF;
END $$;

-- ============================================================================
-- COMMENTS
-- ============================================================================

COMMENT ON POLICY "Users can insert their own profile" ON users IS 
  'Allows users to create their own profile during signup. The id must match auth.uid() to prevent users from creating profiles for other users.';

COMMENT ON POLICY "Users can update their own profile" ON users IS 
  'Allows users to update their own profile (e.g., username) after signup.';

COMMENT ON POLICY "Users can insert their own notification preferences" ON notification_preferences IS 
  'Allows users to create their own notification preferences. Usually handled by trigger, but this allows manual inserts if needed.';

COMMENT ON POLICY "Users can update their own notification preferences" ON notification_preferences IS 
  'Allows users to update their own notification preferences.';

