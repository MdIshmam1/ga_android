-- Fix infinite recursion in challenge_participants RLS policies
-- Run this in Supabase SQL Editor

-- Drop existing policies that might cause recursion
DROP POLICY IF EXISTS "Users can view own challenge participants" ON public.challenge_participants;
DROP POLICY IF EXISTS "Users can view challenge participants" ON public.challenge_participants;
DROP POLICY IF EXISTS "Users can insert own challenge participants" ON public.challenge_participants;
DROP POLICY IF EXISTS "Users can update own challenge participants" ON public.challenge_participants;

-- Create simple, non-recursive policies

-- Policy: Users can view challenge participants where they are the user_id
CREATE POLICY "Users can view own challenge participants"
  ON public.challenge_participants
  FOR SELECT
  USING (auth.uid() = user_id);

-- Policy: Users can view challenge participants for challenges they created
-- (This allows seeing who accepted your challenge)
CREATE POLICY "Users can view participants of own challenges"
  ON public.challenge_participants
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.challenges
      WHERE challenges.id = challenge_participants.challenge_id
      AND challenges.created_by = auth.uid()
    )
  );

-- Policy: Users can insert themselves as participants
CREATE POLICY "Users can insert own participation"
  ON public.challenge_participants
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- Policy: Challenge creators can insert participants
CREATE POLICY "Challenge creators can insert participants"
  ON public.challenge_participants
  FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.challenges
      WHERE challenges.id = challenge_participants.challenge_id
      AND challenges.created_by = auth.uid()
    )
  );

-- Policy: Users can update their own participation status
CREATE POLICY "Users can update own participation"
  ON public.challenge_participants
  FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Policy: Challenge creators can update participant status
CREATE POLICY "Challenge creators can update participants"
  ON public.challenge_participants
  FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.challenges
      WHERE challenges.id = challenge_participants.challenge_id
      AND challenges.created_by = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.challenges
      WHERE challenges.id = challenge_participants.challenge_id
      AND challenges.created_by = auth.uid()
    )
  );

