# Token Flow Investigation Report

## Problem
All Supabase queries (profile, friends, groups) hang and never complete. They start but never reach the HTTP layer (no `🔵 [Supabase Fetch]` logs).

## Root Cause Analysis

### 1. Token Storage (MMKV)
- **Location**: `src/services/supabase.ts` - `CustomSupabaseStorage` class
- **Storage Key**: `sb-tgtzvuvujyeyhzcruzwe-auth-token`
- **Format**: JSON object with structure: `{ access_token, refresh_token, user, token_type, expires_in, expires_at }`
- **Status**: ✅ **WORKING** - Session is successfully stored and retrieved from MMKV (logs show "Found in MMKV, returning value (length: 2082)")

### 2. Token Retrieval in Custom Fetch
- **Function**: `getSessionTokenDirectly()` in `src/services/supabase.ts`
- **Previous Issue**: Was using `await customStorageInstance.getItem(key)` - async call
- **Fix Applied**: Changed to synchronous direct MMKV read: `customStorageInstance.storage.getString(key)`
- **Status**: ✅ **FIXED** - Now reads directly from MMKV synchronously

### 3. Custom Fetch Token Injection
- **Location**: `customFetch()` function in `src/services/supabase.ts`
- **Logic**: For all `/rest/v1/` requests, injects token from MMKV
- **Status**: ⚠️ **NEVER REACHED** - Queries hang before reaching custom fetch

### 4. The Real Problem
**Supabase's query builder calls `getSession()` internally BEFORE constructing the HTTP request.**

When a query like `supabase.from('users').select('*').eq('id', userId).single()` is called:
1. Supabase's query builder internally calls `supabase.auth.getSession()`
2. `getSession()` calls our `CustomSupabaseStorage.getItem()`
3. Even though `getItem()` is fast (MMKV is synchronous), something in Supabase's internal logic is causing a hang
4. The query never reaches the HTTP layer, so custom fetch never runs

## Evidence from Logs
```
LOG  [AuthProvider] 🔍 Starting profile load for userId: 51ba38ce-da92-4d6c-966d-342276a08d05
LOG  [AuthProvider] 🔍 Profile query URL will be: /rest/v1/users?select=*&id=eq.51ba38ce-da92-4d6c-966d-342276a08d05
// NO 🔵 [Supabase Fetch] log appears - query never reaches HTTP layer
```

## Solutions Attempted
1. ✅ Made `getSessionTokenDirectly()` synchronous (reads directly from MMKV)
2. ✅ Made `getItem()` return resolved promises immediately
3. ⚠️ Made `setSession()` non-blocking (but it still hangs)
4. ⚠️ Added token injection in custom fetch (never reached)

## Recommended Fix
The issue is that Supabase's internal `getSession()` is hanging. We need to ensure the session is in Supabase's internal cache BEFORE any queries are made.

**Option 1**: Pre-populate Supabase's internal session cache by calling `getSession()` once during initialization and ensuring it completes (with timeout).

**Option 2**: Override Supabase's `getSession()` method to read directly from MMKV synchronously.

**Option 3**: Use Supabase's `setSession()` but with a timeout, and if it hangs, proceed anyway (custom fetch will inject token).

## Current Status
- ✅ MMKV storage: Working
- ✅ Token retrieval: Fixed (synchronous)
- ✅ Custom fetch: Ready (but never called)
- ❌ Query execution: Hanging at Supabase's internal `getSession()` call

