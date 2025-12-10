-- Migration: Add start_date and is_recurring fields to challenges table
-- Date: 2024

-- Add start_date column (timestamp, nullable)
ALTER TABLE challenges
ADD COLUMN IF NOT EXISTS start_date TIMESTAMP WITH TIME ZONE;

-- Add is_recurring column (boolean, default false)
ALTER TABLE challenges
ADD COLUMN IF NOT EXISTS is_recurring BOOLEAN DEFAULT false;

-- Create index on is_recurring for efficient queries
CREATE INDEX IF NOT EXISTS idx_challenges_is_recurring ON challenges(is_recurring);

-- Create index on start_date for efficient date range queries
CREATE INDEX IF NOT EXISTS idx_challenges_start_date ON challenges(start_date);

-- Optional: Create challenge_exercises junction table for multi-exercise support
-- This allows one challenge to track multiple exercises separately
CREATE TABLE IF NOT EXISTS challenge_exercises (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  challenge_id UUID NOT NULL REFERENCES challenges(id) ON DELETE CASCADE,
  exercise_id UUID NOT NULL REFERENCES exercises(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(challenge_id, exercise_id)
);

-- Create indexes for challenge_exercises
CREATE INDEX IF NOT EXISTS idx_challenge_exercises_challenge_id ON challenge_exercises(challenge_id);
CREATE INDEX IF NOT EXISTS idx_challenge_exercises_exercise_id ON challenge_exercises(exercise_id);

-- Add RLS policies for challenge_exercises (if RLS is enabled)
-- ALTER TABLE challenge_exercises ENABLE ROW LEVEL SECURITY;
-- CREATE POLICY "Users can view challenge exercises for challenges they participate in"
--   ON challenge_exercises FOR SELECT
--   USING (
--     EXISTS (
--       SELECT 1 FROM challenge_participants
--       WHERE challenge_participants.challenge_id = challenge_exercises.challenge_id
--       AND challenge_participants.user_id = auth.uid()
--     )
--   );

