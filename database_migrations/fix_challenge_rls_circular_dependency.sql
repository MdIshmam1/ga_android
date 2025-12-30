-- =====================================================
-- FIX: Circular Dependency in RLS Policies
-- =====================================================
-- Problem: challenges and challenge_participants policies
-- reference each other, causing infinite recursion.
--
-- Solution: Use SECURITY DEFINER functions that bypass RLS
-- =====================================================

-- =====================================================
-- STEP 1: Drop ALL existing policies on both tables
-- =====================================================

-- Drop challenge_participants policies
DROP POLICY IF EXISTS "Users can delete challenge participations" ON challenge_participants;
DROP POLICY IF EXISTS "Users can insert challenge participations" ON challenge_participants;
DROP POLICY IF EXISTS "Users can update their own participation" ON challenge_participants;
DROP POLICY IF EXISTS "Users can view all participants in their challenges" ON challenge_participants;
DROP POLICY IF EXISTS "select_own_participation" ON challenge_participants;
DROP POLICY IF EXISTS "select_own_challenge_participants" ON challenge_participants;
DROP POLICY IF EXISTS "insert_challenge_participants" ON challenge_participants;
DROP POLICY IF EXISTS "insert_own_participation" ON challenge_participants;
DROP POLICY IF EXISTS "update_challenge_participants" ON challenge_participants;
DROP POLICY IF EXISTS "update_own_participation" ON challenge_participants;

-- Drop challenges policies
DROP POLICY IF EXISTS "Users can view challenges they're part of" ON challenges;
DROP POLICY IF EXISTS "Users can create challenges" ON challenges;
DROP POLICY IF EXISTS "Challenge creators can update" ON challenges;
DROP POLICY IF EXISTS "Users can view their own challenges" ON challenges;
DROP POLICY IF EXISTS "select_own_challenges" ON challenges;

-- =====================================================
-- STEP 2: Drop existing functions (we'll recreate them)
-- =====================================================
DROP FUNCTION IF EXISTS is_challenge_participant(uuid);
DROP FUNCTION IF EXISTS is_challenge_creator(uuid);

-- =====================================================
-- STEP 3: Create SECURITY DEFINER functions
-- These bypass RLS to prevent recursion
-- =====================================================

-- Function to check if current user is a participant in a challenge
CREATE OR REPLACE FUNCTION is_challenge_participant(p_challenge_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM challenge_participants
    WHERE challenge_id = p_challenge_id
    AND user_id = auth.uid()
  );
$$;

-- Function to check if current user created a challenge
CREATE OR REPLACE FUNCTION is_challenge_creator(p_challenge_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM challenges
    WHERE id = p_challenge_id
    AND created_by = auth.uid()
  );
$$;

-- =====================================================
-- STEP 4: Create new RLS policies for CHALLENGES table
-- =====================================================

-- SELECT: User can see challenges they created OR are a participant in
CREATE POLICY "challenges_select_policy"
ON challenges
FOR SELECT
USING (
    created_by = auth.uid()
    OR
    is_challenge_participant(id)
);

-- INSERT: Users can create challenges (must set themselves as creator)
CREATE POLICY "challenges_insert_policy"
ON challenges
FOR INSERT
WITH CHECK (created_by = auth.uid());

-- UPDATE: Only creator can update
CREATE POLICY "challenges_update_policy"
ON challenges
FOR UPDATE
USING (created_by = auth.uid())
WITH CHECK (created_by = auth.uid());

-- DELETE: Only creator can delete
CREATE POLICY "challenges_delete_policy"
ON challenges
FOR DELETE
USING (created_by = auth.uid());

-- =====================================================
-- STEP 5: Create new RLS policies for CHALLENGE_PARTICIPANTS table
-- =====================================================

-- SELECT: User can see all participants in challenges they're part of OR created
CREATE POLICY "challenge_participants_select_policy"
ON challenge_participants
FOR SELECT
USING (
    -- User can see their own participation
    user_id = auth.uid()
    OR
    -- User can see other participants if they are also a participant
    is_challenge_participant(challenge_id)
    OR
    -- User can see participants if they created the challenge
    is_challenge_creator(challenge_id)
);

-- INSERT: Creator can add participants, or user can add themselves
CREATE POLICY "challenge_participants_insert_policy"
ON challenge_participants
FOR INSERT
WITH CHECK (
    user_id = auth.uid()
    OR
    is_challenge_creator(challenge_id)
);

-- UPDATE: Users can only update their own participation status
CREATE POLICY "challenge_participants_update_policy"
ON challenge_participants
FOR UPDATE
USING (user_id = auth.uid())
WITH CHECK (user_id = auth.uid());

-- DELETE: User can delete own participation OR creator can remove participants
CREATE POLICY "challenge_participants_delete_policy"
ON challenge_participants
FOR DELETE
USING (
    user_id = auth.uid()
    OR
    is_challenge_creator(challenge_id)
);

-- =====================================================
-- STEP 6: Ensure RLS is enabled on both tables
-- =====================================================
ALTER TABLE challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE challenge_participants ENABLE ROW LEVEL SECURITY;

-- =====================================================
-- STEP 7: Verify the fix
-- =====================================================
SELECT 
    tablename,
    policyname,
    cmd
FROM pg_policies 
WHERE tablename IN ('challenges', 'challenge_participants')
ORDER BY tablename, policyname;

