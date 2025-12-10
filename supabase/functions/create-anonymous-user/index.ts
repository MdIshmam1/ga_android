import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { corsHeaders } from '../_shared/cors.ts';

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    // Get environment variables
    const PROJECT_URL = Deno.env.get('PROJECT_URL') || Deno.env.get('SUPABASE_URL') || '';
    const SERVICE_ROLE_KEY = Deno.env.get('SERVICE_ROLE_KEY') || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';

    if (!PROJECT_URL || !SERVICE_ROLE_KEY) {
      throw new Error('Missing required environment variables');
    }

    // Create admin client
    const supabaseAdmin = createClient(PROJECT_URL, SERVICE_ROLE_KEY, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

    // Parse request body
    const { email, password, device_id } = await req.json();

    if (!email || !password) {
      return new Response(
        JSON.stringify({ success: false, error: 'Email and password are required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Rate limiting: Check if device already has an anonymous account
    if (device_id) {
      const { data: existingUser } = await supabaseAdmin
        .from('users')
        .select('id')
        .eq('device_id', device_id)
        .eq('is_anonymous', true)
        .single();

      if (existingUser) {
        // Update last activity and return existing user
        await supabaseAdmin
          .from('users')
          .update({ last_activity_at: new Date().toISOString() })
          .eq('id', existingUser.id);

        return new Response(
          JSON.stringify({ 
            success: true, 
            userId: existingUser.id,
            email: email,
            existing: true,
          }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
    }

    // Create auth user FIRST (ensures FK constraint is satisfied)
    const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true, // Auto-confirm email for anonymous users
      user_metadata: {
        is_anonymous: true,
      },
    });

    if (authError || !authData.user) {
      console.error('Error creating auth user:', authError);
      
      return new Response(
        JSON.stringify({ success: false, error: authError?.message || 'Failed to create auth user' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const userId = authData.user.id;
    const username = `User_${userId.slice(0, 8)}`;

    // Small delay to ensure any database triggers have completed
    await new Promise(resolve => setTimeout(resolve, 200));

    // Check if profile already exists (might be auto-created by trigger)
    const { data: existingProfile, error: checkError } = await supabaseAdmin
      .from('users')
      .select('id')
      .eq('id', userId)
      .single();

    let profileError = null;

    if (existingProfile) {
      // Profile exists, update it
      console.log('Profile already exists, updating...');
      const { error: updateError } = await supabaseAdmin
        .from('users')
        .update({
          email: email,
          username: username,
          is_anonymous: true,
          device_id: device_id || null,
          last_activity_at: new Date().toISOString(),
        })
        .eq('id', userId);
      
      profileError = updateError;
    } else {
      // Profile doesn't exist, insert it
      console.log('Profile does not exist, inserting...');
      const { error: insertError } = await supabaseAdmin
        .from('users')
        .insert({
          id: userId,
          email: email,
          username: username,
          is_anonymous: true,
          device_id: device_id || null,
          last_activity_at: new Date().toISOString(),
        });
      
      profileError = insertError;
    }

    if (profileError) {
      console.error('Error creating/updating user profile:', profileError);
      console.error('Profile error details:', JSON.stringify(profileError, null, 2));
      console.error('Error code:', profileError.code);
      console.error('Error message:', profileError.message);
      console.error('Error hint:', profileError.hint);
      console.error('Error details:', profileError.details);
      
      // Clean up auth user if profile creation fails
      await supabaseAdmin.auth.admin.deleteUser(userId).catch(() => {
        console.warn('Could not clean up auth user');
      });
      
      return new Response(
        JSON.stringify({ 
          success: false, 
          error: 'Database error creating new user',
          details: profileError.message || 'Unknown error',
          code: profileError.code || 'unknown',
          hint: profileError.hint || null,
          fullError: JSON.stringify(profileError)
        }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    return new Response(
      JSON.stringify({ 
        success: true, 
        userId: userId,
        email: email,
      }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error: any) {
    console.error('Error in create-anonymous-user function:', error);
    return new Response(
      JSON.stringify({ success: false, error: error.message || 'Internal server error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});

