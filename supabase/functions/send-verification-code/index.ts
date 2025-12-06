import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { corsHeaders } from '../_shared/cors.ts';

interface RequestBody {
  email: string;
  code: string;
  type: 'password_reset' | 'email_verification';
}

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    // Get Resend API key from environment variables
    const resendApiKey = Deno.env.get('RESEND_API_KEY');
    if (!resendApiKey) {
      console.error('[send-verification-code] RESEND_API_KEY not found in environment');
      return new Response(
        JSON.stringify({ success: false, error: 'Email service not configured' }),
        {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      );
    }

    // Parse request body
    const { email, code, type }: RequestBody = await req.json();

    // Validate inputs
    if (!email || !code || !type) {
      return new Response(
        JSON.stringify({ success: false, error: 'Missing required fields' }),
        {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      );
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return new Response(
        JSON.stringify({ success: false, error: 'Invalid email address' }),
        {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      );
    }

    // Determine email subject and content based on type
    let subject: string;
    let htmlContent: string;
    let textContent: string;

    if (type === 'password_reset') {
      subject = 'Reset Your Password - WorkoutTracker';
      htmlContent = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
          <h2 style="color: #333;">Reset Your Password</h2>
          <p>You requested to reset your password for your WorkoutTracker account.</p>
          <p style="font-size: 24px; font-weight: bold; color: #007AFF; letter-spacing: 4px; text-align: center; padding: 20px; background: #f5f5f5; border-radius: 8px; margin: 20px 0;">
            ${code}
          </p>
          <p>Enter this code in the app to reset your password.</p>
          <p style="color: #666; font-size: 14px;">This code will expire in 30 minutes.</p>
          <p style="color: #666; font-size: 14px;">If you didn't request this code, you can safely ignore this email.</p>
        </div>
      `;
      textContent = `Reset Your Password\n\nYour password reset code is: ${code}\n\nEnter this code in the app to reset your password.\n\nThis code will expire in 30 minutes.\n\nIf you didn't request this code, you can safely ignore this email.`;
    } else {
      // email_verification
      subject = 'Verify Your Email - WorkoutTracker';
      htmlContent = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
          <h2 style="color: #333;">Verify Your Email</h2>
          <p>Welcome to WorkoutTracker! Please verify your email address to complete your account setup.</p>
          <p style="font-size: 24px; font-weight: bold; color: #007AFF; letter-spacing: 4px; text-align: center; padding: 20px; background: #f5f5f5; border-radius: 8px; margin: 20px 0;">
            ${code}
          </p>
          <p>Enter this code in the app to verify your email address.</p>
          <p style="color: #666; font-size: 14px;">This code will expire in 30 minutes.</p>
        </div>
      `;
      textContent = `Verify Your Email\n\nYour verification code is: ${code}\n\nEnter this code in the app to verify your email address.\n\nThis code will expire in 30 minutes.`;
    }

    // Get sender email from environment or use default
    const fromEmail = Deno.env.get('RESEND_FROM_EMAIL') || 'onboarding@resend.dev';

    // Call Resend API to send email
    const resendResponse = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromEmail,
        to: email,
        subject: subject,
        html: htmlContent,
        text: textContent,
      }),
    });

    if (!resendResponse.ok) {
      const errorText = await resendResponse.text();
      console.error('[send-verification-code] Resend API error:', resendResponse.status, errorText);
      return new Response(
        JSON.stringify({ 
          success: false, 
          error: 'Failed to send email. Please try again later.' 
        }),
        {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      );
    }

    const resendData = await resendResponse.json();
    console.log('[send-verification-code] Email sent successfully:', resendData.id);

    return new Response(
      JSON.stringify({ success: true }),
      {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  } catch (error) {
    console.error('[send-verification-code] Error:', error);
    return new Response(
      JSON.stringify({ 
        success: false, 
        error: 'An unexpected error occurred' 
      }),
      {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  }
});

