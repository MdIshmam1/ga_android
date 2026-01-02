-- Fix: Allow challenge participants to view each other's progress
-- This fixes the issue where UserB cannot see UserA's progress in challenge modals

-- Step 1: Drop the restrictive policy that only allows users to view their own progress
DROP POLICY IF EXISTS "Users can view own challenge progress" ON public.challenge_progress;

-- Step 2: Create a new policy that allows participants to see all progress for challenges they're in
CREATE POLICY "Challenge participants can view all progress"
  ON public.challenge_progress
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1
      FROM public.challenge_participants cp
      WHERE cp.challenge_id = challenge_progress.challenge_id
        AND cp.user_id = auth.uid()
        AND cp.status = 'accepted'
    )
  );

-- Step 3: Add comment explaining the policy
COMMENT ON POLICY "Challenge participants can view all progress" ON public.challenge_progress IS 
  'Allows users who are accepted participants in a challenge to view all participants progress for that challenge';

