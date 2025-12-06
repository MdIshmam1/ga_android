# Edge Functions Deployment Guide

This guide will help you deploy the Edge Functions and set up environment variables.

## Prerequisites

1. **Install Supabase CLI** (if not already installed):
   ```bash
   npm install -g supabase
   ```

2. **Get your Supabase credentials**:
   - Project URL: `https://tgtzvuvujyeyhzcruzwe.supabase.co`
   - Project Reference: `tgtzvuvujyeyhzcruzwe`
   - Service Role Key: Found in Supabase Dashboard → **Project Settings** → **API** → **service_role key** (keep this secret!)

3. **Get your Resend API Key**:
   - Go to [Resend Dashboard](https://resend.com/api-keys)
   - Copy your API key (starts with `re_`)

## Step 1: Login to Supabase CLI

```bash
supabase login
```

This will open your browser to authenticate. After successful login, you'll return to the terminal.

## Step 2: Link Your Project

```bash
cd /Users/garysihota/Desktop/WorkoutTracker
supabase link --project-ref tgtzvuvujyeyhzcruzwe
```

When prompted:
- **Database Password**: Enter your Supabase database password (if you don't remember it, you can reset it in the Dashboard)
- **Git Branch**: Press Enter for default (usually `main`)

## Step 3: Set Environment Variables (Secrets)

Environment variables for Edge Functions are called "secrets" in Supabase. You can set them via CLI or Dashboard.

### Option A: Using Supabase CLI (Recommended)

Run these commands one by one:

```bash
# Set Resend API Key
supabase secrets set RESEND_API_KEY=re_YOUR_RESEND_API_KEY_HERE

# Set Resend From Email (optional - defaults to onboarding@resend.dev)
supabase secrets set RESEND_FROM_EMAIL=noreply@yourdomain.com

# Set Supabase Service Role Key
supabase secrets set SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.YOUR_SERVICE_ROLE_KEY_HERE

# Set Supabase URL
supabase secrets set SUPABASE_URL=https://tgtzvuvujyeyhzcruzwe.supabase.co
```

**Important**: Replace the placeholder values with your actual keys!

### Option B: Using Supabase Dashboard

1. Go to your Supabase Dashboard: https://supabase.com/dashboard/project/tgtzvuvujyeyhzcruzwe
2. Navigate to **Project Settings** → **Edge Functions** → **Secrets**
3. Click **Add Secret** for each variable:
   - **Name**: `RESEND_API_KEY`, **Value**: Your Resend API key
   - **Name**: `RESEND_FROM_EMAIL`, **Value**: Your sender email (or leave empty to use default)
   - **Name**: `SUPABASE_SERVICE_ROLE_KEY`, **Value**: Your service role key
   - **Name**: `SUPABASE_URL`, **Value**: `https://tgtzvuvujyeyhzcruzwe.supabase.co`

## Step 4: Deploy Edge Functions

Deploy each function one at a time:

```bash
# Deploy send-verification-code function
supabase functions deploy send-verification-code

# Deploy update-password function
supabase functions deploy update-password

# Deploy confirm-email function
supabase functions deploy confirm-email
```

Each deployment will show progress and confirm when complete.

## Step 5: Verify Deployment

1. Go to Supabase Dashboard → **Edge Functions**
2. You should see all three functions listed:
   - `send-verification-code`
   - `update-password`
   - `confirm-email`

3. Click on each function to view logs and verify they're active.

## Troubleshooting

### "Command not found: supabase"
- Make sure Supabase CLI is installed: `npm install -g supabase`
- Verify installation: `supabase --version`

### "Project not found" or "Invalid project reference"
- Double-check your project reference: `tgtzvuvujyeyhzcruzwe`
- Make sure you're logged in: `supabase login`

### "Permission denied" or "Authentication failed"
- Run `supabase login` again
- Make sure you have access to the project in Supabase Dashboard

### "Secret not found" errors in function logs
- Verify all secrets are set: `supabase secrets list`
- Make sure secret names match exactly (case-sensitive):
  - `RESEND_API_KEY`
  - `RESEND_FROM_EMAIL`
  - `SUPABASE_SERVICE_ROLE_KEY`
  - `SUPABASE_URL`

### Function deployment fails
- Check that you're in the project root directory
- Verify the function files exist in `supabase/functions/[function-name]/index.ts`
- Check function logs in Dashboard for specific errors

## Testing

After deployment, test the functions:

1. **Test Password Reset**:
   - Open your app
   - Go to "Forgot Password"
   - Enter your email
   - Check your email for the 6-digit code
   - Enter the code and set a new password

2. **Test Email Verification**:
   - Sign up with a new account
   - Check your email for the 6-digit code
   - Enter the code in the app
   - You should be automatically logged in

## Viewing Function Logs

To debug issues, view function logs:

```bash
# View logs for a specific function
supabase functions logs send-verification-code

# Or view in Dashboard:
# Dashboard → Edge Functions → [Function Name] → Logs
```

## Updating Functions

If you make changes to the functions, redeploy:

```bash
supabase functions deploy send-verification-code
supabase functions deploy update-password
supabase functions deploy confirm-email
```

## Important Notes

- **Never commit secrets to git** - They're stored securely in Supabase
- **Service Role Key is powerful** - Keep it secret, it bypasses Row Level Security
- **Resend API Key** - Make sure it has "Send Email" permissions
- **Function URLs** - Functions are automatically available at:
  - `https://tgtzvuvujyeyhzcruzwe.supabase.co/functions/v1/send-verification-code`
  - `https://tgtzvuvujyeyhzcruzwe.supabase.co/functions/v1/update-password`
  - `https://tgtzvuvujyeyhzcruzwe.supabase.co/functions/v1/confirm-email`

