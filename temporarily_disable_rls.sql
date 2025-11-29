-- TEMPORARY: Disable RLS for testing
-- This will help us determine if RLS is causing the hanging queries
-- IMPORTANT: Re-enable RLS after testing!

-- Disable RLS on friendships table
ALTER TABLE public.friendships DISABLE ROW LEVEL SECURITY;

-- Disable RLS on group_members table
ALTER TABLE public.group_members DISABLE ROW LEVEL SECURITY;

-- Disable RLS on friend_requests table (only if it exists)
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'friend_requests') THEN
        ALTER TABLE public.friend_requests DISABLE ROW LEVEL SECURITY;
    END IF;
END $$;

-- Verify RLS is disabled
SELECT tablename, rowsecurity 
FROM pg_tables 
WHERE schemaname = 'public' 
AND tablename IN ('friendships', 'group_members')
ORDER BY tablename;

