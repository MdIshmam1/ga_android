// Supabase Edge Function: process-challenge-deadlines
// Called by cron-job.org every 15 minutes to process expired challenges
// and send notifications to participants

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

/**
 * Check for duplicate notification before inserting
 * Matches the logic in NotificationService.createNotification()
 */
async function checkDuplicateNotification(
  supabase: any,
  userId: string,
  type: string,
  challengeId?: string
): Promise<boolean> {
  try {
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    let query = supabase
      .from("notifications")
      .select("id")
      .eq("user_id", userId)
      .eq("type", type)
      .eq("dismissed", false)
      .gte("created_at", oneHourAgo)
      .limit(1);

    // If challenge_id is provided, also check for same challenge_id to prevent duplicates
    if (challengeId) {
      query = query.eq("data->>challenge_id", challengeId);
    }

    const { data: existing } = await query.maybeSingle();
    return !!existing; // Return true if duplicate exists
  } catch (error) {
    console.error("[process-challenge-deadlines] Error checking duplicate:", error);
    return false; // On error, allow insert (better to have duplicate than miss notification)
  }
}

/**
 * Create notification with duplicate checking
 */
async function createNotificationSafely(
  supabase: any,
  userId: string,
  type: string,
  title: string,
  message: string,
  data: any,
  challengeId?: string
): Promise<{ success: boolean; error?: string }> {
  try {
    // Check for duplicates
    const isDuplicate = await checkDuplicateNotification(supabase, userId, type, challengeId);
    if (isDuplicate) {
      console.log(`[process-challenge-deadlines] Skipping duplicate notification: ${type} for user ${userId}`);
      return { success: true }; // Skip duplicate
    }

    // Insert notification
    const { error } = await supabase.from("notifications").insert({
      user_id: userId,
      type,
      title,
      message,
      data: data || null,
      read: false,
      dismissed: false,
    });

    if (error) {
      console.error(`[process-challenge-deadlines] Error inserting notification:`, error);
      return { success: false, error: error.message };
    }

    return { success: true };
  } catch (error: any) {
    console.error(`[process-challenge-deadlines] Error creating notification:`, error);
    return { success: false, error: error.message || "Unknown error" };
  }
}

