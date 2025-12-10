-- Migration: Fix notification preferences trigger to handle missing table gracefully
-- This makes the trigger resilient if the notification_preferences table doesn't exist yet
-- Prevents signup failures when the table hasn't been created

-- Make trigger function resilient to missing table
CREATE OR REPLACE FUNCTION create_default_notification_preferences()
RETURNS TRIGGER AS $$
BEGIN
  -- Check if table exists before inserting
  IF EXISTS (
    SELECT 1 
    FROM information_schema.tables 
    WHERE table_schema = 'public' 
    AND table_name = 'notification_preferences'
  ) THEN
    INSERT INTO notification_preferences (user_id)
    VALUES (NEW.id)
    ON CONFLICT (user_id) DO NOTHING;
  END IF;
  RETURN NEW;
EXCEPTION
  WHEN OTHERS THEN
    -- Log error but don't fail the transaction
    -- This allows user signup to succeed even if notification preferences can't be created
    RAISE WARNING 'Could not create notification preferences for user %: %', NEW.id, SQLERRM;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Recreate the trigger to ensure it uses the updated function
DROP TRIGGER IF EXISTS create_notification_preferences_for_new_user ON users;
CREATE TRIGGER create_notification_preferences_for_new_user
  AFTER INSERT ON users
  FOR EACH ROW
  EXECUTE FUNCTION create_default_notification_preferences();

COMMENT ON FUNCTION create_default_notification_preferences() IS 
  'Creates default notification preferences for new users. Handles missing table gracefully to prevent signup failures.';

