-- Fix infinite recursion in challenge_participants RLS policies (Version 3)
-- Run this in Supabase SQL Editor
-- This version creates a helper function to avoid RLS recursion

-- Step 1: Drop all existing policies
ALTER TABLE public.challenge_participants DISABLE ROW LEVEL SECURITY;

DO $$ 
DECLARE
    r RECORD;
BEGIN
    FOR r IN (SELECT policyname FROM pg_policies WHERE tablename = 'challenge_participants' AND schemaname = 'public') LOOP
        EXECUTE 'DROP POLICY IF EXISTS "' || r.policyname || '" ON public.challenge_participants';
    END LOOP;
END $$;

ALTER TABLE public.challenge_participants ENABLE ROW LEVEL SECURITY;

-- Step 2: Create a helper function that checks challenge ownership without recursion
CREATE OR REPLACE FUNCTION public.is_challenge_creator(challenge_uuid UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.challenges
    WHERE id = challenge_uuid
    AND created_by = auth.uid()
  );
END;
$$;

-- Step 3: Create simple, non-recursive policies using the helper function
CREATE POLICY "select_own_participation"
  ON public.challenge_participants
  FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "select_own_challenge_participants"
  ON public.challenge_participants
  FOR SELECT
  USING (public.is_challenge_creator(challenge_id));

CREATE POLICY "insert_own_participation"
  ON public.challenge_participants
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "insert_challenge_participants"
  ON public.challenge_participants
  FOR INSERT
  WITH CHECK (public.is_challenge_creator(challenge_id));

CREATE POLICY "update_own_participation"
  ON public.challenge_participants
  FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "update_challenge_participants"
  ON public.challenge_participants
  FOR UPDATE
  USING (public.is_challenge_creator(challenge_id))
  WITH CHECK (public.is_challenge_creator(challenge_id));

