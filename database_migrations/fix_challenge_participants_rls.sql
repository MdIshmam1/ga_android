-- =====================================================
-- FIX: Challenge Participants RLS Policies
-- =====================================================
-- Problem: Users can only see their own participation record,
-- but they need to see ALL participants in challenges they're part of.
-- This causes issues when:
-- 1. Checking if all participants accepted (only sees 1 participant)
-- 2. Displaying participant list in modal (only shows current user)
-- =====================================================

-- Step 1: Check current RLS policies on challenge_participants
SELECT 
    schemaname,
    tablename,
    policyname,
    permissive,
    roles,
    cmd,
    qual,
    with_check
FROM pg_policies 
WHERE tablename = 'challenge_participants';

-- =====================================================
-- Step 2: Drop existing restrictive policies (if any)
-- =====================================================
DROP POLICY IF EXISTS "Users can view their own challenge participations" ON challenge_participants;
DROP POLICY IF EXISTS "Users can view challenge participations" ON challenge_participants;
DROP POLICY IF EXISTS "Users can view all participants in their challenges" ON challenge_participants;

-- =====================================================
-- Step 3: Create correct RLS policy
-- Users should be able to see ALL participants in challenges they are part of
-- =====================================================
CREATE POLICY "Users can view all participants in their challenges"
ON challenge_participants
FOR SELECT
USING (
    -- User can see participants if they are also a participant in the same challenge
    EXISTS (
        SELECT 1 FROM challenge_participants cp
        WHERE cp.challenge_id = challenge_participants.challenge_id
        AND cp.user_id = auth.uid()
    )
    OR
    -- Or if they created the challenge
    EXISTS (
        SELECT 1 FROM challenges c
        WHERE c.id = challenge_participants.challenge_id
        AND c.created_by = auth.uid()
    )
);

-- =====================================================
-- Step 4: Ensure INSERT policy exists (users can add themselves or be added)
-- =====================================================
DROP POLICY IF EXISTS "Users can insert challenge participations" ON challenge_participants;
CREATE POLICY "Users can insert challenge participations"
ON challenge_participants
FOR INSERT
WITH CHECK (
    -- User is being added as participant
    user_id = auth.uid()
    OR
    -- Or the challenge was created by the current user (creator can add participants)
    EXISTS (
        SELECT 1 FROM challenges c
        WHERE c.id = challenge_participants.challenge_id
        AND c.created_by = auth.uid()
    )
);

-- =====================================================
-- Step 5: Ensure UPDATE policy exists (users can update their own status)
-- =====================================================
DROP POLICY IF EXISTS "Users can update their own participation" ON challenge_participants;
CREATE POLICY "Users can update their own participation"
ON challenge_participants
FOR UPDATE
USING (user_id = auth.uid())
WITH CHECK (user_id = auth.uid());

-- =====================================================
-- Step 6: Ensure DELETE policy exists
-- =====================================================
DROP POLICY IF EXISTS "Users can delete challenge participations" ON challenge_participants;
CREATE POLICY "Users can delete challenge participations"
ON challenge_participants
FOR DELETE
USING (
    -- User can delete their own participation
    user_id = auth.uid()
    OR
    -- Or they created the challenge
    EXISTS (
        SELECT 1 FROM challenges c
        WHERE c.id = challenge_participants.challenge_id
        AND c.created_by = auth.uid()
    )
);

-- =====================================================
-- Step 7: Verify RLS is enabled
-- =====================================================
ALTER TABLE challenge_participants ENABLE ROW LEVEL SECURITY;

-- =====================================================
-- Step 8: Verify the fix by checking policies again
-- =====================================================
SELECT 
    policyname,
    cmd,
    qual
FROM pg_policies 
WHERE tablename = 'challenge_participants';

-- =====================================================
-- Step 9: Test query - should return ALL participants for a challenge
-- Replace the UUID with an actual challenge_id to test
-- =====================================================
-- SELECT * FROM challenge_participants WHERE challenge_id = 'YOUR_CHALLENGE_ID_HERE';
