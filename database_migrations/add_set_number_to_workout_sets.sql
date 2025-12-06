-- Add set_number column to workout_sets table
-- Run this in Supabase SQL Editor

-- Check if set_number column exists
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 
        FROM information_schema.columns 
        WHERE table_schema = 'public' 
        AND table_name = 'workout_sets' 
        AND column_name = 'set_number'
    ) THEN
        -- Add set_number column
        ALTER TABLE public.workout_sets 
        ADD COLUMN set_number INTEGER NOT NULL DEFAULT 1;
        
        -- Add comment
        COMMENT ON COLUMN public.workout_sets.set_number IS 'Set number within the session (1, 2, 3, etc.)';
        
        RAISE NOTICE 'Added set_number column to workout_sets table';
    ELSE
        RAISE NOTICE 'set_number column already exists in workout_sets table';
    END IF;
END $$;

