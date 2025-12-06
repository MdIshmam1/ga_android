#!/bin/bash

# Edge Functions Deployment Script
# Run this script to deploy all Edge Functions and set up secrets

echo "🚀 Starting Edge Functions Deployment..."
echo ""

# Check if Supabase CLI is installed
if ! command -v supabase &> /dev/null; then
    echo "❌ Supabase CLI not found. Installing..."
    npm install -g supabase
fi

# Login to Supabase
echo "📝 Step 1: Login to Supabase"
echo "   (This will open your browser)"
supabase login

# Link project
echo ""
echo "🔗 Step 2: Linking project..."
supabase link --project-ref tgtzvuvujyeyhzcruzwe

# Set secrets (user will need to replace values)
echo ""
echo "🔐 Step 3: Setting environment variables..."
echo ""
echo "⚠️  IMPORTANT: You need to replace the placeholder values below with your actual keys!"
echo ""
echo "   Get your keys from:"
echo "   - Resend API Key: https://resend.com/api-keys"
echo "   - Service Role Key: Supabase Dashboard → Project Settings → API → service_role key"
echo ""

read -p "Enter your Resend API Key (starts with re_): " RESEND_KEY
read -p "Enter your Resend From Email (or press Enter for default): " RESEND_EMAIL
read -p "Enter your Supabase Service Role Key: " SERVICE_KEY

# Set secrets
supabase secrets set RESEND_API_KEY="$RESEND_KEY"

if [ -z "$RESEND_EMAIL" ]; then
    echo "   Using default Resend email (onboarding@resend.dev)"
else
    supabase secrets set RESEND_FROM_EMAIL="$RESEND_EMAIL"
fi

supabase secrets set SUPABASE_SERVICE_ROLE_KEY="$SERVICE_KEY"
supabase secrets set SUPABASE_URL="https://tgtzvuvujyeyhzcruzwe.supabase.co"

# Deploy functions
echo ""
echo "📦 Step 4: Deploying Edge Functions..."
echo ""

echo "   Deploying send-verification-code..."
supabase functions deploy send-verification-code

echo ""
echo "   Deploying update-password..."
supabase functions deploy update-password

echo ""
echo "   Deploying confirm-email..."
supabase functions deploy confirm-email

echo ""
echo "✅ Deployment complete!"
echo ""
echo "📋 Next steps:"
echo "   1. Verify functions in Supabase Dashboard → Edge Functions"
echo "   2. Test password reset flow in your app"
echo "   3. Test email verification flow in your app"
echo ""

