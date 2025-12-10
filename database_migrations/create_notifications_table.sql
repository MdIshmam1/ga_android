-- Migration: Create Notifications Table
-- This migration creates a notifications table for user notifications

-- Create notifications table
CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN (
    'daily_challenge_setup',
    'friend_challenge',
    'group_added',
    'friend_request_accepted',
    'challenge_completed',
    'opponent_progress',
    'group_challenge_created',
    'challenge_deadline',
    'daily_reminder'
  )),
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  data JSONB, -- Store related IDs (challenge_id, friend_id, group_id, etc.)
  read BOOLEAN DEFAULT FALSE,
  dismissed BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_notifications_created_at ON notifications(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_user_dismissed ON notifications(user_id, dismissed) WHERE dismissed = FALSE;
CREATE INDEX IF NOT EXISTS idx_notifications_user_read ON notifications(user_id, read) WHERE read = FALSE;

-- Enable RLS
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;

-- RLS Policy: Users can only view their own notifications
CREATE POLICY "Users can view their own notifications"
  ON notifications FOR SELECT
  USING (auth.uid() = user_id);

-- RLS Policy: Users can insert their own notifications (for system-generated)
-- Note: This allows the service role to create notifications for users
CREATE POLICY "Users can insert their own notifications"
  ON notifications FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- RLS Policy: Users can update their own notifications (mark as read, dismiss)
CREATE POLICY "Users can update their own notifications"
  ON notifications FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- RLS Policy: Service role can manage all notifications (for triggers and system notifications)
-- This is needed for creating notifications on behalf of users
CREATE POLICY "Service role can manage notifications"
  ON notifications FOR ALL
  USING (true)
  WITH CHECK (true);

-- Function to clean up old dismissed notifications (optional, can be run periodically)
CREATE OR REPLACE FUNCTION cleanup_old_notifications()
RETURNS void AS $$
BEGIN
  DELETE FROM notifications
  WHERE dismissed = TRUE
    AND created_at < NOW() - INTERVAL '30 days';
END;
$$ LANGUAGE plpgsql;

