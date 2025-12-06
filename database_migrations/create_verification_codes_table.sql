-- Create verification_codes table for 6-digit code authentication
-- This replaces the deep linking authentication system

CREATE TABLE IF NOT EXISTS verification_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL,
  code_hash TEXT NOT NULL, -- Hashed version of the 6-digit code for secure storage
  type TEXT NOT NULL CHECK (type IN ('password_reset', 'email_verification')),
  expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
  used_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  last_resend_at TIMESTAMP WITH TIME ZONE
);

-- Create indexes for faster lookups
CREATE INDEX IF NOT EXISTS idx_verification_codes_email_type ON verification_codes(email, type);
CREATE INDEX IF NOT EXISTS idx_verification_codes_expires_at ON verification_codes(expires_at);
CREATE INDEX IF NOT EXISTS idx_verification_codes_code_hash ON verification_codes(code_hash);
CREATE INDEX IF NOT EXISTS idx_verification_codes_email_type_used ON verification_codes(email, type, used_at);

-- Enable Row Level Security
ALTER TABLE verification_codes ENABLE ROW LEVEL SECURITY;

-- RLS Policies
-- Policy: Users can create codes for any email (needed for password reset and signup)
CREATE POLICY "Users can create verification codes"
  ON verification_codes
  FOR INSERT
  WITH CHECK (true);

-- Policy: Users can read codes for their own email
CREATE POLICY "Users can read their own verification codes"
  ON verification_codes
  FOR SELECT
  USING (
    -- Allow if email matches authenticated user's email
    email = (SELECT email FROM auth.users WHERE id = auth.uid())
    OR
    -- Allow if no user is authenticated (for password reset flow)
    auth.uid() IS NULL
  );

-- Policy: Users can update codes for their own email (to mark as used)
CREATE POLICY "Users can update their own verification codes"
  ON verification_codes
  FOR UPDATE
  USING (
    email = (SELECT email FROM auth.users WHERE id = auth.uid())
    OR
    auth.uid() IS NULL
  );

-- Function to automatically clean up expired codes (optional, can be run periodically)
CREATE OR REPLACE FUNCTION cleanup_expired_verification_codes()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  DELETE FROM verification_codes
  WHERE expires_at < NOW();
END;
$$;

-- Add comment to table
COMMENT ON TABLE verification_codes IS 'Stores 6-digit verification codes for password reset and email verification';

