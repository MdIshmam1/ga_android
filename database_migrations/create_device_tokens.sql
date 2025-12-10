-- Migration: Create Device Tokens Table
-- Stores push notification device tokens for iOS (APNs) and Android (FCM)

CREATE TABLE IF NOT EXISTS device_tokens (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  
  -- Device token from APNs (iOS) or FCM (Android)
  token TEXT NOT NULL,
  
  -- Platform: 'ios' or 'android'
  platform TEXT NOT NULL CHECK (platform IN ('ios', 'android')),
  
  -- Optional device identifier for managing multiple devices
  device_id TEXT,
  
  -- Token status (active, expired, revoked)
  status TEXT DEFAULT 'active' CHECK (status IN ('active', 'expired', 'revoked')),
  
  -- Last time this token was used successfully
  last_used_at TIMESTAMPTZ,
  
  -- Timestamps
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Unique constraint: one token per device per user
-- (a user might have multiple devices)
CREATE UNIQUE INDEX IF NOT EXISTS idx_device_tokens_unique_token 
  ON device_tokens(token);

-- Index for user lookup (to find all devices for a user)
CREATE INDEX IF NOT EXISTS idx_device_tokens_user_id 
  ON device_tokens(user_id);

-- Index for active tokens by user
CREATE INDEX IF NOT EXISTS idx_device_tokens_user_active 
  ON device_tokens(user_id, status) WHERE status = 'active';

-- Enable RLS
ALTER TABLE device_tokens ENABLE ROW LEVEL SECURITY;

-- RLS Policy: Users can view their own device tokens
CREATE POLICY "Users can view their own device tokens"
  ON device_tokens FOR SELECT
  USING (auth.uid() = user_id);

-- RLS Policy: Users can insert their own device tokens
CREATE POLICY "Users can insert their own device tokens"
  ON device_tokens FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- RLS Policy: Users can update their own device tokens
CREATE POLICY "Users can update their own device tokens"
  ON device_tokens FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- RLS Policy: Users can delete their own device tokens
CREATE POLICY "Users can delete their own device tokens"
  ON device_tokens FOR DELETE
  USING (auth.uid() = user_id);

-- RLS Policy: Service role can manage all tokens (for push notifications)
CREATE POLICY "Service role can manage device tokens"
  ON device_tokens FOR ALL
  USING (true)
  WITH CHECK (true);

-- Function to automatically update the updated_at timestamp
CREATE OR REPLACE FUNCTION update_device_tokens_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to auto-update updated_at
DROP TRIGGER IF EXISTS device_tokens_updated_at ON device_tokens;
CREATE TRIGGER device_tokens_updated_at
  BEFORE UPDATE ON device_tokens
  FOR EACH ROW
  EXECUTE FUNCTION update_device_tokens_updated_at();

-- Function to upsert device token (insert or update if exists)
CREATE OR REPLACE FUNCTION upsert_device_token(
  p_user_id UUID,
  p_token TEXT,
  p_platform TEXT,
  p_device_id TEXT DEFAULT NULL
)
RETURNS UUID AS $$
DECLARE
  v_token_id UUID;
BEGIN
  -- Try to update existing token
  UPDATE device_tokens
  SET 
    user_id = p_user_id,
    platform = p_platform,
    device_id = COALESCE(p_device_id, device_id),
    status = 'active',
    updated_at = NOW()
  WHERE token = p_token
  RETURNING id INTO v_token_id;
  
  -- If no existing token, insert new one
  IF v_token_id IS NULL THEN
    INSERT INTO device_tokens (user_id, token, platform, device_id, status)
    VALUES (p_user_id, p_token, p_platform, p_device_id, 'active')
    RETURNING id INTO v_token_id;
  END IF;
  
  RETURN v_token_id;
END;
$$ LANGUAGE plpgsql;

-- Function to clean up old/expired device tokens
CREATE OR REPLACE FUNCTION cleanup_old_device_tokens()
RETURNS void AS $$
BEGIN
  -- Mark tokens as expired if not used in 90 days
  UPDATE device_tokens
  SET status = 'expired'
  WHERE status = 'active'
    AND (last_used_at IS NULL OR last_used_at < NOW() - INTERVAL '90 days')
    AND updated_at < NOW() - INTERVAL '90 days';
    
  -- Delete tokens that have been expired for 30+ days
  DELETE FROM device_tokens
  WHERE status = 'expired'
    AND updated_at < NOW() - INTERVAL '30 days';
END;
$$ LANGUAGE plpgsql;

