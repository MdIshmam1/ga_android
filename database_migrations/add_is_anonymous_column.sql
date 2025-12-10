-- Add is_anonymous column to users table
-- This column tracks whether a user account is a temporary anonymous account
-- created during the tutorial flow, which can later be upgraded to a real account

ALTER TABLE users
ADD COLUMN IF NOT EXISTS is_anonymous BOOLEAN DEFAULT false;

-- Add comment to explain the column
COMMENT ON COLUMN users.is_anonymous IS 'Indicates if this is a temporary anonymous account created during tutorial. Can be upgraded to a real account.';

-- Create index for faster lookups (optional, but helpful if you query by this field)
CREATE INDEX IF NOT EXISTS idx_users_is_anonymous ON users(is_anonymous) WHERE is_anonymous = true;

