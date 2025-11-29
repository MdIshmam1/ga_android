-- Migration: Add challenge tracking to workout_sets and create challenge_progress table
-- Run this in Supabase SQL Editor

-- 1. Add challenge_id column to workout_sets table (nullable for optional linking)
ALTER TABLE public.workout_sets 
ADD COLUMN IF NOT EXISTS challenge_id UUID REFERENCES public.challenges(id) ON DELETE SET NULL;

-- Add index for performance
CREATE INDEX IF NOT EXISTS idx_workout_sets_challenge_id ON public.workout_sets(challenge_id);

-- 2. Create challenge_progress table to track individual challenge progress
CREATE TABLE IF NOT EXISTS public.challenge_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  challenge_id UUID NOT NULL REFERENCES public.challenges(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  reps_completed INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'completed', 'failed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(challenge_id, user_id)
);

-- Add indexes for performance
CREATE INDEX IF NOT EXISTS idx_challenge_progress_challenge_id ON public.challenge_progress(challenge_id);
CREATE INDEX IF NOT EXISTS idx_challenge_progress_user_id ON public.challenge_progress(user_id);
CREATE INDEX IF NOT EXISTS idx_challenge_progress_status ON public.challenge_progress(status);

-- Add RLS policies for challenge_progress
ALTER TABLE public.challenge_progress ENABLE ROW LEVEL SECURITY;

-- Policy: Users can view their own challenge progress
CREATE POLICY "Users can view own challenge progress"
  ON public.challenge_progress
  FOR SELECT
  USING (auth.uid() = user_id);

-- Policy: Users can update their own challenge progress
CREATE POLICY "Users can update own challenge progress"
  ON public.challenge_progress
  FOR UPDATE
  USING (auth.uid() = user_id);

-- Policy: System can insert challenge progress (via service role or function)
CREATE POLICY "System can insert challenge progress"
  ON public.challenge_progress
  FOR INSERT
  WITH CHECK (true);

-- Add updated_at trigger
CREATE OR REPLACE FUNCTION update_challenge_progress_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_challenge_progress_updated_at
  BEFORE UPDATE ON public.challenge_progress
  FOR EACH ROW
  EXECUTE FUNCTION update_challenge_progress_updated_at();

-- Add comment
COMMENT ON TABLE public.challenge_progress IS 'Tracks individual user progress for each challenge';
COMMENT ON COLUMN public.challenge_progress.reps_completed IS 'Total reps completed by this user for this challenge';
COMMENT ON COLUMN public.challenge_progress.status IS 'Status: in_progress, completed, or failed';

