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

    // Call the cleanup function
    const { data, error } = await supabaseAdmin.rpc('cleanup_inactive_anonymous_users');

    if (error) {
      console.error('Error calling cleanup function:', error);
      return new Response(
        JSON.stringify({ success: false, error: error.message || 'Failed to cleanup users' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const deletedCount = data?.deleted_count || 0;
    const deletedIds = data?.deleted_user_ids || [];

    // Delete from auth.users using admin API
    let authDeletedCount = 0;
    for (const userId of deletedIds) {
      try {
        await supabaseAdmin.auth.admin.deleteUser(userId);
        authDeletedCount++;
      } catch (deleteError) {
        console.warn(`Failed to delete auth user ${userId}:`, deleteError);
      }
    }

    console.log(`[cleanup-anonymous-users] Deleted ${deletedCount} anonymous users (${authDeletedCount} from auth)`);

    return new Response(
      JSON.stringify({ 
        success: true, 
        deletedCount,
        authDeletedCount,
        deletedUserIds: deletedIds,
      }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error: any) {
    console.error('Error in cleanup-anonymous-users function:', error);
    return new Response(
      JSON.stringify({ success: false, error: error.message || 'Internal server error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});

