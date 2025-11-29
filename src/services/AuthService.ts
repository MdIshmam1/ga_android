import { supabase } from './supabase';
import { User } from '../types/supabase';

export interface AuthUser {
  id: string;
  email: string | undefined;
  username?: string;
  avatar_url?: string;
}

class AuthService {
  private currentUser: AuthUser | null = null;

  async initialize() {
    try {
      // Check if user is already logged in
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        await this.loadUserProfile(user.id);
      }
      // Note: We don't set up onAuthStateChange here anymore
      // It's handled in AuthContext to avoid duplicate listeners
    } catch (error) {
      console.error('[AuthService] Error initializing:', error);
    }
  }

  private async loadUserProfile(userId: string) {
    try {
      const { data, error } = await supabase
        .from('users')
        .select('*')
        .eq('id', userId)
        .single();

      if (error) throw error;

      if (data) {
        this.currentUser = {
          id: data.id,
          email: data.email || undefined,
          username: data.username || undefined,
          avatar_url: data.avatar_url || undefined,
        };
        console.log('[AuthService] User profile loaded:', this.currentUser);
      }
    } catch (error) {
      console.error('[AuthService] Error loading user profile:', error);
    }
  }

  async signUp(email: string, password: string, username: string): Promise<{ success: boolean; error?: string; requiresVerification?: boolean }> {
    try {
      // Validate username
      if (!username || username.trim().length < 3) {
        return { success: false, error: 'Username must be at least 3 characters' };
      }

      if (username.length > 20) {
        return { success: false, error: 'Username must be 20 characters or less' };
      }

      if (/\s/.test(username)) {
        return { success: false, error: 'Username cannot contain spaces' };
      }

      if (!/^[a-zA-Z0-9_]+$/.test(username)) {
        return { success: false, error: 'Username can only contain letters, numbers, and underscores' };
      }

      // Check if username already exists
      const { data: existingUser, error: checkError } = await supabase
        .from('users')
        .select('id')
        .eq('username', username.trim())
        .maybeSingle();

      if (checkError && checkError.code !== 'PGRST116') {
        console.error('[AuthService] Error checking username:', checkError);
        return { success: false, error: 'Failed to check username availability' };
      }

      if (existingUser) {
        return { success: false, error: 'Username is already taken. Please choose another.' };
      }

      // Sign up with Supabase Auth
      const { data: authData, error: authError } = await supabase.auth.signUp({
        email,
        password,
      });

      if (authError) throw authError;

      if (authData.user) {
        // Check if email verification is required
        const requiresVerification = authData.user.email_confirmed_at === null;
        
        // Create user profile (even if email not verified yet)
        const { error: profileError } = await supabase
          .from('users')
          .insert({
            id: authData.user.id,
            email,
            username: username.trim(),
          });

        if (profileError) {
          // If username conflict, rollback auth signup
          if (profileError.code === '23505') {
            // Try to delete the auth user if profile creation fails
            try {
              await supabase.auth.admin.deleteUser(authData.user.id);
            } catch (deleteError) {
              console.error('[AuthService] Error deleting user after conflict:', deleteError);
            }
            return { success: false, error: 'Username is already taken. Please choose another.' };
          }
          console.error('[AuthService] Error creating profile:', profileError);
          return { success: false, error: profileError.message || 'Failed to create profile' };
        }

        // Try to load user profile if session exists
        if (authData.session) {
          await this.loadUserProfile(authData.user.id);
        }
        
        return { 
          success: true, 
          requiresVerification: requiresVerification 
        };
      }

      return { success: false, error: 'Failed to create user' };
    } catch (error: any) {
      console.error('[AuthService] Sign up error:', error);
      return { success: false, error: error.message || 'Sign up failed' };
    }
  }

  async signIn(email: string, password: string): Promise<{ success: boolean; error?: string }> {
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) throw error;

      if (data.user) {
        await this.loadUserProfile(data.user.id);
        return { success: true };
      }

      return { success: false, error: 'Sign in failed' };
    } catch (error: any) {
      console.error('[AuthService] Sign in error:', error);
      return { success: false, error: error.message || 'Sign in failed' };
    }
  }

  async signOut(): Promise<void> {
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      this.currentUser = null;
      console.log('[AuthService] User signed out');
    } catch (error) {
      console.error('[AuthService] Sign out error:', error);
    }
  }

  async updateProfile(updates: {
    age?: number | null;
    username?: string;
    avatar_url?: string | null;
    height?: number | null;
    weight?: number | null;
    gender?: string | null;
    profile_image_url?: string;
  }): Promise<{ success: boolean; error?: string }> {
    // Get user ID from currentUser or from Supabase auth directly
    let userId: string | null = null;
    
    if (this.currentUser) {
      userId = this.currentUser.id;
    } else {
      // Try to get user from Supabase auth if currentUser is not set
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (user) {
          userId = user.id;
        }
      } catch (error) {
        console.error('[AuthService] Error getting user from auth:', error);
      }
    }

    if (!userId) {
      return { success: false, error: 'No user logged in' };
    }

    try {
      const { error } = await supabase
        .from('users')
        .update(updates)
        .eq('id', userId);

      if (error) throw error;

      // Reload profile if currentUser exists, otherwise just update currentUser
      if (this.currentUser) {
        await this.loadUserProfile(userId);
      } else {
        // Initialize currentUser if it wasn't set
        await this.loadUserProfile(userId);
      }
      return { success: true };
    } catch (error: any) {
      console.error('[AuthService] Update profile error:', error);
      return { success: false, error: error.message || 'Update failed' };
    }
  }

  async resetPassword(email: string): Promise<{ success: boolean; error?: string }> {
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: 'workouttracker://reset-password', // Deep link for mobile app
      });

      if (error) throw error;
      return { success: true };
    } catch (error: any) {
      console.error('[AuthService] Reset password error:', error);
      return { success: false, error: error.message || 'Reset failed' };
    }
  }

  async resendVerificationEmail(email: string): Promise<{ success: boolean; error?: string }> {
    try {
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: email,
      });

      if (error) throw error;
      return { success: true };
    } catch (error: any) {
      console.error('[AuthService] Resend verification error:', error);
      return { success: false, error: error.message || 'Failed to resend email' };
    }
  }

  async checkEmailVerification(): Promise<boolean> {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      return user?.email_confirmed_at !== null;
    } catch (error) {
      console.error('[AuthService] Check verification error:', error);
      return false;
    }
  }

  async updateEmail(newEmail: string): Promise<{ success: boolean; error?: string }> {
    if (!this.currentUser) {
      return { success: false, error: 'No user logged in' };
    }

    try {
      // Validate email format
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(newEmail)) {
        return { success: false, error: 'Invalid email format' };
      }

      // Update email in Supabase Auth
      const { error: authError } = await supabase.auth.updateUser({
        email: newEmail,
      });

      if (authError) throw authError;

      // Update email in users table
      const { error: profileError } = await supabase
        .from('users')
        .update({ email: newEmail })
        .eq('id', this.currentUser.id);

      if (profileError) throw profileError;

      // Reload profile
      await this.loadUserProfile(this.currentUser.id);
      return { success: true };
    } catch (error: any) {
      console.error('[AuthService] Update email error:', error);
      return { success: false, error: error.message || 'Failed to update email' };
    }
  }

  async updateUsername(newUsername: string): Promise<{ success: boolean; error?: string }> {
    if (!this.currentUser) {
      return { success: false, error: 'No user logged in' };
    }

    try {
      // Validate username
      if (!newUsername || newUsername.trim().length < 3) {
        return { success: false, error: 'Username must be at least 3 characters' };
      }

      if (newUsername.length > 20) {
        return { success: false, error: 'Username must be 20 characters or less' };
      }

      if (/\s/.test(newUsername)) {
        return { success: false, error: 'Username cannot contain spaces' };
      }

      if (!/^[a-zA-Z0-9_]+$/.test(newUsername)) {
        return { success: false, error: 'Username can only contain letters, numbers, and underscores' };
      }

      // Check if username already exists (excluding current user)
      const { data: existingUser, error: checkError } = await supabase
        .from('users')
        .select('id')
        .eq('username', newUsername.trim())
        .neq('id', this.currentUser.id)
        .maybeSingle();

      if (checkError && checkError.code !== 'PGRST116') {
        console.error('[AuthService] Error checking username:', checkError);
        return { success: false, error: 'Failed to check username availability' };
      }

      if (existingUser) {
        return { success: false, error: 'Username is already taken. Please choose another.' };
      }

      // Update username in users table
      const { error } = await supabase
        .from('users')
        .update({ username: newUsername.trim() })
        .eq('id', this.currentUser.id);

      if (error) throw error;

      // Reload profile
      await this.loadUserProfile(this.currentUser.id);
      return { success: true };
    } catch (error: any) {
      console.error('[AuthService] Update username error:', error);
      return { success: false, error: error.message || 'Failed to update username' };
    }
  }

  async updatePassword(currentPassword: string, newPassword: string): Promise<{ success: boolean; error?: string }> {
    if (!this.currentUser) {
      return { success: false, error: 'No user logged in' };
    }

    try {
      // Validate new password
      if (!newPassword || newPassword.length < 6) {
        return { success: false, error: 'Password must be at least 6 characters' };
      }

      // Verify current password by attempting to sign in
      const { data: { user } } = await supabase.auth.getUser();
      if (!user || !user.email) {
        return { success: false, error: 'User email not found' };
      }

      // Try to sign in with current password to verify it
      const { error: verifyError } = await supabase.auth.signInWithPassword({
        email: user.email,
        password: currentPassword,
      });

      if (verifyError) {
        return { success: false, error: 'Current password is incorrect' };
      }

      // Update password
      const { error: updateError } = await supabase.auth.updateUser({
        password: newPassword,
      });

      if (updateError) throw updateError;

      return { success: true };
    } catch (error: any) {
      console.error('[AuthService] Update password error:', error);
      return { success: false, error: error.message || 'Failed to update password' };
    }
  }

  getCurrentUser(): AuthUser | null {
    return this.currentUser;
  }

  isAuthenticated(): boolean {
    return this.currentUser !== null;
  }
}

export const authService = new AuthService();