serve(async (req) => {
  // Handle CORS preflight
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // Get Supabase credentials from environment
    const supabaseUrl = Deno.env.get("SUPABASE_URL") || Deno.env.get("PROJECT_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || Deno.env.get("SERVICE_ROLE_KEY");

    if (!supabaseUrl || !serviceRoleKey) {
      throw new Error("Missing required environment variables: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY");
    }

    // Create Supabase client with service role (bypasses RLS)
    const supabase = createClient(supabaseUrl, serviceRoleKey);

    console.log("[process-challenge-deadlines] Starting to process expired challenges...");

    // Step 1: Call SQL function to process all expired challenges
    const { data: processResult, error: processError } = await supabase.rpc(
      "process_expired_challenges",
      { p_user_id: null } // null = process all expired challenges
    );

    if (processError) {
      console.error("[process-challenge-deadlines] Error calling SQL function:", processError);
      throw processError;
    }

    const processedCount = processResult?.processed_count || 0;
    const results = processResult?.results || [];

    console.log(`[process-challenge-deadlines] Processed ${processedCount} expired challenges`);

    if (processedCount === 0) {
      return new Response(
        JSON.stringify({
          success: true,
          message: "No expired challenges to process",
          processed_count: 0,
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Step 2: Send notifications for each completed challenge
    const notificationResults = [];
    
    for (const challengeResult of results) {
      const challengeId = challengeResult.challenge_id;
      const status = challengeResult.status;
      const mode = challengeResult.mode;

      try {
        // Get challenge details
        const { data: challenge, error: challengeError } = await supabase
          .from("challenges")
          .select(`
            *,
            exercises (name, slug)
          `)
          .eq("id", challengeId)
          .single();

        if (challengeError || !challenge) {
          console.error(`[process-challenge-deadlines] Error fetching challenge ${challengeId}:`, challengeError);
          continue;
        }

        // Get all participants
        const { data: participants, error: participantsError } = await supabase
          .from("challenge_participants")
          .select(`
            user_id,
            final_result,
            users (username, email)
          `)
          .eq("challenge_id", challengeId)
          .eq("status", "accepted");

        if (participantsError || !participants || participants.length === 0) {
          console.error(`[process-challenge-deadlines] Error fetching participants for ${challengeId}:`, participantsError);
          continue;
        }

        // Get user details for winner (if VS mode)
        let winnerData: any = null;
        if (mode === "vs" && challengeResult.winner_id) {
          const { data: winner } = await supabase
            .from("users")
            .select("username, email")
            .eq("id", challengeResult.winner_id)
            .single();
          winnerData = winner;
        }

        const winnerName = winnerData?.username || winnerData?.email?.split("@")[0] || "Unknown";

        // Send notifications to each participant
        for (const participant of participants) {
          const userId = participant.user_id;
          const finalResult = participant.final_result;
          const participantName = (participant.users as any)?.username || 
                                  (participant.users as any)?.email?.split("@")[0] || 
                                  "Participant";

          try {
            if (mode === "vs") {
              // VS MODE notifications
              if (challengeResult.is_tie && finalResult === "draw") {
                // Tie notification
                await createNotificationSafely(
                  supabase,
                  userId,
                  "social_challenge_win",
                  "Challenge Ended - Draw!",
                  `The VS challenge ended in a tie! Multiple participants finished with ${challengeResult.top_reps || 0} reps.`,
                  {
                    challenge_id: challengeId,
                    group_id: challenge.group_id,
                    mode: "vs",
                    is_tie: true,
                  },
                  challengeId
                );
              } else if (finalResult === "win") {
                // Win notification
                await createNotificationSafely(
                  supabase,
                  userId,
                  "social_challenge_win",
                  "🏅 You Won!",
                  `You won the VS challenge with ${challengeResult.top_reps || 0} reps!`,
                  {
                    challenge_id: challengeId,
                    group_id: challenge.group_id,
                    mode: "vs",
                    exercise_name: challenge.exercises?.name,
                  },
                  challengeId
                );
              } else if (finalResult === "loss") {
                // Loss notification
                await createNotificationSafely(
                  supabase,
                  userId,
                  "social_challenge_win",
                  "Challenge Complete",
                  `${winnerName} won the VS challenge with ${challengeResult.top_reps || 0} reps.`,
                  {
                    challenge_id: challengeId,
                    group_id: challenge.group_id,
                    mode: "vs",
                    winner_id: challengeResult.winner_id,
                  },
                  challengeId
                );
              }
            } else if (mode === "coop") {
              // CO-OP MODE notifications
              if (status === "completed" && finalResult === "win") {
                // Win notification (all completed)
                const otherParticipants = participants
                  .filter((p: any) => p.user_id !== userId)
                  .map((p: any) => p.users?.username || p.users?.email?.split("@")[0] || "Participant")
                  .join(", ");

                await createNotificationSafely(
                  supabase,
                  userId,
                  "social_challenge_win",
                  "🤝 Co-op Challenge Complete!",
                  otherParticipants
                    ? `You and ${otherParticipants} completed the challenge together!`
                    : "You completed the co-op challenge!",
                  {
                    challenge_id: challengeId,
                    group_id: challenge.group_id,
                    mode: "coop",
                    exercise_name: challenge.exercises?.name,
                  },
                  challengeId
                );
              } else if (status === "expired" && finalResult === "loss") {
                // Loss notification (deadline passed, not all completed)
                await createNotificationSafely(
                  supabase,
                  userId,
                  "challenge_deadline",
                  "Challenge Expired",
                  "The co-op challenge expired. Not all participants completed their target reps.",
                  {
                    challenge_id: challengeId,
                    group_id: challenge.group_id,
                    mode: "coop",
                  },
                  challengeId
                );
              }
            }

            notificationResults.push({
              challenge_id: challengeId,
              user_id: userId,
              status: "sent",
            });
          } catch (notifError) {
            console.error(
              `[process-challenge-deadlines] Error sending notification to user ${userId} for challenge ${challengeId}:`,
              notifError
            );
            notificationResults.push({
              challenge_id: challengeId,
              user_id: userId,
              status: "error",
              error: (notifError as Error).message,
            });
          }
        }
      } catch (challengeError) {
        console.error(
          `[process-challenge-deadlines] Error processing challenge ${challengeId}:`,
          challengeError
        );
        notificationResults.push({
          challenge_id: challengeId,
          status: "error",
          error: (challengeError as Error).message,
        });
      }
    }

    console.log(`[process-challenge-deadlines] Sent ${notificationResults.filter(r => r.status === "sent").length} notifications`);

    return new Response(
      JSON.stringify({
        success: true,
        processed_count: processedCount,
        challenges_processed: results.length,
        notifications_sent: notificationResults.filter(r => r.status === "sent").length,
        notification_results: notificationResults,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error("[process-challenge-deadlines] Error:", error);
    return new Response(
      JSON.stringify({
        success: false,
        error: (error as Error).message || "Unknown error",
      }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
});

