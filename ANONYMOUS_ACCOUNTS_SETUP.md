# Anonymous Accounts Setup Guide

## ✅ What's Been Implemented

### 1. Database Migrations (COMPLETED)
- ✅ `add_anonymous_tracking.sql` - Added `device_id` and `last_activity_at` columns
- ✅ `create_anonymous_cleanup.sql` - Created cleanup function for 60-day inactive accounts

### 2. Edge Functions (COMPLETED)
- ✅ `create-anonymous-user` - Creates anonymous accounts with device tracking
- ✅ `cleanup-anonymous-users` - Cleans up inactive accounts

### 3. Frontend Features (COMPLETED)
- ✅ Device-based rate limiting (1 account per device)
- ✅ Activity tracking (updates on app open and workout completion)
- ✅ Upgrade prompts (prominent banner after 3 workouts)
- ✅ Workout count tracking

## 🧪 Testing the Implementation

### Test 1: Rate Limiting
1. **First time**: Complete onboarding → Should create anonymous account
2. **Close and reopen app**: Should reuse the same anonymous account (not create new one)
3. **Check database**: 
   ```sql
   SELECT id, email, device_id, last_activity_at, is_anonymous 
   FROM users 
   WHERE is_anonymous = true;
   ```
   - Should see only 1 account per device
   - `device_id` should be populated
   - `last_activity_at` should be recent

### Test 2: Activity Tracking
1. Open the app as anonymous user
2. Complete a workout
3. Check database:
   ```sql
   SELECT id, last_activity_at 
   FROM users 
   WHERE is_anonymous = true 
   ORDER BY last_activity_at DESC;
   ```
   - `last_activity_at` should update after workout

### Test 3: Upgrade Prompt
1. Complete 3 workouts as anonymous user
2. Check Home screen → Should see prominent gold banner:
   - "You've completed 3 workouts! Sign up to save your progress permanently"
3. Banner should be more prominent (gold background, border)

### Test 4: Cleanup Function (Manual Test)
Run this in Supabase SQL Editor to test cleanup:
```sql
-- First, manually set an anonymous user's last_activity_at to 61 days ago
UPDATE users 
SET last_activity_at = NOW() - INTERVAL '61 days'
WHERE is_anonymous = true 
LIMIT 1;

-- Then run the cleanup function
SELECT * FROM cleanup_inactive_anonymous_users();

-- Check results
SELECT deleted_count, deleted_user_ids FROM cleanup_inactive_anonymous_users();
```

## 📅 Setting Up Automatic Cleanup (Optional)

### Option 1: Supabase Cron (Recommended if available)
If your Supabase plan supports pg_cron, run this in SQL Editor:
```sql
-- Schedule cleanup to run daily at 2 AM UTC
SELECT cron.schedule(
  'cleanup-anonymous-users',
  '0 2 * * *', -- Daily at 2 AM UTC
  $$
  SELECT cleanup_inactive_anonymous_users();
  $$
);
```

### Option 2: External Cron Service
Use GitHub Actions, cron job, or similar to call the Edge Function daily:

**Example GitHub Actions workflow** (`.github/workflows/cleanup-anonymous.yml`):
```yaml
name: Cleanup Anonymous Users
on:
  schedule:
    - cron: '0 2 * * *' # Daily at 2 AM UTC
  workflow_dispatch: # Allow manual trigger

jobs:
  cleanup:
    runs-on: ubuntu-latest
    steps:
      - name: Call Cleanup Function
        run: |
          curl -X POST \
            -H "Authorization: Bearer YOUR_SUPABASE_ANON_KEY" \
            -H "Content-Type: application/json" \
            https://YOUR_PROJECT.supabase.co/functions/v1/cleanup-anonymous-users
```

### Option 3: Manual Cleanup
Run the Edge Function manually via Supabase Dashboard → Edge Functions → `cleanup-anonymous-users` → Invoke

## 🔍 Monitoring

### Check Anonymous User Count
```sql
SELECT COUNT(*) as anonymous_count
FROM users 
WHERE is_anonymous = true;
```

### Check Inactive Anonymous Users
```sql
SELECT 
  id, 
  email, 
  device_id,
  last_activity_at,
  created_at,
  NOW() - last_activity_at as days_inactive
FROM users 
WHERE is_anonymous = true
  AND (
    last_activity_at < NOW() - INTERVAL '60 days'
    OR (last_activity_at IS NULL AND created_at < NOW() - INTERVAL '60 days')
  )
ORDER BY last_activity_at ASC;
```

### Check Device Distribution
```sql
SELECT 
  device_id,
  COUNT(*) as account_count
FROM users 
WHERE is_anonymous = true 
  AND device_id IS NOT NULL
GROUP BY device_id
HAVING COUNT(*) > 1; -- Should return 0 rows (1 account per device)
```

## 🐛 Troubleshooting

### Issue: Multiple accounts per device
- **Check**: Device ID generation is working
- **Fix**: Clear app data and reinstall (generates new device ID)

### Issue: Cleanup not working
- **Check**: Edge Function logs in Supabase Dashboard
- **Check**: Function has proper permissions
- **Test**: Run cleanup function manually first

### Issue: Activity not updating
- **Check**: `updateLastActivity()` is being called
- **Check**: User is actually anonymous (`is_anonymous = true`)
- **Check**: Database connection is working

## 📊 Expected Behavior

1. **New User Flow**:
   - User completes onboarding → Creates anonymous account with device_id
   - User completes workout → `last_activity_at` updates
   - After 3 workouts → Prominent upgrade banner appears

2. **Returning User Flow**:
   - User opens app → Checks for existing account by device_id
   - If found → Reuses account, updates `last_activity_at`
   - If not found → Creates new account

3. **Cleanup Flow**:
   - Daily at 2 AM (if scheduled) → Cleanup function runs
   - Finds users inactive 60+ days → Deletes all related data
   - Deletes from `auth.users` via Admin API

## ✅ Next Steps

1. **Test the implementation** using the test cases above
2. **Set up cleanup schedule** (choose one of the options)
3. **Monitor** anonymous user count and cleanup effectiveness
4. **Adjust** cleanup interval if needed (currently 60 days)

Everything is ready to go! The system will now:
- ✅ Prevent spam accounts (1 per device)
- ✅ Track activity automatically
- ✅ Prompt users to upgrade after 3 workouts
- ✅ Clean up inactive accounts after 60 days

