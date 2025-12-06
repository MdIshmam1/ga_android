import { supabase } from './supabase';

export type VerificationCodeType = 'password_reset' | 'email_verification';

interface VerificationCode {
  id: string;
  email: string;
  code: string;
  code_hash: string;
  type: VerificationCodeType;
  expires_at: string;
  used_at: string | null;
  created_at: string;
  last_resend_at: string | null;
}

class VerificationCodeService {
  private readonly CODE_EXPIRY_MINUTES = 30;
  private readonly RESEND_COOLDOWN_SECONDS = 60;

  /**
   * Generate a random 6-digit code (100000-999999)
   */
  private generateCode(): string {
    const min = 100000;
    const max = 999999;
    return String(Math.floor(Math.random() * (max - min + 1)) + min);
  }

  /**
   * Hash a code for secure storage
   * Simple hash function for React Native (since crypto module is not available)
   * In production, consider using a proper hashing library or server-side hashing
   */
  private hashCode(code: string): string {
    // Simple hash function - for better security, use a proper hashing library
    // or hash on the server side
    let hash = 0;
    for (let i = 0; i < code.length; i++) {
      const char = code.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // Convert to 32-bit integer
    }
    // Convert to positive hex string
    return Math.abs(hash).toString(16).padStart(8, '0');
  }

  /**
   * Create a new verification code and store it in the database
   */
  async createCode(email: string, type: VerificationCodeType): Promise<{ success: boolean; code?: string; error?: string }> {
    try {
      // Validate email
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email.trim())) {
        return { success: false, error: 'Invalid email address' };
      }

      const normalizedEmail = email.trim().toLowerCase();
      const code = this.generateCode();
      const codeHash = this.hashCode(code);
      const expiresAt = new Date();
      expiresAt.setMinutes(expiresAt.getMinutes() + this.CODE_EXPIRY_MINUTES);

      // Invalidate any existing unused codes for this email and type
      await supabase
        .from('verification_codes')
        .update({ used_at: new Date().toISOString() })
        .eq('email', normalizedEmail)
        .eq('type', type)
        .is('used_at', null);

      // Insert new code (only store hash, never plain code)
      const { data, error } = await supabase
        .from('verification_codes')
        .insert({
          email: normalizedEmail,
          code_hash: codeHash,
          type,
          expires_at: expiresAt.toISOString(),
        })
        .select()
        .single();

      if (error) {
        console.error('[VerificationCodeService] Error creating code:', error);
        return { success: false, error: 'Failed to create verification code' };
      }

      return { success: true, code };
    } catch (error) {
      console.error('[VerificationCodeService] Error creating code:', error);
      return { success: false, error: 'Failed to create verification code' };
    }
  }

  /**
   * Verify a code is valid and not expired
   */
  async verifyCode(email: string, code: string, type: VerificationCodeType): Promise<{ success: boolean; codeId?: string; error?: string }> {
    try {
      const normalizedEmail = email.trim().toLowerCase();
      const codeHash = this.hashCode(code);

      // Find the code
      const { data, error } = await supabase
        .from('verification_codes')
        .select('id, expires_at, used_at')
        .eq('email', normalizedEmail)
        .eq('type', type)
        .eq('code_hash', codeHash)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error) {
        console.error('[VerificationCodeService] Error verifying code:', error);
        return { success: false, error: 'Failed to verify code' };
      }

      if (!data) {
        return { success: false, error: 'Invalid verification code' };
      }

      // Check if code is already used
      if (data.used_at) {
        return { success: false, error: 'This verification code has already been used' };
      }

      // Check if code is expired
      const expiresAt = new Date(data.expires_at);
      const now = new Date();
      if (now > expiresAt) {
        return { success: false, error: 'Verification code has expired. Please request a new one.' };
      }

      return { success: true, codeId: data.id };
    } catch (error) {
      console.error('[VerificationCodeService] Error verifying code:', error);
      return { success: false, error: 'Failed to verify code' };
    }
  }

  /**
   * Mark a code as used
   */
  async markCodeAsUsed(codeId: string): Promise<{ success: boolean; error?: string }> {
    try {
      const { error } = await supabase
        .from('verification_codes')
        .update({ used_at: new Date().toISOString() })
        .eq('id', codeId);

      if (error) {
        console.error('[VerificationCodeService] Error marking code as used:', error);
        return { success: false, error: 'Failed to mark code as used' };
      }

      return { success: true };
    } catch (error) {
      console.error('[VerificationCodeService] Error marking code as used:', error);
      return { success: false, error: 'Failed to mark code as used' };
    }
  }

  /**
   * Check if resend is allowed (60-second cooldown)
   */
  async canResend(email: string, type: VerificationCodeType): Promise<{ canResend: boolean; secondsRemaining?: number }> {
    try {
      const normalizedEmail = email.trim().toLowerCase();

      // Get the most recent code for this email and type
      const { data, error } = await supabase
        .from('verification_codes')
        .select('last_resend_at, created_at')
        .eq('email', normalizedEmail)
        .eq('type', type)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error || !data) {
        // No previous code, can resend
        return { canResend: true };
      }

      // Check last_resend_at first, then created_at as fallback
      const lastResendTime = data.last_resend_at ? new Date(data.last_resend_at) : new Date(data.created_at);
      const now = new Date();
      const secondsSinceLastResend = Math.floor((now.getTime() - lastResendTime.getTime()) / 1000);

      if (secondsSinceLastResend >= this.RESEND_COOLDOWN_SECONDS) {
        return { canResend: true };
      }

      const secondsRemaining = this.RESEND_COOLDOWN_SECONDS - secondsSinceLastResend;
      return { canResend: false, secondsRemaining };
    } catch (error) {
      console.error('[VerificationCodeService] Error checking resend status:', error);
      // On error, allow resend
      return { canResend: true };
    }
  }

  /**
   * Update last_resend_at when resending
   */
  async updateLastResendAt(email: string, type: VerificationCodeType): Promise<void> {
    try {
      const normalizedEmail = email.trim().toLowerCase();

      // Update the most recent unused code
      await supabase
        .from('verification_codes')
        .update({ last_resend_at: new Date().toISOString() })
        .eq('email', normalizedEmail)
        .eq('type', type)
        .is('used_at', null)
        .order('created_at', { ascending: false })
        .limit(1);
    } catch (error) {
      console.error('[VerificationCodeService] Error updating last_resend_at:', error);
      // Non-critical error, continue
    }
  }

  /**
   * Clean up expired codes (optional maintenance function)
   */
  async cleanupExpiredCodes(): Promise<void> {
    try {
      const { error } = await supabase
        .from('verification_codes')
        .delete()
        .lt('expires_at', new Date().toISOString());

      if (error) {
        console.error('[VerificationCodeService] Error cleaning up expired codes:', error);
      }
    } catch (error) {
      console.error('[VerificationCodeService] Error cleaning up expired codes:', error);
    }
  }
}

export const verificationCodeService = new VerificationCodeService();

