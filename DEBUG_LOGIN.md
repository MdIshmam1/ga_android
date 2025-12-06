# Debug Login Issues

## Quick Checks

1. **Check Edge Function Logs:**
   - Go to: https://supabase.com/dashboard/project/tgtzvuvujyeyhzcruzwe/functions
   - Click `update-password` → View Logs
   - Look for recent password updates and any errors

2. **Check User Status in Supabase:**
   - Go to: https://supabase.com/dashboard/project/tgtzvuvujyeyhzcruzwe/auth/users
   - Find the user who reset their password
   - Check:
     - Is `email_confirmed_at` set? (should have a timestamp)
     - What's the `last_sign_in_at`? (should be recent if login worked)
     - Any error messages?

3. **Test with Console Logs:**
   - When you try to log in, check the console/terminal
   - Look for `[AuthService] Sign in error:` messages
   - What's the exact error message?

4. **Test Regular Login (No Password Reset):**
   - Try logging in with an account that hasn't reset password
   - Does that work? This will tell us if it's a general login issue or specific to password reset

## Common Issues

### Issue 1: Password Update Not Working
**Symptom:** Password reset says success but login fails
**Check:** Edge Function logs for `update-password` function
**Solution:** May need to verify the admin API call is working

### Issue 2: Email Confirmation Required
**Symptom:** Login fails with "Email not confirmed" error
**Check:** User's `email_confirmed_at` field in Supabase Dashboard
**Solution:** Ensure email is confirmed after password reset

### Issue 3: Password Not Propagated
**Symptom:** Password update succeeds but login still fails
**Check:** Wait a few seconds and try again (sometimes there's a delay)
**Solution:** May need to add a small delay or verify password was actually updated

