# Challenge Completion System Setup Guide

This guide will help you set up the automatic challenge completion system that processes expired challenges and sends notifications.

## Architecture

```
Layer 1: External Cron (Every 15 min)
  cron-job.org (free)
    ↓
  Supabase Edge Function
    ↓
  SQL Function: process_expired_challenges()

Layer 2: Client Fallback (On App Open)
  User opens app
    ↓
  Check: "Do I have expired challenges?"
    ↓
  If yes → Call SQL function for those challenges
```

## Step 1: Deploy the Edge Function

1. **Make sure you're logged into Supabase CLI:**
   ```bash
   supabase login
   ```

2. **Link your project (if not already linked):**
   ```bash
   cd /Users/garysihota/Desktop/WorkoutTracker
   supabase link --project-ref YOUR_PROJECT_REF
   ```

3. **Set required environment variables (secrets):**
   ```bash
   # Set Supabase Service Role Key (get from Dashboard → Project Settings → API)
   supabase secrets set SUPABASE_SERVICE_ROLE_KEY=your_service_role_key_here
   
   # Set Supabase URL
   supabase secrets set SUPABASE_URL=https://your-project-ref.supabase.co
   ```

4. **Deploy the Edge Function:**
   ```bash
   supabase functions deploy process-challenge-deadlines
   ```

5. **Verify deployment:**
   - Go to Supabase Dashboard → Edge Functions
   - You should see `process-challenge-deadlines` listed
   - Click on it to view logs

## Step 2: Set Up Cron Job (cron-job.org)

1. **Sign up for free account:**
   - Go to https://cron-job.org
   - Create a free account

2. **Create a new cron job:**
   - Click "Create cronjob"
   - **Title**: "Process Challenge Deadlines"
   - **Address (URL)**: `https://YOUR_PROJECT_REF.supabase.co/functions/v1/process-challenge-deadlines`
   - **Request method**: POST
   - **Request headers**:
     - `Authorization: Bearer YOUR_SERVICE_ROLE_KEY`
     - `Content-Type: application/json`
   - **Request body**: `{}` (empty JSON object)
   - **Schedule**: `*/15 * * * *` (every 15 minutes)
   - **Activate**: Yes

3. **Test the cron job:**
   - Click "Run now" to test manually
   - Check the logs in Supabase Dashboard → Edge Functions → process-challenge-deadlines → Logs
   - You should see successful execution

## Step 3: Test the System

### Test SQL Function Directly:
```sql
-- Process all expired challenges
SELECT process_expired_challenges();

-- Process for a specific user
SELECT process_expired_challenges('user-id-here');
```

### Test Edge Function:
```bash
curl -X POST \
  https://YOUR_PROJECT_REF.supabase.co/functions/v1/process-challenge-deadlines \
  -H "Authorization: Bearer YOUR_SERVICE_ROLE_KEY" \
  -H "Content-Type: application/json" \
  -d '{}'
```

### Test Client-Side:
1. Open the app
2. Navigate to HomeScreen or FriendsScreen
3. The app will automatically check for expired challenges on focus
4. Check the console logs for: `[SocialService] Processed X expired challenges for user`

## What Happens When a Challenge Expires?

### VS Mode:
1. SQL function determines winner (most reps)
2. Handles ties (no winner if multiple participants have same top reps)
3. Updates challenge status to 'completed'
4. Updates participant `final_result` (win/loss/draw)
5. Edge Function sends notifications:
   - Winner: "🏅 You Won!"
   - Loser: "Challenge Complete" (with winner name)
   - Tie: "Challenge Ended - Draw!"

### CO-OP Mode:
1. SQL function checks if all participants completed target
2. If all completed: status = 'completed', all get 'win'
3. If deadline passed without completion: status = 'expired', all get 'loss'
4. Edge Function sends notifications:
   - Win: "🤝 Co-op Challenge Complete!"
   - Loss: "Challenge Expired"

## Monitoring

### View Edge Function Logs:
```bash
supabase functions logs process-challenge-deadlines
```

Or in Dashboard:
- Supabase Dashboard → Edge Functions → process-challenge-deadlines → Logs

### Check Processed Challenges:
```sql
-- View recently completed challenges
SELECT id, mode, status, winner_id, end_reason, deadline
FROM challenges
WHERE status IN ('completed', 'expired')
ORDER BY deadline DESC
LIMIT 20;
```

### Check Notifications Sent:
```sql
-- View recent challenge completion notifications
SELECT id, user_id, type, title, message, created_at
FROM notifications
WHERE type = 'social_challenge_win'
ORDER BY created_at DESC
LIMIT 20;
```

## Troubleshooting

### Edge Function not being called:
- Check cron-job.org dashboard - is the job active?
- Check cron job logs in cron-job.org
- Verify the URL is correct
- Verify the Authorization header has the correct service role key

### Challenges not being processed:
- Check SQL function exists: `SELECT process_expired_challenges();`
- Check if challenges have passed deadlines: `SELECT * FROM challenges WHERE deadline < NOW() AND status IN ('active', 'pending');`
- Check Edge Function logs for errors

### Notifications not being sent:
- Check Edge Function logs
- Verify notifications table has proper RLS policies
- Check if users have notification preferences enabled

### Client-side not working:
- Check console logs for errors
- Verify `checkExpiredChallenges()` is being called on app focus
- Check if user is authenticated

## Next Steps

1. ✅ SQL function created and tested
2. ✅ Edge Function created
3. ⏳ Deploy Edge Function
4. ⏳ Set up cron-job.org
5. ⏳ Test end-to-end flow
6. ⏳ Monitor for a few days to ensure it's working correctly

