import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';
import { createMMKV, MMKV } from 'react-native-mmkv';

export const supabaseUrl = 'https://tgtzvuvujyeyhzcruzwe.supabase.co';
const supabaseAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRndHp2dXZ1anlleWh6Y3J1endlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjQwODY3NTEsImV4cCI6MjA3OTY2Mjc1MX0.NlErPPG0tejc0euj8sODaKaRBAxT0OqkEPKzgelv5kQ';

// Store original fetch - use window or global depending on environment
declare const global: any;
declare const window: any;
const globalObj = (typeof global !== 'undefined' ? global : typeof window !== 'undefined' ? window : {}) as any;
const originalFetch = globalObj.fetch || fetch;

// Helper to get session token from MMKV (synchronous, fast)
// Uses the customStorage instance after it's initialized
let customStorageInstance: CustomSupabaseStorage | null = null;
let cachedSessionToken: string | null = null;
let sessionTokenCacheTime: number = 0;
const SESSION_TOKEN_CACHE_TTL = 5000; // 5 seconds

// Synchronous token retrieval - MMKV is synchronous, so we can read directly
export const getSessionTokenDirectly = (): string | null => {
  // Return cached token if still valid
  if (cachedSessionToken && Date.now() - sessionTokenCacheTime < SESSION_TOKEN_CACHE_TTL) {
    return cachedSessionToken;
  }

  // Use customStorage instance if available - read directly from MMKV (synchronous)
  if (customStorageInstance && customStorageInstance.storage) {
    const sessionKey = `sb-${supabaseUrl.split('//')[1].split('.')[0]}-auth-token`;
    const possibleKeys = [
      sessionKey,
      `supabase.auth.token`,
      `sb-${supabaseUrl.replace(/https?:\/\//, '').replace(/\./g, '-')}-auth-token`,
    ];
    
    for (const key of possibleKeys) {
      try {
        // Read directly from MMKV synchronously (no await needed)
        const value = customStorageInstance.storage.getString(key);
        if (value) {
          try {
            const parsed = JSON.parse(value);
            // Supabase stores session as: { access_token, refresh_token, user, ... }
            const token = parsed?.access_token || parsed?.session?.access_token;
            if (token) {
              // Cache the token
              cachedSessionToken = token;
              sessionTokenCacheTime = Date.now();
              // Removed verbose logging - token retrieval happens on every request
              return token;
            }
          } catch (e) {
            if (typeof value === 'string' && value.length > 100) {
              cachedSessionToken = value;
              sessionTokenCacheTime = Date.now();
              return value;
            }
          }
        }
      } catch (e) {
        // Continue to next key
      }
    }
  }
  // Only log as debug - this is expected during logout when tokens are cleared
  // Don't log as warning to avoid noise during normal logout flow
  if (__DEV__) {
    console.log('🔵 [Supabase] ℹ️ Could not retrieve token from MMKV (expected during logout or before login)');
  }
  return null;
};

// Debug flag - set to true only when debugging Supabase issues
// Set to false to reduce console noise during normal operation
const ENABLE_SUPABASE_FETCH_LOGGING = false;

