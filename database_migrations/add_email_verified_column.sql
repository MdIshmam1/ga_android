-- Migration: Add email_verified column to users table
-- This column tracks whether the user has verified their email via our 6-digit code system
-- Supabase's email confirmation is turned OFF, so we manage verification ourselves

ALTER TABLE public.users 
ADD COLUMN IF NOT EXISTS email_verified boolean DEFAULT false;

-- Optional: Update existing users to verified if they already have email_confirmed_at set
-- Uncomment the line below if you want existing users to be marked as verified
-- UPDATE public.users SET email_verified = true WHERE email_confirmed_at IS NOT NULL;

COMMENT ON COLUMN public.users.email_verified IS 
  'Tracks whether user has verified their email via 6-digit code. Supabase email confirmation is disabled, so we manage this ourselves.';

