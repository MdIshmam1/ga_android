-- Migration: Update Notifications Table Types
-- Adds new notification types for achievements, streak records, and warnings

-- First, we need to drop and recreate the constraint to add new types
-- Note: In Supabase, you need to run this in the SQL Editor

-- Drop the old constraint
ALTER TABLE notifications DROP CONSTRAINT IF EXISTS notifications_type_check;

-- Add the new constraint with additional types
ALTER TABLE notifications ADD CONSTRAINT notifications_type_check CHECK (type IN (
  -- Existing types
  'daily_challenge_setup',
  'friend_challenge',
  'group_added',
  'friend_request_accepted',
  'challenge_completed',
  'opponent_progress',
  'group_challenge_created',
  'challenge_deadline',
  'daily_reminder',
  -- New achievement types
  'new_personal_record',    -- Single set max or daily max broken
  'new_streak_record',      -- New longest streak achieved
  'social_challenge_win',   -- Won a VS or CO-OP challenge
  'workout_complete',       -- Finished a workout session
  'weekly_summary',         -- Weekly stats digest
  'streak_warning'          -- Warning before streak freezes (8 PM)
));

-- Create index for streak warnings (for efficient query when sending scheduled warnings)
CREATE INDEX IF NOT EXISTS idx_notifications_type ON notifications(type);