// Create custom fetch with logging and timeout
const customFetch = async (url: RequestInfo | URL, options: RequestInit = {}) => {
  const urlString = typeof url === 'string' ? url : url.toString();
  
  // Filter out Metro bundler requests (not relevant)
  if (urlString.includes('symbolicate') || urlString.includes('8081')) {
    return originalFetch(url, options);
  }
  
  // Only process Supabase API requests
  if (urlString.includes('supabase.co')) {
    if (ENABLE_SUPABASE_FETCH_LOGGING) {
      console.log('🔵 [Supabase Fetch] Called for URL:', urlString.substring(0, 150));
    }
    
    // Convert headers to plain object (handle both Headers object and plain object)
    let headers: Record<string, string> = {};
    if (options.headers) {
      if (options.headers instanceof Headers) {
        // Convert Headers object to plain object
        options.headers.forEach((value: string, key: string) => {
          headers[key] = value;
        });
      } else if (typeof options.headers === 'object') {
        headers = { ...(options.headers as Record<string, string>) };
      }
    }
    
    // Ensure apikey is present (required by Supabase)
    if (!headers['apikey'] && !headers['Apikey'] && !headers['API-Key']) {
      headers['apikey'] = supabaseAnonKey;
    }
    
    const hasAuth = !!headers['Authorization'] || !!headers['authorization'];
    
    // ALWAYS inject token for database requests (Supabase's internal getSession might hang)
    // Even if a header exists, inject from MMKV to ensure it's fresh and valid
    // Use synchronous token retrieval - MMKV is synchronous, no await needed
    if (urlString.includes('/rest/v1/')) {
      const token = getSessionTokenDirectly(); // Synchronous call - no await
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      } else if (!hasAuth && ENABLE_SUPABASE_FETCH_LOGGING) {
        console.warn('🔵 [Supabase Fetch] ⚠️ Could not inject token - RLS may block');
      }
    }
    
    // Update options with modified headers
    options = {
      ...options,
      headers,
    };
  }
  
  // Add timeout
  const controller = new AbortController();
  const timeoutId = setTimeout(() => {
    console.warn('🔵 [Supabase Fetch] ⚠️ Request timeout after 5s:', urlString.substring(0, 100));
    controller.abort();
  }, 5000);
  
  const startTime = Date.now();
  
  try {
    const response = await originalFetch(url, {
      ...options,
      signal: controller.signal,
    });
    
    clearTimeout(timeoutId);
    const duration = Date.now() - startTime;
    
    // Only log successful requests if logging is enabled
    if (ENABLE_SUPABASE_FETCH_LOGGING && response.ok) {
      console.log(`🔵 [Supabase Fetch] ✅ Response received in ${duration}ms:`, response.status);
    }
    
    // Always log errors (even if general logging is disabled)
    if (!response.ok) {
      // Clone response before reading to avoid "Already read" error
      const clonedResponse = response.clone();
      try {
        const errorText = await clonedResponse.text();
        console.error('🔵 [Supabase Fetch] ❌ Request failed:', response.status, errorText.substring(0, 300));
      } catch (readError) {
        // If we can't read the error, just log the status
        console.error('🔵 [Supabase Fetch] ❌ Request failed:', response.status, '(could not read error body)');
      }
    }
    
    return response;
  } catch (error: any) {
    clearTimeout(timeoutId);
    const duration = Date.now() - startTime;
    if (error.name !== 'AbortError') {
      console.error(`🔵 [Supabase Fetch] ❌ Exception after ${duration}ms:`, error.message);
    } else {
      console.warn(`🔵 [Supabase Fetch] ⚠️ Aborted after ${duration}ms`);
    }
    throw error;
  }
};

// Override global fetch BEFORE creating Supabase client
globalObj.fetch = customFetch as typeof fetch;

console.log('🔵 [Supabase] Custom fetch installed globally');

// Custom storage implementation using MMKV (synchronous, fast, no blocking)
class CustomSupabaseStorage {
  public storage: MMKV; // Make public so getSessionTokenDirectly can access it directly

  constructor() {
    // MMKV is initialized synchronously - no async operations needed
    this.storage = createMMKV({
      id: 'supabase-auth-storage',
    });
    console.log('🔵 [Supabase Storage] ✅ MMKV storage initialized');
  }

  // Debug: Get all keys (for troubleshooting)
  getAllKeys(): string[] {
    try {
      // MMKV doesn't have a direct getAllKeys, but we can try to access common keys
      // This is a workaround - MMKV doesn't expose all keys directly
      return [];
    } catch (e) {
      return [];
    }
  }

