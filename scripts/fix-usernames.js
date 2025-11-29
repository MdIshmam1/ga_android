/**
 * Script to fix existing usernames with spaces
 * Run this in your Supabase SQL editor or via a migration
 * 
 * This script:
 * 1. Finds all usernames with spaces
 * 2. Replaces spaces with underscores
 * 3. Handles duplicates by appending numbers
 * 
 * To run manually in Supabase SQL Editor:
 * Copy the SQL below and execute it
 */

const SQL_SCRIPT = `
-- Fix usernames with spaces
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
`;

console.log('SQL Script to fix usernames with spaces:');
console.log('==========================================');
console.log(SQL_SCRIPT);
console.log('\nTo use this script:');
console.log('1. Go to your Supabase Dashboard');
console.log('2. Navigate to SQL Editor');
console.log('3. Paste the SQL script above');
console.log('4. Click "Run" to execute');

module.exports = SQL_SCRIPT;

