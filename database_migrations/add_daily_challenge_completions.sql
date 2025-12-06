-- Create daily_challenge_completions table to track which days a user completed their daily challenge
-- Run this in Supabase SQL Editor

-- Create the table
CREATE TABLE IF NOT EXISTS public.daily_challenge_completions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  completion_date DATE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, completion_date)
);

-- Add index for performance
CREATE INDEX IF NOT EXISTS idx_daily_challenge_completions_user_date 
  ON public.daily_challenge_completions(user_id, completion_date);

-- Add index for date queries
CREATE INDEX IF NOT EXISTS idx_daily_challenge_completions_date 
  ON public.daily_challenge_completions(completion_date);

-- Enable RLS
ALTER TABLE public.daily_challenge_completions ENABLE ROW LEVEL SECURITY;

-- Policy: Users can view their own completions
CREATE POLICY "Users can view own daily challenge completions"
  ON public.daily_challenge_completions
  FOR SELECT
  USING (auth.uid() = user_id);

-- Policy: Users can insert their own completions
CREATE POLICY "Users can insert own daily challenge completions"
  ON public.daily_challenge_completions
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- Policy: System can insert completions (for service role operations)
-- Note: This allows the service to mark completions on behalf of users
CREATE POLICY "System can insert daily challenge completions"
  ON public.daily_challenge_completions
  FOR INSERT
  WITH CHECK (true);

-- Add comment
COMMENT ON TABLE public.daily_challenge_completions IS 'Tracks which days a user completed their daily challenge. Used for streak calculation and calendar display.';
COMMENT ON COLUMN public.daily_challenge_completions.completion_date IS 'The date (YYYY-MM-DD) when the daily challenge was completed';
COMMENT ON COLUMN public.daily_challenge_completions.user_id IS 'The user who completed the challenge';

