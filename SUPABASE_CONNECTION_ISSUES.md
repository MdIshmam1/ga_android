# Supabase Connection Issues - Diagnostic Guide

## Problem
All Supabase queries are hanging/timeout, including simple connectivity tests. This suggests a network or configuration issue.

## Potential Causes

### 1. Network Connectivity
- Check if the device/simulator has internet access
- Verify Supabase URL is accessible: `https://tgtzvuvujyeyhzcruzwe.supabase.co`
- Check for firewall/proxy blocking requests

### 2. React Native Fetch Issues
- React Native might need a fetch polyfill
- Check if `react-native-url-polyfill` is properly installed

### 3. RLS Policies Blocking Queries
- If RLS policies are too restrictive, queries might hang instead of returning errors
- Check if policies allow the current user to query

### 4. Supabase Client Configuration
- Verify the anon key is correct
- Check if the Supabase project is active and accessible

## Quick Tests

### Test 1: Basic Network Connectivity
```javascript
// In FriendsScreen, add this test:
fetch('https://tgtzvuvujyeyhzcruzwe.supabase.co/rest/v1/', {
  method: 'GET',
  headers: {
    'apikey': 'your-anon-key',
  }
})
.then(res => console.log('Network test:', res.status))
.catch(err => console.error('Network error:', err));
```

### Test 2: Check Supabase Session
```javascript
const { data: { session }, error } = await supabase.auth.getSession();
console.log('Session:', session ? 'exists' : 'none', 'Error:', error);
```

### Test 3: Direct Query with Error Handling
```javascript
try {
  const { data, error } = await supabase
    .from('users')
    .select('id')
    .limit(1);
  console.log('Direct query result:', data, error);
} catch (err) {
  console.error('Direct query exception:', err);
}
```

## Recommended Fixes

1. **Add fetch timeout** (already done in supabase.ts)
2. **Check network permissions** in Info.plist
3. **Verify Supabase project status** in dashboard
4. **Test with a simpler query** first
5. **Check React Native network inspector** for actual HTTP requests

## Next Steps

1. Run the network test above
2. Check if any HTTP requests are being made (use network inspector)
3. Verify Supabase project is active
4. Check console for any network-related errors

