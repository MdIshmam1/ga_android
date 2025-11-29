# Supabase RLS Policy Issues Identified

## Critical Issues

### 1. **Missing INSERT Policy for `exercises` Table**
**Problem:** The code tries to insert exercises if they don't exist (in `SupabaseWorkoutService.getOrCreateExercise`), but there's no INSERT policy for the `exercises` table.

**Location:** `src/services/SupabaseWorkoutService.ts:239-245`

**Fix:** Add an INSERT policy for exercises:
```sql
CREATE POLICY "Anyone can insert exercises" ON public.exercises
FOR INSERT
TO public
WITH CHECK (true);
```

### 2. **Missing UPDATE Policy for `exercises` Table**
**Problem:** If exercises need to be updated, there's no UPDATE policy.

**Fix:** Add an UPDATE policy if needed:
```sql
CREATE POLICY "Anyone can update exercises" ON public.exercises
FOR UPDATE
TO public
USING (true)
WITH CHECK (true);
```

### 3. **Potential Issue with `group_members` Count Query**
**Problem:** The code uses `select('*', { count: 'exact', head: true })` which might not work correctly with RLS policies that use `true`.

**Location:** `src/services/SocialService.ts:579-582`

**Current Policy:** `Users can view group members` with `qual: true`

**Potential Fix:** The policy should work, but if there are issues, we might need to adjust the query or policy.

### 4. **Challenge Participants INSERT Policy**
**Problem:** When creating a challenge, the creator inserts themselves first, then other participants. The policy allows:
- Challenge creators to add participants (if challenge.created_by = auth.uid())
- Users to add themselves (if user_id = auth.uid())

**Location:** `src/services/SocialService.ts:359-377`

**Current Policy:** Should work, but verify that when inserting multiple participants, each insert is checked individually.

## Potential Issues

### 5. **Multiple SELECT Policies on `users` Table**
**Problem:** There are two SELECT policies on `users`:
- "Users can view own profile" - `(auth.uid() = id)`
- "Users can view other users for search/friends" - `true`

**Note:** This should work fine as PostgreSQL uses OR logic for multiple policies, but it's worth verifying.

### 6. **Complex RLS Policies with Subqueries**
**Problem:** Some policies use complex subqueries (e.g., `challenge_participants`, `groups`, `user_exercise_stats`). These can be slow and might fail if there are circular dependencies.

**Recommendation:** Consider simplifying or adding indexes to improve performance.

## Recommended Fixes

### SQL Script to Fix Issues:

```sql
-- 1. Add INSERT policy for exercises
CREATE POLICY "Anyone can insert exercises" ON public.exercises
FOR INSERT
TO public
WITH CHECK (true);

-- 2. Add UPDATE policy for exercises (if needed)
CREATE POLICY "Anyone can update exercises" ON public.exercises
FOR UPDATE
TO public
USING (true)
WITH CHECK (true);

-- 3. Verify group_members policy allows count queries
-- The current policy should work, but if issues persist, we might need:
-- (This is already correct, but documenting for reference)
-- Policy: "Users can view group members" with qual: true

-- 4. Ensure challenge_participants INSERT works for batch inserts
-- Current policy should work, but verify each insert is checked individually
```

## Testing Checklist

- [ ] Test exercise creation/insertion
- [ ] Test group member count queries
- [ ] Test challenge creation with multiple participants
- [ ] Test user search functionality
- [ ] Test workout recording
- [ ] Test friend requests
- [ ] Test group creation and member addition

## Next Steps

1. Run the SQL fixes above in Supabase SQL Editor
2. Test each functionality
3. Check console for any remaining RLS errors
4. Adjust policies as needed based on error messages

