-- =====================================================
-- FIX: Allow participants to update challenges
-- =====================================================
-- Problem: Only creator can update challenges, but when
-- receiver accepts, they need to update status to 'active'.
-- =====================================================

-- Drop the restrictive policy
DROP POLICY IF EXISTS "challenges_update_policy" ON challenges;

-- Create new policy that allows creator OR participants to update
CREATE POLICY "challenges_update_policy"
ON challenges
FOR UPDATE
USING (
    created_by = auth.uid()
    OR
    is_challenge_participant(id)
)
WITH CHECK (
    created_by = auth.uid()
    OR
    is_challenge_participant(id)
);

-- Verify
SELECT policyname, cmd FROM pg_policies WHERE tablename = 'challenges' AND cmd = 'UPDATE';

