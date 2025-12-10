# Troubleshooting Anonymous User Creation

## Current Error
The Edge Function `create-anonymous-user` is returning:
```
"Database error creating new user"
```

## Steps to Debug

### 1. Check Supabase Dashboard Logs
1. Go to: https://supabase.com/dashboard/project/tgtzvuvujyeyhzcruzwe/logs/edge-functions
2. Look for the `create-anonymous-user` function logs
3. Check for the actual database error message (should show constraint violations, RLS errors, etc.)

### 2. Check Database Constraints
Run this in Supabase SQL Editor to see all constraints on the users table:
```sql
SELECT 
  conname AS constraint_name,
  contype AS constraint_type,
  pg_get_constraintdef(oid) AS constraint_definition
FROM pg_constraint
WHERE conrelid = 'users'::regclass
ORDER BY contype, conname;
```

### 3. Check for Required Columns
Run this to see all columns and their NOT NULL constraints:
```sql
SELECT 
  column_name,
  data_type,
  is_nullable,
  column_default
FROM information_schema.columns
WHERE table_name = 'users'
ORDER BY ordinal_position;
```

### 4. Test Manual Insert
Try manually inserting a test user to see the exact error:
```sql
-- Replace with a test UUID
INSERT INTO users (
  id,
  email,
  username,
  is_anonymous,
  device_id,
  last_activity_at
) VALUES (
  '00000000-0000-0000-0000-000000000001'::uuid,
  'test@example.com',
  'User_00000000',
  true,
  'test-device-id',
  NOW()
);
```

### 5. Check RLS Policies
Even with service role, check if there are any blocking policies:
```sql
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
WHERE tablename = 'users';
```

### 6. Check Triggers
See if any triggers are failing:
```sql
SELECT 
  trigger_name,
  event_manipulation,
  event_object_table,
  action_statement,
  action_timing
FROM information_schema.triggers
WHERE event_object_table = 'users';
```

## Most Likely Issues

1. **Username Collision**: The generated username `User_${userId.slice(0, 8)}` might already exist
   - **Fix**: Add a unique suffix or check for existing usernames

2. **Missing Required Column**: A column might be NOT NULL without a default
   - **Fix**: Check the schema and provide all required columns

3. **Trigger Failure**: A trigger on the users table might be failing
   - **Fix**: Check trigger logs and fix the trigger logic

4. **RLS Policy**: Even with service role, a policy might be blocking
   - **Fix**: Ensure service role key is being used correctly

## Next Steps

1. Check the Supabase Dashboard logs for the actual error
2. Run the diagnostic queries above
3. Share the results to fix the specific issue

