-- Migration: Fix RLS policy for users table to allow inserts during signup
-- This allows new users to create their profile when signing up

-- Check if RLS is enabled (it should be, but ensure it)
ALTER TABLE users ENABLE ROW LEVEL SECURITY;

-- Drop existing insert policy if it exists (for idempotency)
DROP POLICY IF EXISTS "Users can insert their own profile" ON users;
DROP POLICY IF EXISTS "Users can create their own profile" ON users;
DROP POLICY IF EXISTS "Allow users to insert their own profile" ON users;

-- Create policy to allow users to insert their own profile during signup
-- This policy allows a user to insert a row where the id matches their auth.uid()
CREATE POLICY "Users can insert their own profile"
  ON users FOR INSERT
  WITH CHECK (auth.uid() = id);

COMMENT ON POLICY "Users can insert their own profile" ON users IS 
  'Allows users to create their own profile during signup. The id must match auth.uid() to prevent users from creating profiles for other users.';

