-- Fix infinite recursion in challenge_participants RLS policies (Version 2)
-- Run this in Supabase SQL Editor
-- This version uses simpler policies that avoid any potential recursion

-- First, disable RLS temporarily to drop all policies
ALTER TABLE public.challenge_participants DISABLE ROW LEVEL SECURITY;

-- Drop ALL existing policies (in case there are more than we know about)
DO $$ 
DECLARE
    r RECORD;
BEGIN
    FOR r IN (SELECT policyname FROM pg_policies WHERE tablename = 'challenge_participants' AND schemaname = 'public') LOOP
        EXECUTE 'DROP POLICY IF EXISTS "' || r.policyname || '" ON public.challenge_participants';
    END LOOP;
END $$;

-- Re-enable RLS
ALTER TABLE public.challenge_participants ENABLE ROW LEVEL SECURITY;

-- Create very simple, non-recursive policies
-- Policy 1: Users can SELECT their own participation records
CREATE POLICY "select_own_participation"
  ON public.challenge_participants
  FOR SELECT
  USING (auth.uid() = user_id);

-- Policy 2: Users can SELECT participation records for challenges they created
-- This uses a direct join check without recursion
CREATE POLICY "select_own_challenge_participants"
  ON public.challenge_participants
  FOR SELECT
  USING (
    challenge_id IN (
      SELECT id FROM public.challenges WHERE created_by = auth.uid()
    )
  );

-- Policy 3: Users can INSERT themselves as participants
CREATE POLICY "insert_own_participation"
  ON public.challenge_participants
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- Policy 4: Challenge creators can INSERT participants
CREATE POLICY "insert_challenge_participants"
  ON public.challenge_participants
  FOR INSERT
  WITH CHECK (
    challenge_id IN (
      SELECT id FROM public.challenges WHERE created_by = auth.uid()
    )
  );

-- Policy 5: Users can UPDATE their own participation
CREATE POLICY "update_own_participation"
  ON public.challenge_participants
  FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Policy 6: Challenge creators can UPDATE participants
CREATE POLICY "update_challenge_participants"
  ON public.challenge_participants
  FOR UPDATE
  USING (
    challenge_id IN (
      SELECT id FROM public.challenges WHERE created_by = auth.uid()
    )
  )
  WITH CHECK (
    challenge_id IN (
      SELECT id FROM public.challenges WHERE created_by = auth.uid()
    )
  );

