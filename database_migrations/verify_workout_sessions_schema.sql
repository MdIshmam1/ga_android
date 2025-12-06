-- Verify workout_sessions table schema
-- Run this in Supabase SQL Editor to check the table structure

-- Check if workout_sessions table exists and show its structure
SELECT 
    column_name,
    data_type,
    is_nullable,
    column_default
FROM information_schema.columns
WHERE table_schema = 'public' 
  AND table_name = 'workout_sessions'
ORDER BY ordinal_position;

-- Check if started_at has a default value or trigger
SELECT 
    trigger_name,
    event_manipulation,
    event_object_table,
    action_statement
FROM information_schema.triggers
WHERE event_object_schema = 'public'
  AND event_object_table = 'workout_sessions';

-- If started_at doesn't have a default, we should add one
-- Uncomment the following if needed:
/*
ALTER TABLE public.workout_sessions
ALTER COLUMN started_at SET DEFAULT NOW();
*/

-- Verify recent sessions to ensure started_at is being set
SELECT 
    id,
    user_id,
    started_at,
    completed_at,
    EXTRACT(EPOCH FROM (completed_at - started_at)) as duration_seconds
FROM public.workout_sessions
ORDER BY started_at DESC
LIMIT 10;

