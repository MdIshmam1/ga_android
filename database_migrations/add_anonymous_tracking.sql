-- Add tracking columns for anonymous user rate limiting and cleanup
-- This migration adds device_id and last_activity_at to the users table

-- Add device_id column to track which device created the anonymous account
ALTER TABLE users
ADD COLUMN IF NOT EXISTS device_id TEXT;

-- Add last_activity_at column to track last user activity for cleanup
ALTER TABLE users
ADD COLUMN IF NOT EXISTS last_activity_at TIMESTAMPTZ;

-- Add comments to explain the columns
COMMENT ON COLUMN users.device_id IS 'Unique device identifier for rate limiting anonymous accounts (1 account per device)';
COMMENT ON COLUMN users.last_activity_at IS 'Timestamp of last user activity, used for cleanup of inactive anonymous accounts';

-- Create index on device_id for faster lookups when checking for existing accounts
CREATE INDEX IF NOT EXISTS idx_users_device_id ON users(device_id) WHERE device_id IS NOT NULL;

-- Create index on last_activity_at for efficient cleanup queries
CREATE INDEX IF NOT EXISTS idx_users_last_activity_at ON users(last_activity_at) WHERE is_anonymous = true;

-- Update existing anonymous users to set last_activity_at to their created_at time
UPDATE users
SET last_activity_at = created_at
WHERE is_anonymous = true AND last_activity_at IS NULL;

