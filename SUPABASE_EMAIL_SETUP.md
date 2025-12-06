# Supabase Email Configuration for 6-Digit Codes

This document explains how to configure Supabase Edge Functions and Resend to send 6-digit verification codes via email in the WorkoutTracker app.

## Overview

The app uses a 6-digit code system for:
- Password reset codes
- Email verification codes

Codes are sent via email using Supabase Edge Functions that call the Resend API.

## Configuration Steps

### 1. Deploy Supabase Edge Functions

The app uses three Edge Functions to handle email sending and password/email updates:

1. **send-verification-code**: Sends emails with 6-digit codes via Resend API
2. **update-password**: Updates user password using Supabase Admin API
3. **confirm-email**: Confirms user email using Supabase Admin API

#### Deploy Edge Functions

1. Install Supabase CLI (if not already installed):
   ```bash
   npm install -g supabase
   ```

2. Login to Supabase:
   ```bash
   supabase login
   ```

3. Link your project:
   ```bash
   supabase link --project-ref your-project-ref
   ```

4. Deploy the functions:
   ```bash
   supabase functions deploy send-verification-code
   supabase functions deploy update-password
   supabase functions deploy confirm-email
   ```

### 2. Configure Environment Variables

Set the following secrets in your Supabase project:

1. Go to your Supabase Dashboard
2. Navigate to **Project Settings** → **Edge Functions** → **Secrets**
3. Add the following secrets:

   - `RESEND_API_KEY`: Your Resend API key (starts with `re_`)
   - `RESEND_FROM_EMAIL`: Your sender email address (e.g., `noreply@yourdomain.com` or use `onboarding@resend.dev` for testing)
   - `SUPABASE_SERVICE_ROLE_KEY`: Your Supabase service role key (found in **Project Settings** → **API**)
   - `SUPABASE_URL`: Your Supabase project URL (e.g., `https://yourproject.supabase.co`)

### 3. How It Works

**Password Reset Flow:**
1. User requests password reset → 6-digit code generated and stored
2. Edge Function sends email with code via Resend
3. User enters code in app → Code verified
4. User sets new password → Password updated via Edge Function (admin API)

**Email Verification Flow:**
1. User signs up → 6-digit code generated and stored
2. Edge Function sends email with code via Resend
3. User enters code in app → Code verified and email confirmed via Edge Function (admin API)
4. User auto-logged in (if session exists) → Navigate to main app

## How the App Handles Deep Links

The app supports **two paths** for both password reset and email verification:

### Preferred Path (Deep Link)
1. Supabase redirects to: `workouttracker://reset-password#access_token=...` or `workouttracker://verify-email#access_token=...`
2. App extracts `access_token` from hash fragment
3. For password reset: Navigates to ResetPassword screen
4. For email verification: Verifies email and navigates to Login screen

### Fallback Path (Web URL)
1. If redirect doesn't work, app receives: `https://yourproject.supabase.co/auth/v1/verify?token=...&type=recovery` or `...&type=signup`
2. App extracts `token_hash` from query params
3. For password reset: Verifies token using `verifyOtp`, navigates to ResetPassword screen
4. For email verification: Verifies token using `verifyOtp`, verifies email, navigates to Login screen

**Both paths are fully supported and tested. The app automatically detects which path is being used.**

### Type Safety
- **Password Reset**: Uses `type=recovery` - handled by ResetPassword screen
- **Email Verification**: Uses `type=signup` or `type=email` - handled by email verification logic
- **No Interference**: Proper type checking ensures password reset and email verification don't interfere with each other

### 4. Testing

After configuration:

1. **Test Password Reset**:
   - Request a password reset from the app
   - Check your email for the 6-digit code
   - Enter the code in the app
   - Set your new password
   - The password should update immediately

2. **Test Email Verification**:
   - Sign up with a new account
   - Check your email for the 6-digit code
   - Enter the code in the app
   - The email should be verified and you should be logged in automatically

## Troubleshooting

### "Error sending verification code" (500 Error)

If you're getting a 500 error when trying to send verification codes:

**Quick checks:**
- Verify `RESEND_API_KEY` is set correctly in Supabase Edge Function secrets
- Check that `RESEND_FROM_EMAIL` is set (or uses default `onboarding@resend.dev`)
- Ensure Resend API key is valid and has proper permissions
- Check Edge Function logs in Supabase Dashboard → **Edge Functions** → **Logs**

### "Failed to update password" error

If password update fails after code verification:

- Verify `SUPABASE_SERVICE_ROLE_KEY` is set correctly in Edge Function secrets
- Verify `SUPABASE_URL` is set correctly
- Check Edge Function logs for detailed error messages
- Ensure the code hasn't expired (codes expire in 30 minutes)

### "Failed to confirm email" error

If email confirmation fails after code verification:

- Verify `SUPABASE_SERVICE_ROLE_KEY` is set correctly in Edge Function secrets
- Verify `SUPABASE_URL` is set correctly
- Check Edge Function logs for detailed error messages
- Ensure the code hasn't expired (codes expire in 30 minutes)

### Code not received in email

- Check spam/junk folder
- Verify Resend API key has "Send Email" permissions
- Check Resend dashboard for email delivery status
- Verify `RESEND_FROM_EMAIL` is a valid sender address
- Check Edge Function logs for errors

### Code expired or invalid

- Codes expire after 30 minutes
- Each code can only be used once
- Request a new code if expired
- Check that you're entering the complete 6-digit code

### Edge Function deployment issues

- Ensure Supabase CLI is installed and you're logged in
- Verify project is linked correctly (`supabase link`)
- Check that all required secrets are set
- Review deployment logs for errors

