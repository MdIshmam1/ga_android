-- =====================================================
-- PROCESS EXPIRED CHALLENGES FUNCTION
-- =====================================================
-- SQL function to automatically process expired challenges:
-- - Determines winners for VS mode challenges
-- - Checks completion for CO-OP mode challenges
-- - Updates challenge status, participant results, and progress
-- - Returns JSON array of processed challenge IDs
-- =====================================================

-- Create function to process expired challenges
CREATE OR REPLACE FUNCTION process_expired_challenges(p_user_id UUID DEFAULT NULL)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_challenge RECORD;
  v_participant RECORD;
  v_progress RECORD;
  v_winner_id UUID;
  v_top_reps INTEGER;
  v_is_tie BOOLEAN;
  v_all_completed BOOLEAN;
  v_result JSON;
  v_results JSON[] := ARRAY[]::JSON[];
  v_participant_reps JSON[];
  v_top_participants UUID[];
  v_final_result TEXT;
  v_progress_status TEXT;
BEGIN
  -- Find expired challenges that need processing
  FOR v_challenge IN
    SELECT c.*
    FROM challenges c
    WHERE c.deadline < NOW()
      AND c.status IN ('active', 'pending')
      AND (p_user_id IS NULL OR EXISTS (
        SELECT 1 FROM challenge_participants cp
        WHERE cp.challenge_id = c.id
          AND cp.user_id = p_user_id
          AND cp.status = 'accepted'
      ))
    ORDER BY c.deadline ASC
  LOOP
    -- Skip if already processed (idempotency check)
    IF v_challenge.status NOT IN ('active', 'pending') THEN
      CONTINUE;
    END IF;

    -- Get all accepted participants
    SELECT ARRAY_AGG(cp.user_id)
    INTO v_top_participants
    FROM challenge_participants cp
    WHERE cp.challenge_id = v_challenge.id
      AND cp.status = 'accepted'
      AND (cp.resigned IS NULL OR cp.resigned = false);

    -- Skip if no participants
    IF v_top_participants IS NULL OR array_length(v_top_participants, 1) = 0 THEN
      -- Mark challenge as expired with no participants
      UPDATE challenges
      SET status = 'expired',
          end_reason = 'expired'
      WHERE id = v_challenge.id;
      
      v_result := json_build_object(
        'challenge_id', v_challenge.id,
        'status', 'expired',
        'reason', 'no_participants'
      );
      v_results := array_append(v_results, v_result);
      CONTINUE;
    END IF;

    -- Process based on challenge mode
    IF v_challenge.mode = 'vs' THEN
      -- VS MODE: Determine winner (most reps)
      v_winner_id := NULL;
      v_top_reps := 0;
      v_is_tie := false;
      v_participant_reps := ARRAY[]::JSON[];

      -- Get reps for each participant
      FOR v_participant IN
        SELECT cp.user_id, COALESCE(SUM(cpr.reps_completed), 0) as total_reps
        FROM challenge_participants cp
        LEFT JOIN challenge_progress cpr ON cpr.challenge_id = cp.challenge_id 
          AND cpr.user_id = cp.user_id
        WHERE cp.challenge_id = v_challenge.id
          AND cp.status = 'accepted'
          AND (cp.resigned IS NULL OR cp.resigned = false)
        GROUP BY cp.user_id
        ORDER BY total_reps DESC
      LOOP
        v_participant_reps := array_append(v_participant_reps, 
          json_build_object('user_id', v_participant.user_id, 'reps', v_participant.total_reps));
        
        IF v_participant.total_reps > v_top_reps THEN
          v_top_reps := v_participant.total_reps;
          v_winner_id := v_participant.user_id;
          v_is_tie := false;
        ELSIF v_participant.total_reps = v_top_reps AND v_top_reps > 0 THEN
          -- Multiple participants with same top reps = tie
          v_is_tie := true;
          v_winner_id := NULL;
        END IF;
      END LOOP;

      -- Update challenge status
      UPDATE challenges
      SET status = 'completed',
          winner_id = v_winner_id,
          end_reason = CASE 
            WHEN v_is_tie THEN 'completed'
            ELSE 'completed'
          END
      WHERE id = v_challenge.id;

      -- Update participant final results and progress status
      FOR v_participant IN
        SELECT cp.user_id, COALESCE(SUM(cpr.reps_completed), 0) as total_reps
        FROM challenge_participants cp
        LEFT JOIN challenge_progress cpr ON cpr.challenge_id = cp.challenge_id 
          AND cpr.user_id = cp.user_id
        WHERE cp.challenge_id = v_challenge.id
          AND cp.status = 'accepted'
        GROUP BY cp.user_id
      LOOP
        -- Determine final result
        IF v_is_tie AND v_participant.total_reps = v_top_reps THEN
          v_final_result := 'draw';
          v_progress_status := 'completed';
        ELSIF v_participant.user_id = v_winner_id AND NOT v_is_tie THEN
          v_final_result := 'win';
          v_progress_status := 'completed';
        ELSE
          v_final_result := 'loss';
          v_progress_status := 'failed';
        END IF;

        -- Update challenge_participants
        UPDATE challenge_participants
        SET final_result = v_final_result
        WHERE challenge_id = v_challenge.id
          AND user_id = v_participant.user_id;

        -- Update or create challenge_progress
        INSERT INTO challenge_progress (challenge_id, user_id, reps_completed, status)
        VALUES (v_challenge.id, v_participant.user_id, v_participant.total_reps, v_progress_status)
        ON CONFLICT (challenge_id, user_id)
        DO UPDATE SET
          status = v_progress_status,
          reps_completed = v_participant.total_reps,
          updated_at = NOW();
      END LOOP;

      v_result := json_build_object(
        'challenge_id', v_challenge.id,
        'status', 'completed',
        'mode', 'vs',
        'winner_id', v_winner_id,
        'is_tie', v_is_tie,
        'top_reps', v_top_reps
      );
      v_results := array_append(v_results, v_result);

    ELSIF v_challenge.mode = 'coop' THEN
      -- CO-OP MODE: Check if all participants completed target
      v_all_completed := true;

      -- Check each participant
      FOR v_participant IN
        SELECT cp.user_id, COALESCE(SUM(cpr.reps_completed), 0) as total_reps
        FROM challenge_participants cp
        LEFT JOIN challenge_progress cpr ON cpr.challenge_id = cp.challenge_id 
          AND cpr.user_id = cp.user_id
        WHERE cp.challenge_id = v_challenge.id
          AND cp.status = 'accepted'
          AND (cp.resigned IS NULL OR cp.resigned = false)
        GROUP BY cp.user_id
      LOOP
        IF v_participant.total_reps < COALESCE(v_challenge.target_reps, 0) THEN
          v_all_completed := false;
          EXIT;
        END IF;
      END LOOP;

      -- Update challenge status
      IF v_all_completed THEN
        UPDATE challenges
        SET status = 'completed',
            end_reason = 'completed'
        WHERE id = v_challenge.id;

        -- Update all participants to completed
        UPDATE challenge_participants
        SET final_result = 'win'
        WHERE challenge_id = v_challenge.id
          AND status = 'accepted'
          AND (resigned IS NULL OR resigned = false);

        -- Update progress status
        FOR v_participant IN
          SELECT cp.user_id, COALESCE(SUM(cpr.reps_completed), 0) as total_reps
          FROM challenge_participants cp
          LEFT JOIN challenge_progress cpr ON cpr.challenge_id = cp.challenge_id 
            AND cpr.user_id = cp.user_id
          WHERE cp.challenge_id = v_challenge.id
            AND cp.status = 'accepted'
          GROUP BY cp.user_id
        LOOP
          INSERT INTO challenge_progress (challenge_id, user_id, reps_completed, status)
          VALUES (v_challenge.id, v_participant.user_id, v_participant.total_reps, 'completed')
          ON CONFLICT (challenge_id, user_id)
          DO UPDATE SET
            status = 'completed',
            reps_completed = v_participant.total_reps,
            updated_at = NOW();
        END LOOP;

        v_result := json_build_object(
          'challenge_id', v_challenge.id,
          'status', 'completed',
          'mode', 'coop',
          'all_completed', true
        );
      ELSE
        -- Deadline passed, not all completed = failed
        UPDATE challenges
        SET status = 'expired',
            end_reason = 'expired'
        WHERE id = v_challenge.id;

        -- Update all participants to failed
        UPDATE challenge_participants
        SET final_result = 'loss'
        WHERE challenge_id = v_challenge.id
          AND status = 'accepted'
          AND (resigned IS NULL OR resigned = false);

        -- Update progress status
        FOR v_participant IN
          SELECT cp.user_id, COALESCE(SUM(cpr.reps_completed), 0) as total_reps
          FROM challenge_participants cp
          LEFT JOIN challenge_progress cpr ON cpr.challenge_id = cp.challenge_id 
            AND cpr.user_id = cp.user_id
          WHERE cp.challenge_id = v_challenge.id
            AND cp.status = 'accepted'
          GROUP BY cp.user_id
        LOOP
          INSERT INTO challenge_progress (challenge_id, user_id, reps_completed, status)
          VALUES (v_challenge.id, v_participant.user_id, v_participant.total_reps, 'failed')
          ON CONFLICT (challenge_id, user_id)
          DO UPDATE SET
            status = 'failed',
            reps_completed = v_participant.total_reps,
            updated_at = NOW();
        END LOOP;

        v_result := json_build_object(
          'challenge_id', v_challenge.id,
          'status', 'expired',
          'mode', 'coop',
          'all_completed', false
        );
      END IF;

      v_results := array_append(v_results, v_result);
    END IF;
  END LOOP;

  -- Return JSON array of results
  RETURN json_build_object(
    'processed_count', array_length(v_results, 1),
    'results', v_results
  );
END;
$$;

-- Add comment
COMMENT ON FUNCTION process_expired_challenges IS 'Processes expired challenges: determines winners (VS mode), checks completion (CO-OP mode), and updates all related statuses. Accepts optional user_id to process only that user''s challenges.';

-- Grant execute permission to authenticated users (for client-side calls)
-- Note: Function has one parameter with default, so we grant on the UUID signature
GRANT EXECUTE ON FUNCTION process_expired_challenges(UUID) TO authenticated;

-- Add index on deadline for performance (if not exists)
CREATE INDEX IF NOT EXISTS idx_challenges_deadline_status 
ON challenges(deadline, status) 
WHERE deadline IS NOT NULL AND status IN ('active', 'pending');

