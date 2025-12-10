import { supabase, supabaseUrl } from './supabase';
import { User } from '../types/supabase';
import { verificationCodeService, VerificationCodeType } from './VerificationCodeService';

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
      console.log('[AuthService] signUp called with:', { email, username: username.substring(0, 10) + '...' });
      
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

      // Check if username already exists (case-insensitive)
      const trimmedUsername = username.trim();
      console.log('[AuthService] Checking if username exists:', trimmedUsername);
      
      const { data: existingUsers, error: checkError } = await supabase
        .from('users')
        .select('id, username')
        .ilike('username', trimmedUsername); // Case-insensitive search

      console.log('[AuthService] Username check result:', { 
        found: existingUsers?.length || 0, 
        error: checkError?.message,
        existingUsers: existingUsers?.map(u => u.username)
      });

      if (checkError) {
        console.error('[AuthService] Error checking username:', checkError);
        // Don't fail on check error - proceed and let database constraint handle it
        console.warn('[AuthService] Username check failed, proceeding anyway');
      }

      if (existingUsers && existingUsers.length > 0) {
        console.log('[AuthService] Username already exists:', existingUsers);
        return { success: false, error: 'Username is already taken. Please choose another.' };
      }

      // Sign up with Supabase Auth
      // Note: We disable email confirmation redirect to prevent Supabase's default verification email
      // We use our custom 6-digit code system instead
      console.log('[AuthService] Attempting to create auth user with email:', email);
      const { data: authData, error: authError } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: undefined, // Don't send default verification email
          // Note: To fully disable Supabase's default email, you must also disable
          // "Enable email confirmations" in Supabase Dashboard → Authentication → Settings
        },
      });

      if (authError) {
        console.error('[AuthService] Auth signup error:', authError);
        // Handle "user already exists" error with a helpful message
        if (authError.message?.includes('already registered') || 
            authError.message?.includes('already exists') ||
            authError.code === 'user_already_exists') {
          return { success: false, error: 'An account with this email already exists. Please sign in instead.' };
        }
        throw authError;
      }

      if (authData.user) {
        console.log('[AuthService] Auth user created/found:', {
          id: authData.user.id,
          email: authData.user.email,
          emailConfirmed: authData.user.email_confirmed_at !== null,
          createdAt: authData.user.created_at
        });
        
        // Always require email verification for new signups (even if Supabase auto-confirms)
        // This ensures users verify their email via our 6-digit code system
        const requiresVerification = true;
        
        // The database trigger (handle_new_user) automatically creates the profile
        // We just need to update it with the username
        // Retry logic: The trigger might take a moment to complete
        console.log('[AuthService] Updating user profile with username...', {
          userId: authData.user.id,
          username: trimmedUsername,
          usernameLength: trimmedUsername.length
        });
        
        // Check authentication context before attempting update
        const { data: { session: currentSession }, error: sessionError } = await supabase.auth.getSession();
        console.log('[AuthService] Current session check:', {
          hasSession: !!currentSession,
          sessionUserId: currentSession?.user?.id,
          matchesAuthUser: currentSession?.user?.id === authData.user.id,
          sessionError: sessionError?.message
        });
        
        // Also check auth.uid() directly via a test query
        const { data: { user: currentUser }, error: userError } = await supabase.auth.getUser();
        console.log('[AuthService] Current user check:', {
          hasUser: !!currentUser,
          userId: currentUser?.id,
          matchesAuthUser: currentUser?.id === authData.user.id,
          userError: userError?.message
        });
        
        let profileUpdated = false;
        let lastError: any = null;
        
        // Try up to 3 times with exponential backoff
        for (let attempt = 0; attempt < 3; attempt++) {
          if (attempt > 0) {
            // Wait before retry: 500ms, 1000ms
            const delay = 500 * Math.pow(2, attempt - 1);
            console.log(`[AuthService] Retry attempt ${attempt + 1} after ${delay}ms delay...`);
            await new Promise(resolve => setTimeout(resolve, delay));
          }
          
          console.log(`[AuthService] Update attempt ${attempt + 1}:`, {
            userId: authData.user.id,
            username: trimmedUsername,
            timestamp: new Date().toISOString()
          });
          
          // Try to update the profile
          const { data: updateData, error: updateError } = await supabase
            .from('users')
            .update({
              username: trimmedUsername,
            })
            .eq('id', authData.user.id)
            .select(); // Select to get response data

          if (!updateError) {
            // Success!
            profileUpdated = true;
            console.log('[AuthService] Profile updated successfully:', {
              attempt: attempt + 1,
              updatedRows: updateData?.length || 0,
              data: updateData
            });
            break;
          }
          
          lastError = updateError;
          console.error(`[AuthService] Update attempt ${attempt + 1} failed:`, {
            errorCode: updateError.code,
            errorMessage: updateError.message,
            errorDetails: updateError.details,
            errorHint: updateError.hint,
            fullError: JSON.stringify(updateError, null, 2)
          });
          
          // If username conflict, don't retry
          if (updateError.code === '23505' && updateError.message?.includes('username')) {
            console.log('[AuthService] Username conflict detected');
            return { success: false, error: 'Username is already taken. Please choose another.' };
          }
          
          // If RLS policy violation
          if (updateError.code === '42501' || updateError.message?.includes('policy') || updateError.message?.includes('permission denied')) {
            console.error('[AuthService] RLS policy violation detected:', {
              code: updateError.code,
              message: updateError.message,
              hint: 'This suggests auth.uid() might not match the user id, or RLS policy is blocking the update'
            });
          }
          
          // If profile doesn't exist (trigger hasn't run yet), try insert
          if (updateError.code === 'PGRST116' || updateError.message?.includes('No rows')) {
            console.log('[AuthService] Profile not found, attempting insert...', {
              userId: authData.user.id,
              email,
              username: trimmedUsername
            });
            const { data: insertData, error: insertError } = await supabase
              .from('users')
              .insert({
                id: authData.user.id,
                email,
                username: trimmedUsername,
              })
              .select(); // Select to get response data

            if (!insertError) {
              // Insert succeeded
              profileUpdated = true;
              console.log('[AuthService] Profile created successfully:', {
                attempt: attempt + 1,
                insertedRows: insertData?.length || 0,
                data: insertData
              });
              break;
            }
            
            console.error('[AuthService] Insert failed:', {
              errorCode: insertError.code,
              errorMessage: insertError.message,
              errorDetails: insertError.details,
              errorHint: insertError.hint,
              fullError: JSON.stringify(insertError, null, 2)
            });
            
            // If username conflict on insert, don't retry
            if (insertError.code === '23505' && insertError.message?.includes('username')) {
              return { success: false, error: 'Username is already taken. Please choose another.' };
            }
            
            // If RLS policy violation on insert
            if (insertError.code === '42501' || insertError.message?.includes('policy') || insertError.message?.includes('permission denied')) {
              console.error('[AuthService] RLS policy violation on insert:', {
                code: insertError.code,
                message: insertError.message,
                hint: 'This suggests auth.uid() might not match the user id, or RLS policy is blocking the insert'
              });
            }
            
            // Other insert errors - continue to retry
            lastError = insertError;
          }
        }
        
        // If all attempts failed, return error
        if (!profileUpdated) {
          console.error('[AuthService] Failed to update/create profile after all retries:', lastError);
          return { 
            success: false, 
            error: lastError?.message || 'Failed to create profile. Please try again.' 
          };
        }


        // Always send verification code for new signups
        console.log('[AuthService] Sending email verification code for new signup...');
        const codeResult = await this.requestEmailVerificationCode(email);
        if (codeResult.success) {
          return { 
            success: true, 
            requiresVerification: true 
          };
        } else {
          console.warn('[AuthService] Failed to send verification code, but continuing with signup');
        return { 
          success: true, 
            requiresVerification: true 
        };
        }
      }

      return { success: false, error: 'Failed to create user' };
    } catch (error: any) {
      console.error('[AuthService] Sign up error:', error);
      return { success: false, error: error.message || 'Sign up failed' };
    }
  }

  async signIn(email: string, password: string): Promise<{ success: boolean; error?: string }> {
    try {
      console.log('[AuthService] signIn called for email:', email);
      console.log('[AuthService] Calling supabase.auth.signInWithPassword...');
      
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      console.log('[AuthService] signInWithPassword response received');

      if (error) {
        console.error('[AuthService] Sign in error details:', {
          message: error.message,
          status: error.status,
          name: error.name,
        });
        throw error;
      }

      if (data.user) {
        console.log('[AuthService] Sign in successful, user:', data.user.id);
        console.log('[AuthService] Loading user profile...');
        
        // Add timeout to loadUserProfile to prevent hanging
        const profilePromise = this.loadUserProfile(data.user.id);
        const timeoutPromise = new Promise((_, reject) => 
          setTimeout(() => reject(new Error('Profile load timeout')), 10000)
        );
        
        try {
          await Promise.race([profilePromise, timeoutPromise]);
          console.log('[AuthService] User profile loaded successfully');
        } catch (profileError: any) {
          console.warn('[AuthService] Profile load failed or timed out:', profileError.message);
          // Don't fail login if profile load fails - user can still log in
        }
        
        return { success: true };
      }

      console.warn('[AuthService] Sign in returned no user');
      return { success: false, error: 'Sign in failed' };
    } catch (error: any) {
      console.error('[AuthService] Sign in error:', error);
      // Provide more specific error messages
      if (error.message?.includes('Invalid login credentials') || error.message?.includes('Invalid')) {
        return { success: false, error: 'Invalid email or password' };
      }
      if (error.message?.includes('Email not confirmed')) {
        return { success: false, error: 'Please verify your email address before logging in' };
      }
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

  /**
   * Helper method to call Supabase Edge Function
   */
  private async callEdgeFunction(functionName: string, body: any): Promise<{ success: boolean; error?: string; data?: any }> {
    try {
      const { data, error } = await supabase.functions.invoke(functionName, {
        body,
      });

      if (error) {
        console.error(`[AuthService] Edge Function ${functionName} error:`, error);
        return { success: false, error: error.message || 'Failed to call service' };
      }

      if (data && !data.success) {
        return { success: false, error: data.error || 'Service returned an error' };
      }

      return { success: true, data };
    } catch (error: any) {
      console.error(`[AuthService] Edge Function ${functionName} exception:`, error);
      return { success: false, error: error.message || 'Failed to call service' };
    }
  }

  /**
   * Request a password reset code (replaces old resetPassword method)
   * Generates a 6-digit code and sends it via email
   */
  async requestPasswordResetCode(email: string): Promise<{ success: boolean; error?: string }> {
    try {
      // Validate email
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email.trim())) {
        return { success: false, error: 'Please enter a valid email address' };
      }

      // Generate and store code
      const result = await verificationCodeService.createCode(email, 'password_reset');
      
      if (!result.success || !result.code) {
        return { success: false, error: result.error || 'Failed to generate verification code' };
      }

      // Send email with code via Edge Function
      const emailResult = await this.callEdgeFunction('send-verification-code', {
        email: email.trim(),
        code: result.code,
        type: 'password_reset',
      });

      if (!emailResult.success) {
        console.error('[AuthService] Error sending password reset email:', emailResult.error);
        return { success: false, error: emailResult.error || 'Failed to send verification code email' };
      }

      return { success: true };
    } catch (error: any) {
      console.error('[AuthService] Request password reset code error:', error);
      return { success: false, error: error.message || 'Failed to request password reset code' };
    }
  }

  /**
   * Legacy method - kept for backward compatibility but redirects to new method
   */
  async resetPassword(email: string): Promise<{ success: boolean; error?: string }> {
    return this.requestPasswordResetCode(email);
  }

  /**
   * Verify password reset code (without updating password yet)
   * Returns success if code is valid, allowing user to proceed to password setting
   */
  async verifyPasswordResetCode(email: string, code: string): Promise<{ success: boolean; error?: string }> {
    try {
      // Validate inputs
      if (!email.trim() || !code.trim()) {
        return { success: false, error: 'Please enter email and verification code' };
      }

      // Verify the code
      const verifyResult = await verificationCodeService.verifyCode(email, code, 'password_reset');
      
      if (!verifyResult.success || !verifyResult.codeId) {
        return { success: false, error: verifyResult.error || 'Invalid or expired verification code' };
      }

      // Mark code as used (but keep it for password update verification)
      // Actually, don't mark as used yet - mark it when password is successfully updated
      // For now, just return success - the code will be marked as used when password is set
      
      return { success: true };
    } catch (error: any) {
      console.error('[AuthService] Verify password reset code error:', error);
      return { success: false, error: error.message || 'Failed to verify code' };
    }
  }

  /**
   * Update password after code verification
   * This should be called after verifyPasswordResetCode succeeds
   * Uses Edge Function with admin API to directly update password
   */
  async updatePasswordAfterCodeVerification(email: string, code: string, newPassword: string): Promise<{ success: boolean; error?: string }> {
    try {
      // Validate inputs
      if (!email.trim() || !code.trim() || !newPassword.trim()) {
        return { success: false, error: 'Please fill in all fields' };
      }

      if (newPassword.length < 6) {
        return { success: false, error: 'Password must be at least 6 characters' };
      }

      // Verify the code again (to ensure it's still valid)
      const verifyResult = await verificationCodeService.verifyCode(email, code, 'password_reset');
      
      if (!verifyResult.success || !verifyResult.codeId) {
        return { success: false, error: verifyResult.error || 'Invalid or expired verification code' };
      }

      // Mark code as used (code verification succeeded)
      await verificationCodeService.markCodeAsUsed(verifyResult.codeId);

      // Update password via Edge Function (uses admin API)
      const updateResult = await this.callEdgeFunction('update-password', {
        email: email.trim(),
        newPassword,
      });

      if (!updateResult.success) {
        return { success: false, error: updateResult.error || 'Failed to update password' };
      }
      
      return { success: true };
    } catch (error: any) {
      console.error('[AuthService] Update password after code verification error:', error);
      return { success: false, error: error.message || 'Failed to update password' };
    }
  }

  /**
   * Legacy method - kept for backward compatibility
   */
  async confirmPasswordReset(newPassword: string, accessToken?: string, tokenHash?: string): Promise<{ success: boolean; error?: string }> {
    // This method is deprecated - use verifyPasswordResetCode instead
    // But keep for backward compatibility with deep linking (which we're removing)
    try {
      if (tokenHash) {
        try {
          const { data, error: verifyError } = await supabase.auth.verifyOtp({
            token_hash: tokenHash,
            type: 'recovery',
          });
          
          if (verifyError || !data.session) {
            return { success: false, error: 'Invalid or expired reset link.' };
          }
        } catch (hashErr: any) {
          return { success: false, error: 'Invalid or expired reset link.' };
        }
      } else if (accessToken) {
        const { data: { session }, error: sessionError } = await supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: '',
        });
        
        if (sessionError || !session) {
          return { success: false, error: 'Invalid or expired reset link.' };
        }
      } else {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) {
          return { success: false, error: 'No active session.' };
        }
      }

      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      });

      if (error) throw error;
      return { success: true };
    } catch (error: any) {
      return { success: false, error: error.message || 'Password reset failed' };
    }
  }

  async verifyEmail(token: string, tokenType: 'access_token' | 'hash' = 'access_token'): Promise<{ success: boolean; error?: string }> {
    try {
      // Handle token_hash from Supabase web URLs (similar to password reset)
      if (tokenType === 'hash') {
        console.log('[AuthService] Verifying email with token_hash');
        const { data, error } = await supabase.auth.verifyOtp({
          token_hash: token,
          type: 'signup',
        });
        
        if (error) {
          console.error('[AuthService] Token hash verification error:', error);
          return { success: false, error: 'Invalid or expired verification link. Please request a new verification email.' };
        }

        if (!data.session) {
          return { success: false, error: 'Failed to establish session. Please request a new verification email.' };
        }

        // Check if email is now verified
        if (data.user?.email_confirmed_at) {
          console.log('[AuthService] Email verified successfully via token_hash');
          return { success: true };
        } else {
          return { success: false, error: 'Email verification failed. Please try clicking the link again.' };
        }
      }

      // Handle access_token from deep links
      // Try to set the session with the access token
      // This automatically verifies the email if the token is valid
      const { data: { session }, error: sessionError } = await supabase.auth.setSession({
        access_token: token,
        refresh_token: '', // Not needed for email verification
      });

      if (sessionError) {
        // Fallback: try verifyOtp with the token as hash (in case it's actually a hash)
        console.log('[AuthService] Session setup failed, trying verifyOtp as fallback');
        const { data, error } = await supabase.auth.verifyOtp({
          token_hash: token,
          type: 'signup',
        });

        if (error) {
          console.error('[AuthService] VerifyOtp fallback error:', error);
          return { success: false, error: error.message || 'Email verification failed' };
        }

        if (data.user?.email_confirmed_at) {
          return { success: true };
        }
        return { success: false, error: 'Email verification failed. Please try clicking the link again.' };
      }

      // Check if email is now verified
      if (session?.user?.email_confirmed_at) {
        console.log('[AuthService] Email verified successfully via access_token');
        return { success: true };
      } else {
        return { success: false, error: 'Email verification failed. Please try clicking the link again.' };
      }
    } catch (error: any) {
      console.error('[AuthService] Verify email error:', error);
      return { success: false, error: error.message || 'Email verification failed' };
    }
  }

  /**
   * Request email verification code
   * Generates a 6-digit code and sends it via email
   */
  async requestEmailVerificationCode(email: string): Promise<{ success: boolean; error?: string }> {
    try {
      // Validate email
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email.trim())) {
        return { success: false, error: 'Please enter a valid email address' };
      }

      // Generate and store code
      const result = await verificationCodeService.createCode(email, 'email_verification');
      
      if (!result.success || !result.code) {
        return { success: false, error: result.error || 'Failed to generate verification code' };
      }

      // Send email with code via Edge Function
      const emailResult = await this.callEdgeFunction('send-verification-code', {
        email: email.trim(),
        code: result.code,
        type: 'email_verification',
      });

      if (!emailResult.success) {
        console.error('[AuthService] Error sending verification email:', emailResult.error);
        return { success: false, error: emailResult.error || 'Failed to send verification code email' };
      }

      return { success: true };
    } catch (error: any) {
      console.error('[AuthService] Request email verification code error:', error);
      return { success: false, error: error.message || 'Failed to request verification code' };
    }
  }

  /**
   * Verify email verification code and confirm email
   * This should be called after user enters the code
   */
  async verifyEmailVerificationCode(email: string, code: string): Promise<{ success: boolean; error?: string }> {
    try {
      // Validate inputs
      if (!email.trim() || !code.trim()) {
        return { success: false, error: 'Please enter email and verification code' };
      }

      // Verify the code
      const verifyResult = await verificationCodeService.verifyCode(email, code, 'email_verification');
      
      if (!verifyResult.success || !verifyResult.codeId) {
        return { success: false, error: verifyResult.error || 'Invalid or expired verification code' };
      }

      // Mark code as used
      await verificationCodeService.markCodeAsUsed(verifyResult.codeId);

      // Get user by email to verify their email address
      // We need to use Supabase admin API via Edge Function to update email_confirmed_at
      const confirmResult = await this.callEdgeFunction('confirm-email', {
        email: email.trim(),
      });

      if (!confirmResult.success) {
        return { success: false, error: confirmResult.error || 'Failed to confirm email address' };
      }

      return { success: true };
    } catch (error: any) {
      console.error('[AuthService] Verify email verification code error:', error);
      return { success: false, error: error.message || 'Failed to verify code' };
    }
  }

  /**
   * Resend email verification code
   * Replaces old resendVerificationEmail method
   */
  async resendVerificationEmail(email: string): Promise<{ success: boolean; error?: string; canResend?: boolean; secondsRemaining?: number }> {
    try {
      // Check if resend is allowed (cooldown)
      const resendCheck = await verificationCodeService.canResend(email, 'email_verification');
      
      if (!resendCheck.canResend) {
        return { 
          success: false, 
          canResend: false,
          secondsRemaining: resendCheck.secondsRemaining,
          error: `Please wait ${resendCheck.secondsRemaining} seconds before requesting a new code.` 
        };
      }

      // Create new code
      const result = await this.requestEmailVerificationCode(email);
      
      if (result.success) {
        // Update last_resend_at
        await verificationCodeService.updateLastResendAt(email, 'email_verification');
      }

      return result;
    } catch (error: any) {
      console.error('[AuthService] Resend verification error:', error);
      return { success: false, error: error.message || 'Failed to resend verification code' };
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

      // Check if username already exists (excluding current user) - case insensitive
      const { data: existingUsers, error: checkError } = await supabase
        .from('users')
        .select('id')
        .ilike('username', newUsername.trim())
        .neq('id', userId);

      if (checkError && checkError.code !== 'PGRST116') {
        console.error('[AuthService] Error checking username:', checkError);
        return { success: false, error: 'Failed to check username availability' };
      }

      if (existingUsers && existingUsers.length > 0) {
        return { success: false, error: 'Username is already taken. Please choose another.' };
      }

      // Update username in users table
      const { error } = await supabase
        .from('users')
        .update({ username: newUsername.trim() })
        .eq('id', userId);

      if (error) throw error;

      // Reload profile
      await this.loadUserProfile(userId);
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