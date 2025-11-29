-- Re-enable RLS after testing
-- Run this after you've confirmed whether RLS was the issue

-- Re-enable RLS on friendships table
ALTER TABLE public.friendships ENABLE ROW LEVEL SECURITY;

-- Re-enable RLS on group_members table
ALTER TABLE public.group_members ENABLE ROW LEVEL SECURITY;

-- Re-enable RLS on friend_requests table (only if it exists)
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'friend_requests') THEN
        ALTER TABLE public.friend_requests ENABLE ROW LEVEL SECURITY;
    END IF;
END $$;

-- Verify RLS is enabled
SELECT tablename, rowsecurity 
FROM pg_tables 
WHERE schemaname = 'public' 
AND tablename IN ('friendships', 'group_members')
ORDER BY tablename;

