// Supabase Edge Function: send-push-notification
// Sends push notifications via APNs (iOS) and FCM (Android)

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { SignJWT, importPKCS8 } from "https://deno.land/x/jose@v5.2.0/index.ts";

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

/**
 * Generate JWT token for APNs authentication
 */
async function generateAPNsJWT(keyId: string, teamId: string, privateKey: string): Promise<string> {
  try {
    // Import the private key (must be in PKCS#8 PEM format)
    const key = await importPKCS8(privateKey, "ES256");
    
    // Create and sign the JWT
    const jwt = await new SignJWT({
      iss: teamId,
    })
      .setProtectedHeader({
        alg: "ES256",
        kid: keyId,
      })
      .setIssuedAt()
      .sign(key);
    
    return jwt;
  } catch (error: any) {
    console.error("[generateAPNsJWT] Error details:", error);
    throw new Error(`Failed to generate APNs JWT: ${error.message || error}`);
  }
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

    // Send to iOS devices via APNs
    if (iosTokens.length > 0) {
      const apnsKeyId = Deno.env.get("APNS_KEY_ID");
      const apnsTeamId = Deno.env.get("APNS_TEAM_ID");
      const apnsBundleId = Deno.env.get("APNS_BUNDLE_ID") || "com.gs.workouttracker";
      const apnsKey = Deno.env.get("APNS_KEY");

      if (!apnsKeyId || !apnsTeamId || !apnsKey) {
        console.error("[send-push-notification] Missing APNs credentials");
        errors.push("APNs credentials not configured");
      } else {
        try {
          // Generate JWT token for APNs authentication
          const jwt = await generateAPNsJWT(apnsKeyId, apnsTeamId, apnsKey);
          
          // Determine APNs endpoint (development or production)
          // Check if bundle ID or environment indicates development
          const isDevelopment = apnsBundleId.includes("development") || 
                               Deno.env.get("APNS_ENVIRONMENT") === "development" ||
                               apnsBundleId.includes("debug");
          const apnsBaseUrl = isDevelopment 
            ? "https://api.sandbox.push.apple.com"
            : "https://api.push.apple.com";

          for (const deviceToken of iosTokens) {
            try {
              const apnsUrl = `${apnsBaseUrl}/3/device/${deviceToken.token}`;

              const response = await fetch(apnsUrl, {
                method: "POST",
                headers: {
                  "Authorization": `Bearer ${jwt}`,
                  "apns-topic": apnsBundleId,
                  "apns-priority": "10",
                  "apns-push-type": "alert",
                  "Content-Type": "application/json",
                },
                body: JSON.stringify({
                  aps: {
                    alert: {
                      title,
                      body,
                    },
                    sound: "default",
                    badge: 1,
                    category: category,
                  },
                  ...data,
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
                const status = response.status;
                errors.push(`APNs error for ${deviceToken.token.substring(0, 20)}...: ${status} - ${errorText}`);
                
                // Check if token is invalid and mark as expired
                // Status 410 = Unregistered, 400 = BadDeviceToken
                if (status === 410 || status === 400 || errorText.includes("BadDeviceToken")) {
                  await supabase
                    .from("device_tokens")
                    .update({ status: "expired" })
                    .eq("token", deviceToken.token);
                }
              }
            } catch (error) {
              errors.push(`APNs send error for ${deviceToken.token.substring(0, 20)}...: ${error}`);
            }
          }
        } catch (error) {
          console.error("[send-push-notification] Error generating APNs JWT:", error);
          errors.push(`APNs JWT generation failed: ${error}`);
        }
      }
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

