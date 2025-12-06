# SMTP Configuration Troubleshooting Guide

## Error: "Error sending recovery email" (500)

This error indicates Supabase cannot send the email through your SMTP service. Follow these steps to diagnose and fix:

## Step 1: Verify Resend SMTP Settings

### In Supabase Dashboard → Project Settings → Authentication → SMTP Settings:

**Required Settings:**
```
Host: smtp.resend.com
Port: 465 (SSL) or 587 (TLS)
Username: resend
Password: re_YOUR_API_KEY_HERE
Sender email: noreply@yourdomain.com (or use Resend's test domain)
Sender name: WorkoutTracker
```

**Common Mistakes:**
- ❌ Using `smtp.resend.com:465` in the Host field (port should be separate)
- ❌ Using your Resend account email instead of `resend` as username
- ❌ Using the wrong API key format (must start with `re_`)
- ❌ Using port 25 (not supported by Resend)

**Correct Format:**
- Host: `smtp.resend.com`
- Port: `465` (recommended) or `587`
- Username: `resend` (literally the word "resend")
- Password: Your full API key starting with `re_`

## Step 2: Verify Resend API Key

1. Go to [Resend Dashboard](https://resend.com/api-keys)
2. Make sure your API key:
   - Starts with `re_`
   - Has "Send Email" permissions
   - Is not expired or revoked

3. **Test the API key** (optional, using curl):
```bash
curl -X POST 'https://api.resend.com/emails' \
  -H "Authorization: Bearer re_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "from": "onboarding@resend.dev",
    "to": "your-email@example.com",
    "subject": "Test",
    "html": "<p>Test email</p>"
  }'
```

## Step 3: Verify Domain (If Using Custom Domain)

If you're using a custom domain:

1. **In Resend Dashboard:**
   - Go to **Domains**
   - Verify your domain is verified (green checkmark)
   - Check DNS records are correct

2. **If using Resend's test domain:**
   - Use `onboarding@resend.dev` as sender email
   - This works immediately, no verification needed
   - **Note**: Test domain emails may go to spam

## Step 4: Check Email Template Syntax

### Password Reset Template

**Correct Format:**
```html
<h2>Reset Password</h2>
<p>Click the link below to reset your password:</p>
<p><a href="{{ .SiteURL }}/auth/v1/verify?token={{ .TokenHash }}&type=recovery&redirect_to=workouttracker://reset-password">Reset Password</a></p>
<p>This link will expire in 1 hour.</p>
```

**Common Template Errors:**
- ❌ Missing `{{ .SiteURL }}` or `{{ .TokenHash }}`
- ❌ Using `{{ .Token }}` instead of `{{ .TokenHash }}` (check which variable Supabase provides)
- ❌ Malformed HTML (unclosed tags, invalid characters)
- ❌ Missing `redirect_to` parameter

**To Check Available Variables:**
1. Go to Supabase Dashboard → Authentication → Email Templates
2. Click on "Reset password" template
3. Look for "Available Variables" section (usually shown in the editor)

## Step 5: Verify Redirect URLs Are Allowed

**In Supabase Dashboard → Authentication → URL Configuration:**

Make sure these are in the **Redirect URLs** list:
- `workouttracker://reset-password`
- `workouttracker://verify-email`
- `workouttracker://auth/callback` (optional, general fallback)

**Important:** Supabase will reject redirects to URLs not in this allowlist, which can cause the email send to fail.

## Step 6: Test SMTP Connection

### Option A: Use Supabase's Test Email Feature

1. Go to **Authentication** → **Email Templates**
2. Click "Send test email" (if available)
3. Check if it succeeds

### Option B: Check Supabase Logs

1. Go to **Logs** → **Postgres Logs** or **API Logs**
2. Look for SMTP-related errors
3. Common errors:
   - `535 Authentication failed` → Wrong username/password
   - `550 Invalid sender` → Sender email not verified
   - `Connection timeout` → Wrong host/port

## Step 7: Alternative - Use Resend's Test Domain

If you're having domain verification issues, use Resend's test domain temporarily:

**In Supabase SMTP Settings:**
```
Sender email: onboarding@resend.dev
```

**Note:** 
- This works immediately (no verification)
- Emails may go to spam
- Good for testing only

## Step 8: Check Supabase Status

Sometimes Supabase's email service has issues:

1. Check [Supabase Status Page](https://status.supabase.com/)
2. Check [Resend Status Page](https://status.resend.com/)

## Step 9: Verify Email Template Variables

Supabase may use different variable names. Check what's available:

**Common Variables:**
- `{{ .TokenHash }}` - Token hash for verification
- `{{ .Token }}` - Alternative token variable
- `{{ .SiteURL }}` - Your Supabase project URL
- `{{ .ConfirmationURL }}` - Pre-built confirmation URL
- `{{ .Email }}` - User's email address

**To find available variables:**
1. In Supabase email template editor
2. Look for a dropdown or list of "Available Variables"
3. Or check Supabase documentation for your project version

## Step 10: Enable SMTP Debugging (Advanced)

If you have access to Supabase logs or can enable verbose logging:

1. Check Supabase project logs for detailed SMTP errors
2. Look for connection attempts, authentication failures, etc.

## Quick Checklist

Before testing again, verify:

- [ ] Resend API key is correct (starts with `re_`)
- [ ] SMTP username is `resend` (not your email)
- [ ] SMTP host is `smtp.resend.com` (no port in host field)
- [ ] SMTP port is `465` or `587`
- [ ] Sender email is verified in Resend (or using test domain)
- [ ] Email template uses correct variables (`{{ .TokenHash }}` or `{{ .Token }}`)
- [ ] Redirect URLs are added to Supabase allowlist
- [ ] Email template HTML is valid (no syntax errors)

## Still Not Working?

1. **Try a different SMTP provider** (SendGrid, Postmark) to isolate the issue
2. **Check Resend dashboard** for delivery logs and errors
3. **Contact Supabase support** with:
   - Error message
   - SMTP configuration (redact API key)
   - Email template snippet
   - Supabase project ID

## Test Email Template (Minimal)

If the full template isn't working, try this minimal version first:

```html
<p><a href="{{ .SiteURL }}/auth/v1/verify?token={{ .TokenHash }}&type=recovery&redirect_to=workouttracker://reset-password">Reset Password</a></p>
```

If this works, gradually add back styling and content.

