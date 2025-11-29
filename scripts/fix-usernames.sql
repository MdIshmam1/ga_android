-- Script to fix existing usernames with spaces
-- Run this in your Supabase SQL Editor
-- 
-- This script:
-- 1. Finds all usernames with spaces
-- 2. Replaces spaces with underscores
-- 3. Handles duplicates by appending numbers

DO $$
DECLARE
  user_record RECORD;
  new_username TEXT;
  counter INTEGER;
BEGIN
  -- Loop through all users with spaces in username
  FOR user_record IN 
    SELECT id, username, email 
    FROM users 
    WHERE username IS NOT NULL 
    AND username LIKE '% %'
  LOOP
    -- Replace spaces with underscores
    new_username := REPLACE(user_record.username, ' ', '_');
    
    -- Check if new username already exists
    counter := 1;
    WHILE EXISTS (
      SELECT 1 FROM users 
      WHERE username = new_username 
      AND id != user_record.id
    ) LOOP
      new_username := REPLACE(user_record.username, ' ', '_') || counter::TEXT;
      counter := counter + 1;
    END LOOP;
    
    -- Update the username
    UPDATE users 
    SET username = new_username 
    WHERE id = user_record.id;
    
    RAISE NOTICE 'Updated user %: % -> %', user_record.email, user_record.username, new_username;
  END LOOP;
END $$;

-- Verify the changes
SELECT id, email, username 
FROM users 
WHERE username IS NOT NULL 
ORDER BY username;

