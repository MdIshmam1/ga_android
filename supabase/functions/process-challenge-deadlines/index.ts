// Supabase Edge Function: process-challenge-deadlines
// Called by cron-job.org every 15 minutes to process expired challenges
// and send notifications to participants

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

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
                await supabase.from("notifications").insert({
                  user_id: userId,
                  type: "social_challenge_win",
                  title: "Challenge Ended - Draw!",
                  message: `The VS challenge ended in a tie! Multiple participants finished with ${challengeResult.top_reps || 0} reps.`,
                  data: {
                    challenge_id: challengeId,
                    group_id: challenge.group_id,
                    mode: "vs",
                    is_tie: true,
                  },
                  read: false,
                  dismissed: false,
                });
              } else if (finalResult === "win") {
                // Win notification
                await supabase.from("notifications").insert({
                  user_id: userId,
                  type: "social_challenge_win",
                  title: "🏅 You Won!",
                  message: `You won the VS challenge with ${challengeResult.top_reps || 0} reps!`,
                  data: {
                    challenge_id: challengeId,
                    group_id: challenge.group_id,
                    mode: "vs",
                    exercise_name: challenge.exercises?.name,
                  },
                  read: false,
                  dismissed: false,
                });
              } else if (finalResult === "loss") {
                // Loss notification
                await supabase.from("notifications").insert({
                  user_id: userId,
                  type: "social_challenge_win",
                  title: "Challenge Complete",
                  message: `${winnerName} won the VS challenge with ${challengeResult.top_reps || 0} reps.`,
                  data: {
                    challenge_id: challengeId,
                    group_id: challenge.group_id,
                    mode: "vs",
                    winner_id: challengeResult.winner_id,
                  },
                  read: false,
                  dismissed: false,
                });
              }
            } else if (mode === "coop") {
              // CO-OP MODE notifications
              if (status === "completed" && finalResult === "win") {
                // Win notification (all completed)
                const otherParticipants = participants
                  .filter((p: any) => p.user_id !== userId)
                  .map((p: any) => p.users?.username || p.users?.email?.split("@")[0] || "Participant")
                  .join(", ");

                await supabase.from("notifications").insert({
                  user_id: userId,
                  type: "social_challenge_win",
                  title: "🤝 Co-op Challenge Complete!",
                  message: otherParticipants
                    ? `You and ${otherParticipants} completed the challenge together!`
                    : "You completed the co-op challenge!",
                  data: {
                    challenge_id: challengeId,
                    group_id: challenge.group_id,
                    mode: "coop",
                    exercise_name: challenge.exercises?.name,
                  },
                  read: false,
                  dismissed: false,
                });
              } else if (status === "expired" && finalResult === "loss") {
                // Loss notification (deadline passed, not all completed)
                await supabase.from("notifications").insert({
                  user_id: userId,
                  type: "challenge_deadline",
                  title: "Challenge Expired",
                  message: "The co-op challenge expired. Not all participants completed their target reps.",
                  data: {
                    challenge_id: challengeId,
                    group_id: challenge.group_id,
                    mode: "coop",
                  },
                  read: false,
                  dismissed: false,
                });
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

