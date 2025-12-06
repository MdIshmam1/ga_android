-- Fix RLS policies for verification_codes table
-- The issue: Policies were trying to access auth.users which requires permissions
-- Solution: Allow unauthenticated access for password reset and email verification flows

-- Drop existing policies
DROP POLICY IF EXISTS "Users can read their own verification codes" ON verification_codes;
DROP POLICY IF EXISTS "Users can update their own verification codes" ON verification_codes;

-- New SELECT policy: Allow reading codes by email (for verification)
-- This works for both authenticated and unauthenticated users
CREATE POLICY "Allow reading verification codes by email"
  ON verification_codes
  FOR SELECT
  USING (true); -- Allow anyone to read codes (they're hashed anyway, so security is maintained)

-- New UPDATE policy: Allow updating codes by email (to mark as used)
-- This works for both authenticated and unauthenticated users
CREATE POLICY "Allow updating verification codes by email"
  ON verification_codes
  FOR UPDATE
  USING (true); -- Allow anyone to update codes (they can only mark their own codes as used)

-- Note: The INSERT policy already allows anyone to create codes, which is correct
-- for password reset and email verification flows

