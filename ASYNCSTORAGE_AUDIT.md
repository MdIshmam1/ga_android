# AsyncStorage Audit Report

## Summary
Found AsyncStorage usage in 3 files. Most can be removed, but Supabase auth storage needs special handling.

---

## 1. `src/services/supabase.ts`
**Status:** ⚠️ **KEEP BUT REFACTOR**
- **What's stored:** Supabase auth session tokens
- **Usage:** Custom storage implementation for Supabase auth persistence
- **Critical:** ✅ YES - Required for session persistence
- **Action:** Keep CustomSupabaseStorage but ensure it's the ONLY place using AsyncStorage directly
- **Lines:** Multiple (3, 25, 37, 209-395)

**Details:**
- Uses AsyncStorage for Supabase session persistence
- Custom storage class wraps AsyncStorage to avoid hangs
- Should be refactored so AsyncStorage is ONLY used here, nowhere else

---

## 2. `src/services/DailyChallengeService.ts`
**Status:** ❌ **REMOVE**
- **What's stored:** Daily challenge settings (legacy)
- **Usage:** Line 142 - `clearDailyChallenge()` method
- **Critical:** ❌ NO - Already migrated to Supabase
- **Action:** Remove AsyncStorage import and the AsyncStorage call in `clearDailyChallenge()`
- **Line:** 142

**Details:**
- Service already uses Supabase `daily_challenge_settings` table
- One leftover AsyncStorage call in `clearDailyChallenge()` method
- Should delete the AsyncStorage key or just remove the method entirely

---

## 3. `src/services/WorkoutTrackingService.ts`
**Status:** ❌ **DELETE ENTIRE FILE**
- **What's stored:** Workouts and achievements (legacy)
- **Usage:** Lines 1, 143, 157, 297, 338
- **Critical:** ❌ NO - Replaced by `SupabaseWorkoutService`
- **Action:** Delete entire file - not being used anywhere
- **Lines:** Entire file

**Details:**
- Old service that used AsyncStorage for local storage
- Completely replaced by `SupabaseWorkoutService` which uses Supabase
- Not imported anywhere in the codebase
- Safe to delete

---

## Action Plan

1. ✅ Delete `src/services/WorkoutTrackingService.ts`
2. ✅ Fix `src/services/DailyChallengeService.ts` - remove AsyncStorage usage
3. ✅ Refactor `src/services/supabase.ts` - ensure AsyncStorage is only used in CustomSupabaseStorage
4. ✅ Remove AsyncStorage from package.json (after confirming Supabase still works)
5. ✅ Test app functionality

---

## Notes

- Supabase's `createClient` requires a storage implementation
- Our `CustomSupabaseStorage` wraps AsyncStorage to prevent hangs
- We cannot completely remove AsyncStorage dependency since Supabase needs it
- However, we can ensure it's ONLY used in one place (CustomSupabaseStorage)
- This will make the codebase cleaner and easier to maintain

