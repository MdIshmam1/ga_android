import React, { createContext, useState, useEffect, useContext, useRef } from 'react';
import { supabase, getSessionFromStorage } from '../services/supabase';
import { Session, User as SupabaseUser } from '@supabase/supabase-js';
import { authService } from '../services/AuthService';

interface User {
  id: string;
  email: string;
  username?: string;
  avatarUrl?: string;
}

interface AuthContextType {
  user: User | null;
  session: Session | null;
  isLoading: boolean;
  loading: boolean; // Alias for isLoading for backward compatibility
  isAuthenticated: boolean;
  signIn: (email: string, password: string) => Promise<{ success: boolean; error?: string }>;
  signUp: (email: string, password: string, username: string) => Promise<{ success: boolean; error?: string; requiresVerification?: boolean }>;
  signOut: () => Promise<void>;
  refreshUser: () => Promise<void>; // Refresh user profile from database
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  session: null,
  isLoading: true,
  loading: true,
  isAuthenticated: false,
  signIn: async () => ({ success: false }),
  signUp: async () => ({ success: false }),
  signOut: async () => {},
  refreshUser: async () => {},
});

export const useAuth = () => useContext(AuthContext);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const initializationRef = useRef(false);
  const lastEventRef = useRef<string | null>(null);
  const profileLoadInProgressRef = useRef<Set<string>>(new Set()); // Track profile loads in progress

  // Simple profile loader - bypasses Supabase's query builder to avoid getSession() hang
  // Prevents duplicate loads for the same user
  const loadUserProfile = async (userId: string, skipIfInProgress = true) => {
    // Prevent duplicate loads
    if (skipIfInProgress && profileLoadInProgressRef.current.has(userId)) {
      if (__DEV__) {
        console.log('[AuthProvider] ⏭️ Skipping duplicate profile load for:', userId);
      }
      return null;
    }
    
    profileLoadInProgressRef.current.add(userId);
    
    try {
      // Get token directly from MMKV (synchronous, no await needed)
      const { getSessionTokenDirectly } = await import('../services/supabase');
      const token = getSessionTokenDirectly();
      
      if (!token) {
        if (__DEV__) {
          console.error('[AuthProvider] ❌ No token available for profile query');
        }
        return null;
      }
      
      // Make direct HTTP request to bypass Supabase's query builder
      const url = `https://tgtzvuvujyeyhzcruzwe.supabase.co/rest/v1/users?select=*&id=eq.${userId}`;
      
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'apikey': 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRndHp2dXZ1anlleWh6Y3J1endlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjQwODY3NTEsImV4cCI6MjA3OTY2Mjc1MX0.NlErPPG0tejc0euj8sODaKaRBAxT0OqkEPKzgelv5kQ',
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Prefer': 'return=representation',
        },
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error('[AuthProvider] ❌ Profile HTTP error:', {
          status: response.status,
          statusText: response.statusText,
          error: errorText.substring(0, 200),
        });
        return null;
      }

      const dataArray = await response.json();
      const data = Array.isArray(dataArray) && dataArray.length > 0 ? dataArray[0] : null;

      if (!data) {
        if (__DEV__) {
          console.warn('[AuthProvider] ⚠️ Profile query returned no data');
        }
        return null;
      }
      
      return data;
    } catch (error: any) {
      console.error('[AuthProvider] ❌ Unexpected profile error:', {
        message: error?.message,
        stack: error?.stack,
        name: error?.name,
      });
      return null;
    } finally {
      profileLoadInProgressRef.current.delete(userId);
    }
  };

  // Initialize auth state once on mount
  useEffect(() => {
    // Prevent double initialization
    if (initializationRef.current) return;
    initializationRef.current = true;

    console.log('[AuthProvider] Starting auth initialization');

    const initializeAuth = async () => {
      try {
        // Try getSession with timeout, fallback to MMKV if it hangs
        let initialSession: Session | null = null;
        
        try {
          const sessionPromise = supabase.auth.getSession();
          const timeoutPromise = new Promise<{ data: { session: null }; error: null }>((resolve) => {
            setTimeout(() => {
              resolve({ data: { session: null }, error: null });
            }, 2000);
          });

          const result = await Promise.race([sessionPromise, timeoutPromise]);
          initialSession = result.data?.session || null;
        } catch (err) {
          // Silent - expected behavior
        }

        // If getSession failed or timed out, read directly from MMKV
        if (!initialSession) {
          const mmkvSession = await getSessionFromStorage();
          if (mmkvSession?.session) {
            initialSession = mmkvSession.session as Session;
          }
        }

        if (initialSession?.user) {
          // Set session immediately
          setSession(initialSession);
          
          // Set basic user info immediately
          const basicUser: User = {
            id: initialSession.user.id,
            email: initialSession.user.email || '',
          };
          
          setUser(basicUser);

          // Load full profile - prevent duplicate loads
          loadUserProfile(initialSession.user.id).then(profile => {
            if (profile) {
              const updatedUser: User = {
                id: profile.id,
                email: profile.email,
                username: profile.username,
                avatarUrl: profile.avatar_url,
              };
              setUser(updatedUser);
            }
          }).catch(err => {
            console.error('[AuthProvider] ❌ Profile promise rejected:', err);
          });
        }
      } catch (error) {
        console.error('[AuthProvider] Initialization error:', error);
      } finally {
        setIsLoading(false);
      }
    };

    // Start initialization
    initializeAuth();

    // Listen for auth changes (but filter duplicates)
    const { data: authListener } = supabase.auth.onAuthStateChange(async (event, newSession) => {
      // Ignore duplicate events and INITIAL_SESSION (already handled in initializeAuth)
      if (event === lastEventRef.current && event !== 'TOKEN_REFRESHED') {
        return;
      }
      
      // Skip INITIAL_SESSION - we already loaded profile in initializeAuth
      if (event === 'INITIAL_SESSION') {
        lastEventRef.current = event;
        if (newSession?.user) {
          setSession(newSession);
          // Profile already loaded in initializeAuth, just set basic user if needed
          if (!user) {
            setUser({
              id: newSession.user.id,
              email: newSession.user.email || '',
            });
          }
        }
        return;
      }
      
      lastEventRef.current = event;

      if (event === 'SIGNED_IN' && newSession) {
        setSession(newSession);
        
        // Set basic user immediately
        const basicUser: User = {
          id: newSession.user.id,
          email: newSession.user.email || '',
        };
        setUser(basicUser);

        // Load profile in background (skipIfInProgress prevents duplicate loads)
        const profile = await loadUserProfile(newSession.user.id);
        
        if (profile) {
          const updatedUser: User = {
            id: profile.id,
            email: profile.email,
            username: profile.username,
            avatarUrl: profile.avatar_url,
          };
          setUser(updatedUser);
        }
      } else if (event === 'SIGNED_OUT') {
        setSession(null);
        setUser(null);
        profileLoadInProgressRef.current.clear(); // Clear profile load tracking
      } else if (event === 'TOKEN_REFRESHED' && newSession) {
        setSession(newSession);
      }
    });

    return () => {
      authListener.subscription.unsubscribe();
    };
  }, []); // Empty dependency array - run once

  const signIn = async (email: string, password: string) => {
    try {
      setIsLoading(true);
      const result = await authService.signIn(email, password);
      if (result.success) {
        // Session will be updated via onAuthStateChange listener
        // Force a profile reload
        const { data: { session: newSession } } = await supabase.auth.getSession();
        if (newSession?.user) {
          await loadUserProfile(newSession.user.id);
        }
      }
      return result;
    } catch (error: any) {
      console.error('[AuthProvider] Sign in error:', error);
      return { success: false, error: error.message || 'Sign in failed' };
    } finally {
      setIsLoading(false);
    }
  };

  const signUp = async (email: string, password: string, username: string) => {
    try {
      setIsLoading(true);
      const result = await authService.signUp(email, password, username);
      if (result.success) {
        // Session will be updated via onAuthStateChange listener
        // Force a profile reload
        const { data: { session: newSession } } = await supabase.auth.getSession();
        if (newSession?.user) {
          await loadUserProfile(newSession.user.id);
        }
      }
      return result;
    } catch (error: any) {
      console.error('[AuthProvider] Sign up error:', error);
      return { success: false, error: error.message || 'Sign up failed' };
    } finally {
      setIsLoading(false);
    }
  };

  const signOut = async () => {
    try {
      setIsLoading(true);
      
      // Clear cached profile data
      try {
        const { profileCacheService } = await import('../services/ProfileCacheService');
        profileCacheService.clearAllCache();
        console.log('[AuthProvider] Cleared profile cache');
      } catch (cacheError) {
        console.warn('[AuthProvider] Error clearing cache:', cacheError);
      }
      
      // Sign out from Supabase
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      
      // Clear user state
      setUser(null);
      setSession(null);
      profileLoadInProgressRef.current.clear();
      
      console.log('[AuthProvider] Sign out successful');
    } catch (error) {
      console.error('[AuthProvider] Sign out error:', error);
      throw error; // Re-throw so calling code can handle it
    } finally {
      setIsLoading(false);
    }
  };

  const refreshUser = async () => {
    try {
      const { data: { session: currentSession } } = await supabase.auth.getSession();
      if (currentSession?.user) {
        const profile = await loadUserProfile(currentSession.user.id);
        if (profile) {
          const updatedUser: User = {
            id: profile.id,
            email: profile.email,
            username: profile.username,
            avatarUrl: profile.avatar_url,
          };
          setUser(updatedUser);
        }
      }
    } catch (error) {
      console.error('[AuthProvider] Refresh user error:', error);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        isLoading,
        loading: isLoading, // Alias for backward compatibility
        isAuthenticated: !!session,
        signIn,
        signUp,
        signOut,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};