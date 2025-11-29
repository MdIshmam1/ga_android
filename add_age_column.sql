-- Add age column to users table
-- Run this in your Supabase SQL Editor

-- Add age column (nullable integer, can be null for existing users)
ALTER TABLE public.users 
ADD COLUMN IF NOT EXISTS age INTEGER;

-- Add a comment to document the column
COMMENT ON COLUMN public.users.age IS 'User age in years';

-- Optional: Add a check constraint to ensure age is reasonable (1-150)
ALTER TABLE public.users
ADD CONSTRAINT age_range_check CHECK (age IS NULL OR (age >= 1 AND age <= 150));

-- Verify the column was added
SELECT column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_schema = 'public' 
AND table_name = 'users'
AND column_name = 'age';

