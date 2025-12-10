-- Create function to cleanup inactive anonymous users after 60 days
-- This function deletes anonymous users and all their related data

CREATE OR REPLACE FUNCTION cleanup_inactive_anonymous_users()
RETURNS TABLE(deleted_count INTEGER, deleted_user_ids UUID[]) AS $$
DECLARE
  deleted_ids UUID[];
  deleted_count INTEGER;
BEGIN
  -- Find anonymous users inactive for 60+ days
  -- Use COALESCE to handle NULL last_activity_at (treat as created_at)
  WITH inactive_users AS (
    SELECT id
    FROM users
    WHERE is_anonymous = true
      AND (
        last_activity_at < NOW() - INTERVAL '60 days'
        OR (last_activity_at IS NULL AND created_at < NOW() - INTERVAL '60 days')
      )
  )
  SELECT ARRAY_AGG(id), COUNT(*)
  INTO deleted_ids, deleted_count
  FROM inactive_users;

  -- If no users to delete, return early
  IF deleted_ids IS NULL OR array_length(deleted_ids, 1) = 0 THEN
    RETURN QUERY SELECT 0, ARRAY[]::UUID[];
    RETURN;
  END IF;

  -- Delete related data in correct order (respecting foreign key constraints)
  
  -- 1. Delete challenge history
  DELETE FROM challenge_history
  WHERE user_id = ANY(deleted_ids);

  -- 2. Delete challenge progress
  DELETE FROM challenge_progress
  WHERE user_id = ANY(deleted_ids);

  -- 3. Delete challenge participants
  DELETE FROM challenge_participants
  WHERE user_id = ANY(deleted_ids);

  -- 4. Delete challenges created by these users
  DELETE FROM challenges
  WHERE created_by = ANY(deleted_ids);

  -- 5. Delete workout sets
  DELETE FROM workout_sets
  WHERE workout_sessions_id IN (
    SELECT id FROM workout_sessions WHERE user_id = ANY(deleted_ids)
  );

  -- 6. Delete workout sessions
  DELETE FROM workout_sessions
  WHERE user_id = ANY(deleted_ids);

  -- 7. Delete daily challenge completions
  DELETE FROM daily_challenge_completions
  WHERE user_id = ANY(deleted_ids);

  -- 8. Delete user achievements
  DELETE FROM user_achievements
  WHERE user_id = ANY(deleted_ids);

  -- 9. Delete notifications
  DELETE FROM notifications
  WHERE user_id = ANY(deleted_ids);

  -- 10. Delete notification preferences
  DELETE FROM notification_preferences
  WHERE user_id = ANY(deleted_ids);

  -- 11. Delete device tokens
  DELETE FROM device_tokens
  WHERE user_id = ANY(deleted_ids);

  -- 12. Delete friend relationships
  DELETE FROM friend_requests
  WHERE requester_id = ANY(deleted_ids) OR addressee_id = ANY(deleted_ids);

  DELETE FROM group_members
  WHERE user_id = ANY(deleted_ids);

  -- 13. Delete user profile
  DELETE FROM users
  WHERE id = ANY(deleted_ids);

  -- Note: auth.users deletion must be done via Admin API or Supabase Dashboard
  -- This function only deletes from public.users and related tables

  RETURN QUERY SELECT deleted_count, deleted_ids;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Grant execute permission to authenticated users (or service role)
GRANT EXECUTE ON FUNCTION cleanup_inactive_anonymous_users() TO authenticated;
GRANT EXECUTE ON FUNCTION cleanup_inactive_anonymous_users() TO service_role;

-- Add comment
COMMENT ON FUNCTION cleanup_inactive_anonymous_users() IS 'Deletes anonymous users inactive for 60+ days and all their related data. Returns count and IDs of deleted users. Note: auth.users deletion must be done separately via Admin API.';