  async getItem(key: string): Promise<string | null> {
    // CRITICAL: MMKV is synchronous - return value immediately
    // No logging, no delays, no Promise.resolve() - just direct return
    // This ensures Supabase's internal getSession() doesn't hang
    try {
      return this.storage.getString(key) ?? null;
    } catch (e) {
      return null;
    }
  }

  async setItem(key: string, value: string): Promise<void> {
    // CRITICAL: MMKV is synchronous - write immediately, no blocking
    try {
      this.storage.set(key, value);
      
      // Clear token cache when session is updated
      if (key.includes('auth-token')) {
        cachedSessionToken = null;
        sessionTokenCacheTime = 0;
      }
    } catch (e) {
      // Silent fail - MMKV writes are synchronous and shouldn't fail
    }
  }

  async removeItem(key: string): Promise<void> {
    // CRITICAL: MMKV is synchronous - remove immediately, no blocking
    try {
      this.storage.remove(key);
    } catch (e) {
      // Silent fail - MMKV removes are synchronous and shouldn't fail
    }
  }
}

// Initialize custom storage (MMKV is synchronous, so no async initialization needed)
const customStorage = new CustomSupabaseStorage();
customStorageInstance = customStorage; // Store reference for getSessionTokenDirectly

// Migration from AsyncStorage to MMKV is no longer needed
// All users should have migrated by now. If you need to migrate existing data,
// you can temporarily re-enable this function.

// Export function to manually populate cache (no longer needed with MMKV, but kept for compatibility)
export const populateSupabaseCache = async () => {
  // MMKV is synchronous, so this is a no-op, but kept for API compatibility
  return Promise.resolve();
};

// Helper function to get session directly from MMKV (bypasses Supabase's getSession which might hang)
export const getSessionFromStorage = async (): Promise<{ session: any; error: any } | null> => {
  try {
    if (!customStorageInstance) {
      console.warn('🔵 [Supabase] Custom storage not initialized');
      return null;
    }

    // Supabase uses a specific key format: sb-{project-ref}-auth-token
    const projectRef = supabaseUrl.split('//')[1].split('.')[0];
    const sessionKey = `sb-${projectRef}-auth-token`;
    
    // Try multiple possible key formats
    const possibleKeys = [
      sessionKey,
      `supabase.auth.token`,
      `sb-${supabaseUrl.replace(/https?:\/\//, '').replace(/\./g, '-')}-auth-token`,
      `sb-${projectRef}-auth-token`,
    ];

    console.log('🔵 [Supabase] Searching for session in MMKV with keys:', possibleKeys);

    for (const key of possibleKeys) {
      try {
        const value = await customStorageInstance.getItem(key);
        if (value) {
          console.log(`🔵 [Supabase] ✅ Found value for key: ${key.substring(0, 50)}... (length: ${value.length})`);
          try {
            const parsed = JSON.parse(value);
            console.log('🔵 [Supabase] Parsed JSON structure:', Object.keys(parsed));
            
            // Supabase stores session in different formats:
            // 1. Direct session object: { access_token, refresh_token, user, ... }
            // 2. Wrapped: { session: { access_token, ... } }
            let session = parsed?.session || parsed;
            
            // If it's still wrapped, try another level
            if (session?.session) {
              session = session.session;
            }
            
            if (session?.access_token && session?.user) {
              console.log('🔵 [Supabase] ✅ Valid session found in MMKV storage');
              console.log('🔵 [Supabase] User ID:', session.user.id);
              console.log('🔵 [Supabase] User email:', session.user.email);
              return { session, error: null };
            } else {
              console.warn('🔵 [Supabase] ⚠️ Session found but missing required fields:', {
                hasAccessToken: !!session?.access_token,
                hasUser: !!session?.user,
                keys: session ? Object.keys(session) : 'null',
              });
            }
          } catch (e) {
            console.warn(`🔵 [Supabase] ⚠️ Failed to parse JSON for key ${key}:`, e);
            // Not valid JSON, continue
          }
        } else {
          console.log(`🔵 [Supabase] ⚠️ No value found for key: ${key.substring(0, 50)}...`);
        }
      } catch (e) {
        console.warn(`🔵 [Supabase] ⚠️ Error reading key ${key}:`, e);
        // Continue to next key
      }
    }

    console.log('🔵 [Supabase] ⚠️ No valid session found in MMKV storage after checking all keys');
    return null;
  } catch (error) {
    console.error('🔵 [Supabase] ❌ Error reading session from storage:', error);
    return null;
  }
};

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: customStorage as any, // Use MMKV-based custom storage (needed for sign in/sign up)
    autoRefreshToken: false, // Disable auto-refresh - we'll handle it manually if needed
    persistSession: true, // Still persist sessions for sign in/sign up
    detectSessionInUrl: false,
  },
  db: {
    schema: 'public',
  },
  // Also pass it explicitly in global config
  global: {
    fetch: customFetch as typeof fetch, // Custom fetch handles ALL auth token injection
  },
});

