// Supabase Edge Function: send-push-notification
// Sends push notifications via APNs (iOS) and FCM (Android)

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface PushRequest {
  userId: string;
  title: string;
  body: string;
  category: 'challenges' | 'achievements' | 'reminders' | 'social';
  data?: Record<string, any>;
}

interface DeviceToken {
  token: string;
  platform: 'ios' | 'android';
}

serve(async (req) => {
  // Handle CORS preflight
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("PROJECT_URL") || Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SERVICE_ROLE_KEY") || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const fcmServerKey = Deno.env.get("FCM_SERVER_KEY");
    // APNs would require additional setup with certificates

    if (!supabaseUrl || !serviceRoleKey) {
      throw new Error("Missing required environment variables");
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey);

    const { userId, title, body, category, data }: PushRequest = await req.json();

    if (!userId || !title || !body) {
      throw new Error("Missing required fields: userId, title, body");
    }

    // Get active device tokens for this user
    const { data: tokens, error: tokensError } = await supabase
      .from("device_tokens")
      .select("token, platform")
      .eq("user_id", userId)
      .eq("status", "active");

    if (tokensError) {
      throw tokensError;
    }

    if (!tokens || tokens.length === 0) {
      return new Response(
        JSON.stringify({ 
          success: true, 
          message: "No active device tokens found",
          sent: 0 
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Group tokens by platform
    const iosTokens = tokens.filter((t: DeviceToken) => t.platform === "ios");
    const androidTokens = tokens.filter((t: DeviceToken) => t.platform === "android");

    let sentCount = 0;
    const errors: string[] = [];

    // Send to Android devices via FCM
    if (androidTokens.length > 0 && fcmServerKey) {
      for (const deviceToken of androidTokens) {
        try {
          const response = await fetch("https://fcm.googleapis.com/fcm/send", {
            method: "POST",
            headers: {
              "Authorization": `key=${fcmServerKey}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              to: deviceToken.token,
              notification: {
                title,
                body,
                android_channel_id: category,
                click_action: "OPEN_ACTIVITY",
              },
              data: {
                ...data,
                category,
              },
              priority: "high",
            }),
          });

          if (response.ok) {
            sentCount++;
            // Update last_used_at
            await supabase
              .from("device_tokens")
              .update({ last_used_at: new Date().toISOString() })
              .eq("token", deviceToken.token);
          } else {
            const errorText = await response.text();
            errors.push(`FCM error: ${errorText}`);
            
            // Check if token is invalid and mark as expired
            if (errorText.includes("NotRegistered") || errorText.includes("InvalidRegistration")) {
              await supabase
                .from("device_tokens")
                .update({ status: "expired" })
                .eq("token", deviceToken.token);
            }
          }
        } catch (error) {
          errors.push(`FCM send error: ${error}`);
        }
      }
    }

    // For iOS, you would need to implement APNs sending
    // This requires more complex setup with JWT tokens or certificates
    // For now, we'll just log that iOS notifications would be sent
    if (iosTokens.length > 0) {
      console.log(`[send-push-notification] Would send to ${iosTokens.length} iOS devices`);
      console.log("[send-push-notification] APNs integration requires additional setup");
      // In production, implement APNs sending using:
      // - APNS_KEY_ID, APNS_TEAM_ID, APNS_KEY (p8 file contents)
      // - Use @apns/server or similar library
    }

    return new Response(
      JSON.stringify({
        success: true,
        sent: sentCount,
        total: tokens.length,
        errors: errors.length > 0 ? errors : undefined,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );

  } catch (error) {
    console.error("[send-push-notification] Error:", error);
    return new Response(
      JSON.stringify({ 
        success: false, 
        error: error.message || "Unknown error" 
      }),
      { 
        status: 400, 
        headers: { ...corsHeaders, "Content-Type": "application/json" } 
      }
    );
  }
});