console.log('🔵 [Supabase] Client created with custom fetch for token injection');

// Export function to clear MMKV storage (for debugging)
export const clearSupabaseStorage = async () => {
  try {
    const sessionKey = `sb-${supabaseUrl.split('//')[1].split('.')[0]}-auth-token`;
    const possibleKeys = [
      sessionKey,
      `supabase.auth.token`,
      `sb-${supabaseUrl.replace(/https?:\/\//, '').replace(/\./g, '-')}-auth-token`,
    ];
    
    for (const key of possibleKeys) {
      try {
        await customStorage.removeItem(key);
        console.log(`🔵 [Supabase] Cleared key: ${key}`);
      } catch (e) {
        // Continue
      }
    }
    
    console.log('🔵 [Supabase] ✅ MMKV storage cleared');
  } catch (error) {
    console.error('🔵 [Supabase] ❌ Error clearing storage:', error);
  }
};

// Debug function to check what's in MMKV storage
export const debugMMKVStorage = async () => {
  try {
    if (!customStorageInstance) {
      console.log('🔵 [Supabase Debug] Custom storage not initialized');
      return;
    }

    const projectRef = supabaseUrl.split('//')[1].split('.')[0];
    const sessionKey = `sb-${projectRef}-auth-token`;
    const possibleKeys = [
      sessionKey,
      `supabase.auth.token`,
      `sb-${supabaseUrl.replace(/https?:\/\//, '').replace(/\./g, '-')}-auth-token`,
    ];

    console.log('🔵 [Supabase Debug] Checking MMKV storage for keys:', possibleKeys);
    
    for (const key of possibleKeys) {
      try {
        const value = await customStorageInstance.getItem(key);
        if (value) {
          console.log(`🔵 [Supabase Debug] ✅ Found key: ${key}`);
          console.log(`🔵 [Supabase Debug] Value length: ${value.length}`);
          try {
            const parsed = JSON.parse(value);
            console.log(`🔵 [Supabase Debug] Parsed keys:`, Object.keys(parsed));
            if (parsed.session) {
              console.log(`🔵 [Supabase Debug] Session keys:`, Object.keys(parsed.session));
              if (parsed.session.user) {
                console.log(`🔵 [Supabase Debug] User ID:`, parsed.session.user.id);
                console.log(`🔵 [Supabase Debug] User email:`, parsed.session.user.email);
              }
            } else if (parsed.user) {
              console.log(`🔵 [Supabase Debug] User ID:`, parsed.user.id);
              console.log(`🔵 [Supabase Debug] User email:`, parsed.user.email);
            }
          } catch (e) {
            console.log(`🔵 [Supabase Debug] Value is not JSON`);
          }
        } else {
          console.log(`🔵 [Supabase Debug] ❌ Key not found: ${key}`);
        }
      } catch (e) {
        console.log(`🔵 [Supabase Debug] Error checking key ${key}:`, e);
      }
    }
  } catch (error) {
    console.error('🔵 [Supabase Debug] Error:', error);
  }
};