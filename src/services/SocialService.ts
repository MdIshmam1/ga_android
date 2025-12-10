import { supabase, supabaseUrl } from './supabase';
import {
  Friendship,
  Challenge,
  ChallengeParticipant,
  User,
  Group,
  GroupMember
} from '../types/supabase';
import { notificationService } from './NotificationService';
import { achievementService } from './AchievementService';

export interface FriendWithProfile extends Friendship {
  requester?: User;
  addressee?: User;
}

export interface ChallengeWithDetails extends Challenge {
  exercise?: { name: string; slug: string };
  creator?: User;
  participants?: Array<ChallengeParticipant & { user?: User }>;
}

class SocialService {
  private currentUserId: string | null = null;

  // Check if user is authenticated (has a session)
  private isAuthenticated(): boolean {
    return this.currentUserId !== null;
  }

  async initialize(userId?: string) {
    try {
      // If already initialized with the same user, return immediately
      if (this.currentUserId) {
        if (userId && this.currentUserId === userId) {
          return; // Already initialized with this user
        }
        // If userId is undefined and we already have a currentUserId, don't re-initialize
        if (!userId) {
          return; // Already initialized, no need to re-check session
        }
        // If different user, re-initialize
        if (__DEV__) {
        console.log('[SocialService] Re-initializing with new userId:', userId);
        }
      }

      if (userId) {
        this.currentUserId = userId;
        return;
      }

      // Auto-initialize from current session (use getSession instead of getUser - faster!)
      try {
        // Use getSession() instead of getUser() - it's faster and reads from local storage
        const { data: { session }, error } = await supabase.auth.getSession();
        
        if (error) {
          console.error('[SocialService] Error getting session:', error);
          return;
        }
        
        if (session?.user) {
          this.currentUserId = session.user.id;
        } else {
          // No session - this is expected during logout or before login
          this.currentUserId = null;
        }
      } catch (sessionError) {
        console.error('[SocialService] ❌ Failed to get session:', sessionError);
      }
    } catch (error) {
      console.error('[SocialService] ❌ Error initializing:', error);
    }
  }

  // ============ FRIENDS MANAGEMENT ============

  async sendFriendRequest(addresseeId: string): Promise<{ success: boolean; error?: string }> {
    if (!this.currentUserId) {
      await this.initialize();
    }
    if (!this.currentUserId) {
      return { success: false, error: 'No user logged in' };
    }

    // Check if user is authenticated
    if (!this.isAuthenticated()) {
      return { success: false, error: 'Please sign up to access social features' };
    }

    if (addresseeId === this.currentUserId) {
      return { success: false, error: 'Cannot send friend request to yourself' };
    }

    try {
      // Check if friendship already exists (in any status)
      // Check both directions: current user as requester or addressee
      const { data: existing1 } = await supabase
        .from('friendships')
        .select('*')
        .eq('requester_id', this.currentUserId)
        .eq('addressee_id', addresseeId)
        .maybeSingle();

      const { data: existing2 } = await supabase
        .from('friendships')
        .select('*')
        .eq('requester_id', addresseeId)
        .eq('addressee_id', this.currentUserId)
        .maybeSingle();

      const existing = existing1 || existing2;

      if (existing) {
        if (existing.status === 'accepted') {
          return { success: false, error: 'You are already friends with this user' };
        } else if (existing.status === 'pending') {
          if (existing.requester_id === this.currentUserId) {
            return { success: false, error: 'Friend request already sent' };
          } else {
            return { success: false, error: 'This user has already sent you a friend request' };
          }
        }
      }

      const { error } = await supabase
        .from('friendships')
        .insert({
          requester_id: this.currentUserId,
          addressee_id: addresseeId,
          status: 'pending',
        });

      if (error) throw error;
      return { success: true };
    } catch (error: any) {
      console.error('[SocialService] Error sending friend request:', error);
      if (error.code === '23505') {
        return { success: false, error: 'Friend request already exists' };
      }
      return { success: false, error: error.message || 'Failed to send request' };
    }
  }

  async acceptFriendRequest(friendshipId: string): Promise<{ success: boolean; error?: string }> {
    try {
      const { error } = await supabase
        .from('friendships')
        .update({ status: 'accepted' })
        .eq('id', friendshipId)
        .eq('addressee_id', this.currentUserId); // Ensure user is the addressee

      if (error) throw error;
      return { success: true };
    } catch (error: any) {
      console.error('[SocialService] Error accepting friend request:', error);
      return { success: false, error: error.message || 'Failed to accept request' };
    }
  }

  async declineFriendRequest(friendshipId: string): Promise<{ success: boolean; error?: string }> {
    try {
      const { error } = await supabase
        .from('friendships')
        .update({ status: 'declined' })
        .eq('id', friendshipId)
        .eq('addressee_id', this.currentUserId);

      if (error) throw error;
      return { success: true };
    } catch (error: any) {
      console.error('[SocialService] Error declining friend request:', error);
      return { success: false, error: error.message || 'Failed to decline request' };
    }
  }

  async getFriends(): Promise<Array<{
    id: string;
    name: string;
    isOnline: boolean;
    streak: number;
    userId: string;
  }>> {
    if (!this.currentUserId) {
      await this.initialize();
    }
    if (!this.currentUserId) return [];

    try {
      console.log('[SocialService] Getting friends for user:', this.currentUserId);
      
      // Skip session manipulation - setSession() also hangs
      // Our custom fetch will inject the Authorization header automatically
      // The session token is pre-loaded in supabase.ts on module initialization
      console.log('[SocialService] Skipping session manipulation (setSession hangs) - relying on custom fetch token injection');
      
      // Step 1: Get friendships - run both queries in parallel for better performance
      console.log('[SocialService] Querying friendships with userId:', this.currentUserId);
      
      // Run both queries in parallel
      const [result1, result2] = await Promise.all([
        supabase
          .from('friendships')
          .select('*')
          .eq('status', 'accepted')
          .eq('requester_id', this.currentUserId),
        supabase
          .from('friendships')
          .select('*')
          .eq('status', 'accepted')
          .eq('addressee_id', this.currentUserId)
      ]);
        
      const friendships1 = result1.data || [];
      const friendships2 = result2.data || [];
      const friendshipsError = result1.error || result2.error;
      
      if (friendshipsError) {
        console.error('[SocialService] Error getting friendships:', friendshipsError);
      }
      
      const friendships = [...friendships1, ...friendships2];
      console.log('[SocialService] Total friendships found:', friendships.length);

      if (friendshipsError) {
        console.error('[SocialService] Error getting friendships:', friendshipsError);
        throw friendshipsError;
      }

      console.log('[SocialService] Found friendships:', friendships?.length || 0);

      if (!friendships || friendships.length === 0) return [];

      // Step 2: Get friend user IDs
      const friendUserIds = friendships.map(f => 
        f.requester_id === this.currentUserId ? f.addressee_id : f.requester_id
      );

      // Step 3: Get user details and streaks in parallel
      const [usersResult, streaksResult] = await Promise.allSettled([
        supabase
        .from('users')
        .select('id, username, email')
          .in('id', friendUserIds),
        supabase
          .from('user_streaks')
          .select('user_id, current_streak')
          .in('user_id', friendUserIds)
      ]);

      // Handle users result
      if (usersResult.status === 'rejected' || usersResult.value.error) {
        const error = usersResult.status === 'rejected' ? usersResult.reason : usersResult.value.error;
        console.error('[SocialService] Error getting users:', error);
        throw error;
      }

      const users = usersResult.value.data || [];
      const userMap = new Map(users.map(u => [u.id, u]));

      // Handle streaks result (don't fail if this errors)
      let streakMap = new Map();
      if (streaksResult.status === 'fulfilled' && streaksResult.value.data) {
        streakMap = new Map(streaksResult.value.data.map((s: any) => [s.user_id, s.current_streak || 0]));
      } else if (streaksResult.status === 'rejected') {
        console.warn('[SocialService] Error getting streaks:', streaksResult.reason);
      }

      // Step 5: Combine the data
      return friendships.map(friendship => {
        const friendId = friendship.requester_id === this.currentUserId 
          ? friendship.addressee_id 
          : friendship.requester_id;
        const friend = userMap.get(friendId);
        
        return {
          id: friendship.id,
          userId: friendId,
          name: friend?.username || friend?.email?.split('@')[0] || 'Unknown',
          isOnline: false,
          streak: streakMap.get(friendId) || 0,
        };
      });
    } catch (error) {
      console.error('[SocialService] Error in getFriends:', error);
      return [];
    }
  }

  async getPendingFriendRequests(): Promise<FriendWithProfile[]> {
    if (!this.currentUserId) return [];

    try {
      console.log('[SocialService] Getting pending requests for:', this.currentUserId);
      
      // Step 1: Get pending friendships
      const { data: friendships, error: friendshipsError } = await supabase
        .from('friendships')
        .select('*')
        .eq('addressee_id', this.currentUserId)
        .eq('status', 'pending');

      if (friendshipsError) {
        console.error('[SocialService] Error getting pending requests:', friendshipsError);
        throw friendshipsError;
      }

      if (!friendships || friendships.length === 0) return [];

      // Step 2: Get requester details
      const requesterIds = friendships.map(f => f.requester_id);
      const { data: users, error: usersError } = await supabase
        .from('users')
        .select('id, username, email, avatar_url')
        .in('id', requesterIds);

      if (usersError) {
        console.error('[SocialService] Error getting requesters:', usersError);
        throw usersError;
      }

      const userMap = new Map((users || []).map(u => [u.id, u]));

      // Step 3: Combine data
      return friendships.map(friendship => ({
        ...friendship,
        requester: userMap.get(friendship.requester_id)
      }));
    } catch (error) {
      console.error('[SocialService] Error in getPendingFriendRequests:', error);
      return [];
    }
  }

  async searchUsers(query: string): Promise<User[]> {
    if (!this.currentUserId) {
      await this.initialize();
    }
    if (!this.currentUserId) return [];

    try {
      console.log('[SocialService] Searching users with query:', query);
      
      // Search by username first (exact or partial match)
      const { data: usernameResults, error: usernameError } = await supabase
        .from('users')
        .select('id, username, email, avatar_url')
        .ilike('username', `%${query}%`)
        .neq('id', this.currentUserId)
        .limit(10);

      if (usernameError) {
        console.error('[SocialService] Error searching by username:', usernameError);
      }

      // Search by email if username search didn't return enough results
      let emailResults: any[] = [];
      if (!usernameResults || usernameResults.length < 10) {
        const { data: emailData, error: emailError } = await supabase
          .from('users')
          .select('id, username, email, avatar_url')
          .ilike('email', `%${query}%`)
          .neq('id', this.currentUserId)
          .limit(10 - (usernameResults?.length || 0));

        if (emailError) {
          console.error('[SocialService] Error searching by email:', emailError);
        } else {
          emailResults = emailData || [];
        }
      }

      // Combine and deduplicate results
      const allResults = [...(usernameResults || []), ...emailResults];
      const uniqueResults = allResults.filter((user, index, self) =>
        index === self.findIndex((u) => u.id === user.id)
      );

      console.log('[SocialService] Found users:', uniqueResults.length);
      return uniqueResults.slice(0, 10);
    } catch (error) {
      console.error('[SocialService] Error searching users:', error);
      return [];
    }
  }

  // ============ CHALLENGES MANAGEMENT ============

  async createChallenge(
    exerciseId: string,
    mode: 'coop' | 'vs',
    targetReps?: number,
    deadline?: Date,
    participantIds?: string[],
    startDate?: Date,
    isRecurring?: boolean
  ): Promise<{ success: boolean; challengeId?: string; error?: string }> {
    if (!this.currentUserId) {
      return { success: false, error: 'No user logged in' };
    }

    try {
      // Check for duplicate active challenge of same type with same participants
      if (participantIds && participantIds.length > 0) {
        // Get all active/pending challenges where user is creator or participant
        const { data: existingChallenges, error: checkError } = await supabase
          .from('challenges')
          .select(`
            id,
            mode,
            status,
            challenge_participants!inner (
              user_id,
              status
            )
          `)
          .eq('mode', mode)
          .in('status', ['pending', 'active'])
          .or(`created_by.eq.${this.currentUserId},challenge_participants.user_id.eq.${this.currentUserId}`);

        if (!checkError && existingChallenges) {
          // Check each existing challenge to see if it has the same participants
          for (const existingChallenge of existingChallenges) {
            const existingParticipants = (existingChallenge.challenge_participants as any[]) || [];
            const existingParticipantIds = existingParticipants
              .filter(p => p.status === 'accepted' || p.status === 'pending')
              .map(p => p.user_id);
            
            // Include creator in participant list
            const allExistingParticipants = [
              ...new Set([...existingParticipantIds, existingChallenge.created_by].filter(Boolean))
            ];
            
            // Create set of all participants for new challenge (including creator)
            const allNewParticipants = [
              ...new Set([...participantIds, this.currentUserId])
            ];

            // Check if participants match (same users)
            if (
              allExistingParticipants.length === allNewParticipants.length &&
              allExistingParticipants.every(id => allNewParticipants.includes(id)) &&
              allNewParticipants.every(id => allExistingParticipants.includes(id))
            ) {
              return {
                success: false,
                error: `You already have an active ${mode === 'vs' ? 'VS' : 'CO-OP'} challenge with this user. Please complete or resign from the existing challenge first.`,
              };
            }
          }
        }
      }

      console.log('[SocialService] Creating challenge:', {
        exerciseId,
        mode,
        targetReps,
        deadline: deadline?.toISOString(),
        startDate: startDate?.toISOString(),
        isRecurring,
        participantIds,
        currentUserId: this.currentUserId,
      });

      // Create the challenge
      const { data: challenge, error: challengeError } = await supabase
        .from('challenges')
        .insert({
          created_by: this.currentUserId,
          exercise_id: exerciseId,
          mode,
          target_reps: targetReps || null,
          deadline: deadline?.toISOString() || null,
          start_date: startDate?.toISOString() || null,
          is_recurring: isRecurring || false,
          status: 'pending',
        })
        .select()
        .single();

      console.log('[SocialService] Challenge creation result:', {
        hasError: !!challengeError,
        error: challengeError?.message,
        challengeId: challenge?.id,
        challenge: challenge,
      });

      if (challengeError) throw challengeError;
      if (!challenge) throw new Error('Challenge creation returned no data');

      // Add creator as participant
      const { error: creatorParticipantError } = await supabase
        .from('challenge_participants')
        .insert({
          challenge_id: challenge.id,
          user_id: this.currentUserId,
          status: 'accepted',
        });

      console.log('[SocialService] Creator participant insert result:', {
        hasError: !!creatorParticipantError,
        error: creatorParticipantError?.message,
      });

      if (creatorParticipantError) {
        console.error('[SocialService] Error adding creator as participant:', creatorParticipantError);
        // Don't throw - continue anyway
      }

      // Add other participants
      if (participantIds && participantIds.length > 0) {
        const participantRecords = participantIds.map(userId => ({
          challenge_id: challenge.id,
          user_id: userId,
          status: 'pending' as const,
        }));

        console.log('[SocialService] Adding participants:', participantRecords);

        const { error: participantsError } = await supabase
          .from('challenge_participants')
          .insert(participantRecords);

        console.log('[SocialService] Participants insert result:', {
          hasError: !!participantsError,
          error: participantsError?.message,
        });

        if (participantsError) {
          console.error('[SocialService] Error adding participants:', participantsError);
          // Don't throw - challenge was created, participants can be added later
        } else {
          // Create notifications for participants
          try {
            const { data: exerciseData } = await supabase
              .from('exercises')
              .select('name')
              .eq('id', exerciseId)
              .single();
            
            const exerciseName = exerciseData?.name || 'Unknown';
            const challengeType = mode === 'vs' ? 'VS' : 'CO-OP';
            
            // Get creator's username for the notification
            const { data: creatorData } = await supabase
              .from('users')
              .select('username, email')
              .eq('id', this.currentUserId)
              .single();
            
            const creatorName = creatorData?.username || creatorData?.email?.split('@')[0] || 'Someone';
            
            // Notify each participant
            for (const userId of participantIds) {
              await notificationService.createNotification(
                userId,
                'friend_challenge',
                'New Challenge!',
                `${creatorName} challenged you to a ${challengeType} challenge: ${exerciseName}`,
                {
                  challenge_id: challenge.id,
                  friend_id: this.currentUserId,
                }
              );
            }
          } catch (notifError) {
            console.error('[SocialService] Error creating challenge notifications:', notifError);
            // Don't fail challenge creation if notifications fail
          }
        }
      }

      console.log('[SocialService] ✅ Challenge created successfully:', challenge.id);
      return { success: true, challengeId: challenge.id };
    } catch (error: any) {
      console.error('[SocialService] Error creating challenge:', error);
      return { success: false, error: error.message || 'Failed to create challenge' };
    }
  }

  async acceptChallenge(challengeId: string): Promise<{ success: boolean; error?: string }> {
    if (!this.currentUserId) {
      return { success: false, error: 'No user logged in' };
    }

    try {
      console.log('[SocialService] Accepting challenge:', challengeId);
      
      // Update participant status
      const { error: participantError } = await supabase
        .from('challenge_participants')
        .update({ status: 'accepted' })
        .eq('challenge_id', challengeId)
        .eq('user_id', this.currentUserId);

      if (participantError) {
        console.error('[SocialService] Error updating participant status:', participantError);
        throw participantError;
      }

      console.log('[SocialService] Participant status updated to accepted');

      // Notify challenge creator that challenge was accepted
      try {
        const { data: challenge } = await supabase
          .from('challenges')
          .select('created_by')
          .eq('id', challengeId)
          .single();
        
        if (challenge && challenge.created_by !== this.currentUserId) {
          const { data: accepterData } = await supabase
            .from('users')
            .select('username, email')
            .eq('id', this.currentUserId)
            .single();
          
          const accepterName = accepterData?.username || accepterData?.email?.split('@')[0] || 'Someone';
          
          await notificationService.createNotification(
            challenge.created_by,
            'friend_challenge',
            'Challenge Accepted!',
            `${accepterName} accepted your challenge`,
            {
              challenge_id: challengeId,
              friend_id: this.currentUserId,
            }
          );
        }
      } catch (notifError) {
        console.error('[SocialService] Error creating acceptance notification:', notifError);
      }

      // Check if all participants accepted and activate challenge
      const { data: participants, error: participantsError } = await supabase
        .from('challenge_participants')
        .select('status')
        .eq('challenge_id', challengeId);

      if (participantsError) {
        console.error('[SocialService] Error getting participants:', participantsError);
        throw participantsError;
      }

      console.log('[SocialService] Participants:', participants);

      const allAccepted = participants?.every(p => p.status === 'accepted');
      console.log('[SocialService] All accepted?', allAccepted, 'Total participants:', participants?.length);

      if (allAccepted && participants && participants.length > 0) {
        const { error: updateError } = await supabase
          .from('challenges')
          .update({ status: 'active' })
          .eq('id', challengeId);

        if (updateError) {
          console.error('[SocialService] Error activating challenge:', updateError);
          throw updateError;
        }

        console.log('[SocialService] Challenge activated successfully');
      } else {
        console.log('[SocialService] Challenge not yet activated - waiting for all participants');
      }

      return { success: true };
    } catch (error: any) {
      console.error('[SocialService] Error accepting challenge:', error);
      return { success: false, error: error.message || 'Failed to accept challenge' };
    }
  }

  async declineChallenge(challengeId: string): Promise<{ success: boolean; error?: string }> {
    if (!this.currentUserId) {
      return { success: false, error: 'No user logged in' };
    }

    try {
      const { error } = await supabase
        .from('challenge_participants')
        .update({ status: 'declined' })
        .eq('challenge_id', challengeId)
        .eq('user_id', this.currentUserId);

      if (error) throw error;
      return { success: true };
    } catch (error: any) {
      console.error('[SocialService] Error declining challenge:', error);
      return { success: false, error: error.message || 'Failed to decline challenge' };
    }
  }

  /**
   * Resign from a challenge
   * VS Mode: Opponent automatically wins
   * CO-OP Mode: Both participants lose
   */
  async resignChallenge(challengeId: string): Promise<{ success: boolean; error?: string }> {
    if (!this.currentUserId) {
      return { success: false, error: 'No user logged in' };
    }

    try {
      // Get challenge details
      const { data: challenge, error: challengeError } = await supabase
        .from('challenges')
        .select('*, exercises:exercise_id (*)')
        .eq('id', challengeId)
        .single();

      if (challengeError) throw challengeError;
      if (!challenge) {
        return { success: false, error: 'Challenge not found' };
      }

      // Only allow resignation if challenge is pending or active
      if (challenge.status !== 'pending' && challenge.status !== 'active') {
        return { success: false, error: 'Can only resign from pending or active challenges' };
      }

      // Check if user is a participant
      const { data: userParticipant, error: participantError } = await supabase
        .from('challenge_participants')
        .select('*')
        .eq('challenge_id', challengeId)
        .eq('user_id', this.currentUserId)
        .single();

      if (participantError || !userParticipant) {
        return { success: false, error: 'You are not a participant in this challenge' };
      }

      // Check if user already resigned
      if (userParticipant.resigned) {
        return { success: false, error: 'You have already resigned from this challenge' };
      }

      // Get all participants
      const { data: allParticipants, error: allParticipantsError } = await supabase
        .from('challenge_participants')
        .select('*, users:user_id (id, username, email)')
        .eq('challenge_id', challengeId)
        .in('status', ['accepted', 'pending']);

      if (allParticipantsError) throw allParticipantsError;

      // Get current progress for all participants
      const { data: allProgress, error: progressError } = await supabase
        .from('challenge_progress')
        .select('*')
        .eq('challenge_id', challengeId);

      if (progressError) throw progressError;

      const now = new Date().toISOString();
      const challengeMode = challenge.mode;

      // Start transaction-like operations
      // Update the resigning user's participant record
      const { error: updateResigningUserError } = await supabase
        .from('challenge_participants')
        .update({
          resigned: true,
          resigned_at: now,
          final_result: 'resigned',
        })
        .eq('challenge_id', challengeId)
        .eq('user_id', this.currentUserId);

      if (updateResigningUserError) throw updateResigningUserError;

      // Handle VS Mode: Opponent wins
      if (challengeMode === 'vs') {
        // Find the opponent (other participant)
        const opponent = allParticipants?.find(p => p.user_id !== this.currentUserId);
        
        if (opponent) {
          // Update opponent's participant record to win
          const { error: updateOpponentError } = await supabase
            .from('challenge_participants')
            .update({
              final_result: 'win',
            })
            .eq('challenge_id', challengeId)
            .eq('user_id', opponent.user_id);

          if (updateOpponentError) throw updateOpponentError;

          // Update challenge: set winner and status
          const { error: updateChallengeError } = await supabase
            .from('challenges')
            .update({
              status: 'resigned',
              resigned_by: this.currentUserId,
              resigned_at: now,
              end_reason: 'resigned',
              winner_id: opponent.user_id,
            })
            .eq('id', challengeId);

          if (updateChallengeError) throw updateChallengeError;

          // Create history records
          const resigningUserProgress = allProgress?.find(p => p.user_id === this.currentUserId);
          const opponentProgress = allProgress?.find(p => p.user_id === opponent.user_id);

          // History for resigning user (loss)
          const { error: historyResigningError } = await supabase
            .from('challenge_history')
            .insert({
              challenge_id: challengeId,
              user_id: this.currentUserId,
              exercise_id: challenge.exercise_id,
              challenge_mode: 'vs',
              target_reps: challenge.target_reps,
              final_reps_completed: resigningUserProgress?.reps_completed || 0,
              result: 'resigned',
              opponent_user_id: opponent.user_id,
              opponent_final_reps: opponentProgress?.reps_completed || 0,
              challenge_start_date: challenge.start_date,
              challenge_end_date: now,
              end_reason: 'resigned',
            });

          if (historyResigningError) throw historyResigningError;

          // History for opponent (win)
          const { error: historyOpponentError } = await supabase
            .from('challenge_history')
            .insert({
              challenge_id: challengeId,
              user_id: opponent.user_id,
              exercise_id: challenge.exercise_id,
              challenge_mode: 'vs',
              target_reps: challenge.target_reps,
              final_reps_completed: opponentProgress?.reps_completed || 0,
              result: 'win',
              opponent_user_id: this.currentUserId,
              opponent_final_reps: resigningUserProgress?.reps_completed || 0,
              challenge_start_date: challenge.start_date,
              challenge_end_date: now,
              end_reason: 'resigned',
            });

          if (historyOpponentError) throw historyOpponentError;
        }
      } else {
        // CO-OP Mode: Both participants lose
        // Update challenge status
        const { error: updateChallengeError } = await supabase
          .from('challenges')
          .update({
            status: 'resigned',
            resigned_by: this.currentUserId,
            resigned_at: now,
            end_reason: 'resigned',
          })
          .eq('id', challengeId);

        if (updateChallengeError) throw updateChallengeError;

        // Update all other participants to loss
        const otherParticipants = allParticipants?.filter(p => p.user_id !== this.currentUserId) || [];
        for (const participant of otherParticipants) {
          const { error: updateParticipantError } = await supabase
            .from('challenge_participants')
            .update({
              final_result: 'loss',
            })
            .eq('challenge_id', challengeId)
            .eq('user_id', participant.user_id);

          if (updateParticipantError) throw updateParticipantError;
        }

        // Create history records for all participants
        for (const participant of allParticipants || []) {
          const participantProgress = allProgress?.find(p => p.user_id === participant.user_id);
          const otherParticipantsList = allParticipants?.filter(p => p.user_id !== participant.user_id) || [];
          
          // For CO-OP, we'll store the first other participant as opponent for reference
          const opponentId = otherParticipantsList.length > 0 ? otherParticipantsList[0].user_id : null;
          const opponentProgress = opponentId ? allProgress?.find(p => p.user_id === opponentId) : null;

          const { error: historyError } = await supabase
            .from('challenge_history')
            .insert({
              challenge_id: challengeId,
              user_id: participant.user_id,
              exercise_id: challenge.exercise_id,
              challenge_mode: 'coop',
              target_reps: challenge.target_reps,
              final_reps_completed: participantProgress?.reps_completed || 0,
              result: participant.user_id === this.currentUserId ? 'resigned' : 'loss',
              opponent_user_id: opponentId,
              opponent_final_reps: opponentProgress?.reps_completed || null,
              challenge_start_date: challenge.start_date,
              challenge_end_date: now,
              end_reason: 'resigned',
            });

          if (historyError) throw historyError;
        }
      }

      // Handle multi-exercise challenges (if challenge_exercises table exists)
      // For now, we'll handle the primary exercise_id from challenges table
      // Future enhancement: iterate through challenge_exercises if needed

      // Stop recurring if challenge is recurring
      if (challenge.is_recurring) {
        const { error: stopRecurringError } = await supabase
          .from('challenges')
          .update({ is_recurring: false })
          .eq('id', challengeId);

        if (stopRecurringError) {
          console.error('[SocialService] Error stopping recurring challenge:', stopRecurringError);
          // Don't throw - resignation should still succeed
        }
      }

      return { success: true };
    } catch (error: any) {
      console.error('[SocialService] Error resigning from challenge:', error);
      return { success: false, error: error.message || 'Failed to resign from challenge' };
    }
  }

  /**
   * Get challenge history for a user
   */
  async getChallengeHistory(userId?: string): Promise<Array<{
    id: string;
    challenge_id: string;
    exercise_name: string;
    challenge_mode: 'coop' | 'vs';
    target_reps: number | null;
    final_reps_completed: number;
    result: 'win' | 'loss' | 'draw' | 'resigned' | 'forfeit';
    opponent_username: string | null;
    opponent_final_reps: number | null;
    challenge_start_date: string | null;
    challenge_end_date: string | null;
    end_reason: string | null;
    created_at: string;
  }>> {
    const targetUserId = userId || this.currentUserId;
    if (!targetUserId) {
      return [];
    }

    try {
      const { data: history, error } = await supabase
        .from('challenge_history')
        .select(`
          *,
          exercises:exercise_id (
            id,
            name,
            slug
          ),
          opponent:opponent_user_id (
            id,
            username,
            email
          )
        `)
        .eq('user_id', targetUserId)
        .order('created_at', { ascending: false });

      if (error) throw error;

      return (history || []).map((record: any) => ({
        id: record.id,
        challenge_id: record.challenge_id,
        exercise_name: record.exercises?.name || 'Unknown',
        challenge_mode: record.challenge_mode,
        target_reps: record.target_reps,
        final_reps_completed: record.final_reps_completed,
        result: record.result,
        opponent_username: record.opponent?.username || record.opponent?.email?.split('@')[0] || null,
        opponent_final_reps: record.opponent_final_reps,
        challenge_start_date: record.challenge_start_date,
        challenge_end_date: record.challenge_end_date,
        end_reason: record.end_reason,
        created_at: record.created_at,
      }));
    } catch (error: any) {
      console.error('[SocialService] Error getting challenge history:', error);
      return [];
    }
  }

  /**
   * Get user challenge statistics
   */
  async getUserChallengeStats(userId?: string): Promise<{
    total_challenges: number;
    wins: number;
    losses: number;
    draws: number;
    resignations: number;
    vs_mode_wins: number;
    vs_mode_losses: number;
    coop_mode_wins: number;
    coop_mode_losses: number;
    total_reps_completed: number;
  } | null> {
    const targetUserId = userId || this.currentUserId;
    if (!targetUserId) {
      return null;
    }

    try {
      const { data: stats, error } = await supabase
        .from('user_challenge_stats')
        .select('*')
        .eq('user_id', targetUserId)
        .single();

      if (error) {
        // If no stats exist yet, return default values
        if (error.code === 'PGRST116') {
          return {
            total_challenges: 0,
            wins: 0,
            losses: 0,
            draws: 0,
            resignations: 0,
            vs_mode_wins: 0,
            vs_mode_losses: 0,
            coop_mode_wins: 0,
            coop_mode_losses: 0,
            total_reps_completed: 0,
          };
        }
        throw error;
      }

      return {
        total_challenges: stats?.total_challenges || 0,
        wins: stats?.wins || 0,
        losses: stats?.losses || 0,
        draws: stats?.draws || 0,
        resignations: stats?.resignations || 0,
        vs_mode_wins: stats?.vs_mode_wins || 0,
        vs_mode_losses: stats?.vs_mode_losses || 0,
        coop_mode_wins: stats?.coop_mode_wins || 0,
        coop_mode_losses: stats?.coop_mode_losses || 0,
        total_reps_completed: stats?.total_reps_completed || 0,
      };
    } catch (error: any) {
      console.error('[SocialService] Error getting user challenge stats:', error);
      return null;
    }
  }

  async getActiveChallenges(): Promise<ChallengeWithDetails[]> {
    if (!this.currentUserId) {
      return [];
    }

    try {
      // Get challenges where user is creator
      const { data: createdChallenges, error: createdError } = await supabase
        .from('challenges')
        .select(`
          *,
          exercises:exercise_id (
            id,
            name,
            slug
          )
        `)
        .eq('created_by', this.currentUserId)
        .in('status', ['active', 'pending']); // Include both active and pending

      if (createdError) {
        console.error('[SocialService] Error getting created challenges:', createdError);
      }

      // Get challenges where user is a participant (accepted status)
      // Use a two-step query to avoid RLS recursion
      const { data: participations, error: partError } = await supabase
        .from('challenge_participants')
        .select('challenge_id')
        .eq('user_id', this.currentUserId)
        .eq('status', 'accepted');

      let participantChallenges: any[] = [];
      
      if (!partError && participations && participations.length > 0) {
        const challengeIds = participations.map(p => p.challenge_id);
        
        // Query challenges - include both 'active' and 'pending' status
        // (pending challenges that are accepted by user should still be visible)
        const { data: challenges, error: chalError } = await supabase
          .from('challenges')
          .select(`
            *,
            exercises:exercise_id (
              id,
              name,
              slug
            )
          `)
          .in('id', challengeIds)
          .in('status', ['active', 'pending']);

        if (chalError) {
          console.error('[SocialService] Error getting participant challenges:', {
            error: chalError.message,
            challengeIds,
            participationCount: participations.length,
          });
        } else {
          participantChallenges = challenges || [];
          
          // Log if we found participations but no challenges (potential RLS or data issue)
          if (participations.length > 0 && participantChallenges.length === 0 && __DEV__) {
            console.warn('[SocialService] ⚠️ Found', participations.length, 'participations but 0 challenges. Challenge IDs:', challengeIds);
          }
        }
      }

      const allChallenges = [...(createdChallenges || []), ...participantChallenges];
      
      return allChallenges as ChallengeWithDetails[];
    } catch (error) {
      console.error('[SocialService] Error getting active challenges:', error);
      return [];
    }
  }

  async getPendingChallenges(): Promise<ChallengeWithDetails[]> {
    if (!this.currentUserId) {
      return [];
    }

    try {
      // Get pending participations
      const { data: participations, error: partError } = await supabase
        .from('challenge_participants')
        .select('challenge_id')
        .eq('user_id', this.currentUserId)
        .eq('status', 'pending');

      if (partError) {
        console.error('[SocialService] Error getting pending participations:', partError);
        throw partError;
      }
      
      if (!participations || participations.length === 0) {
        return [];
      }

      const challengeIds = participations.map(p => p.challenge_id);

      const { data: challenges, error: chalError } = await supabase
        .from('challenges')
        .select(`
          *,
          exercises:exercise_id (
            id,
            name,
            slug
          ),
          creator:created_by (
            id,
            username,
            email,
            avatar_url
          )
        `)
        .in('id', challengeIds);

      if (chalError) {
        console.error('[SocialService] Error getting pending challenges:', chalError);
        throw chalError;
      }
      
      return (challenges || []) as ChallengeWithDetails[];
    } catch (error) {
      console.error('[SocialService] Error getting pending challenges:', error);
      return [];
    }
  }

  /**
   * Get all active challenges for the current user (Daily Challenge + Friend challenges)
   * Also includes pending challenges that need to be accepted
   */
  async getActiveChallengesForUser(): Promise<ChallengeWithDetails[]> {
    if (!this.currentUserId) {
      await this.initialize();
    }
    if (!this.currentUserId) {
      return [];
    }

    try {
      // Get active friend challenges (Co-op and VS mode)
      const friendChallenges = await this.getActiveChallenges();

      // Get pending challenges that need to be accepted
      const pendingChallenges = await this.getPendingChallenges();

      // Get Daily Challenge settings
      const { data: dailyChallengeSettings, error: dailyError } = await supabase
        .from('daily_challenge_settings')
        .select(`
          exercise_id,
          target_reps,
          exercises:exercise_id (
            id,
            name,
            slug
          )
        `)
        .eq('user_id', this.currentUserId);

      if (dailyError) {
        console.error('[SocialService] Error getting daily challenge settings:', dailyError);
      }

      // Convert Daily Challenge settings to challenge-like format
      const dailyChallenges: ChallengeWithDetails[] = (dailyChallengeSettings || []).map((setting: any) => ({
        id: `daily_${setting.exercise_id}`, // Virtual ID for daily challenge
        created_by: this.currentUserId,
        exercise_id: setting.exercise_id,
        mode: 'coop' as const, // Daily challenge is like a solo co-op
        target_reps: setting.target_reps,
        deadline: null, // Daily challenge resets at midnight
        start_date: null,
        is_recurring: false,
        status: 'active' as const,
        winner_id: null,
        created_at: new Date().toISOString(),
        exercise: setting.exercises,
        creator: undefined,
        participants: [],
      }));

      // Combine active challenges, pending challenges, and daily challenges
      const allChallenges = [...friendChallenges, ...pendingChallenges, ...dailyChallenges];
      
      // Only log summary in dev mode
      if (__DEV__ && allChallenges.length > 0) {
        console.log('[SocialService] Challenges loaded:', {
          active: friendChallenges.length,
          pending: pendingChallenges.length,
          daily: dailyChallenges.length,
          total: allChallenges.length,
        });
      }
      
      return allChallenges;
    } catch (error) {
      console.error('[SocialService] Error getting active challenges for user:', error);
      return [];
    }
  }

  /**
   * Get challenge progress for a specific challenge
   */
  async getChallengeProgress(challengeId: string): Promise<{
    challenge: ChallengeWithDetails | null;
    progress: Array<{
      user_id: string;
      username: string | null;
      reps_completed: number;
      status: 'in_progress' | 'completed' | 'failed';
    }>;
  }> {
    if (!this.currentUserId) {
      return { challenge: null, progress: [] };
    }

    try {
      // Get challenge details
      const { data: challenge, error: challengeError } = await supabase
        .from('challenges')
        .select(`
          *,
          exercises:exercise_id (
            id,
            name,
            slug
          ),
          creator:created_by (
            id,
            username,
            email,
            avatar_url
          )
        `)
        .eq('id', challengeId)
        .single();

      if (challengeError) throw challengeError;

      // Get all participants (including pending ones)
      const { data: participants, error: participantsError } = await supabase
        .from('challenge_participants')
        .select(`
          user_id,
          status,
          users:user_id (
            id,
            username,
            email
          )
        `)
        .eq('challenge_id', challengeId);

      if (participantsError) throw participantsError;

      // Get progress for participants who have started (only for active challenges)
      const { data: progress, error: progressError } = await supabase
        .from('challenge_progress')
        .select(`
          user_id,
          reps_completed,
          status,
          users:user_id (
            id,
            username,
            email
          )
        `)
        .eq('challenge_id', challengeId);

      // progressError is not critical - might not have progress yet for pending challenges
      const progressMap = new Map((progress || []).map((p: any) => [p.user_id, p]));

      // Combine participants with their progress
      const progressWithUsers = (participants || []).map((p: any) => {
        const userProgress = progressMap.get(p.user_id);
        return {
          user_id: p.user_id,
          username: p.users?.username || p.users?.email?.split('@')[0] || 'Unknown',
          reps_completed: userProgress?.reps_completed || 0,
          status: userProgress?.status || (p.status === 'pending' ? 'in_progress' : 'in_progress'),
        };
      });

      return {
        challenge: challenge as any,
        progress: progressWithUsers,
      };
    } catch (error) {
      console.error('[SocialService] Error getting challenge progress:', error);
      return { challenge: null, progress: [] };
    }
  }

  /**
   * Check if a challenge is completed or failed and update status
   */
  async checkChallengeCompletion(challengeId: string): Promise<{ success: boolean; error?: string }> {
    if (!this.currentUserId) {
      return { success: false, error: 'No user logged in' };
    }

    try {
      // Get challenge details
      const { data: challenge, error: challengeError } = await supabase
        .from('challenges')
        .select('*')
        .eq('id', challengeId)
        .single();

      if (challengeError) throw challengeError;

      // Get all participants
      const { data: participants, error: participantsError } = await supabase
        .from('challenge_participants')
        .select('user_id')
        .eq('challenge_id', challengeId)
        .eq('status', 'accepted');

      if (participantsError) throw participantsError;

      // Get progress for all participants
      const { data: progress, error: progressError } = await supabase
        .from('challenge_progress')
        .select('user_id, reps_completed, status')
        .eq('challenge_id', challengeId);

      if (progressError) throw progressError;

      const progressMap = new Map((progress || []).map((p: any) => [p.user_id, p]));

      if (challenge.mode === 'coop') {
        // Co-op: All participants must complete their target
        const allCompleted = (participants || []).every((participant: any) => {
          const userProgress = progressMap.get(participant.user_id);
          if (!userProgress) return false;
          return userProgress.reps_completed >= (challenge.target_reps || 0);
        });

        if (allCompleted) {
          // Update challenge status and all participant progress
          await supabase
            .from('challenges')
            .update({ status: 'completed' })
            .eq('id', challengeId);

          // Update all progress statuses to completed and notify all participants
          for (const participant of participants || []) {
            await supabase
              .from('challenge_progress')
              .update({ status: 'completed' })
              .eq('challenge_id', challengeId)
              .eq('user_id', participant.user_id);

            // Get partner name for notifications
            const partner = (participants || []).find((p: any) => p.user_id !== participant.user_id);
            let partnerName: string | null = null;
            
            if (partner) {
              const { data: partnerData } = await supabase
                .from('users')
                .select('username, email')
                .eq('id', partner.user_id)
                .single();
              partnerName = partnerData?.username || partnerData?.email?.split('@')[0] || null;
            }

            // Create challenge win notification for co-op
            await notificationService.createChallengeWinNotification(
              participant.user_id,
              challengeId,
              partnerName || undefined,
              'coop'
            );

            // Record challenge win achievement for all participants
            await achievementService.initialize(participant.user_id);
            await achievementService.recordChallengeWin(
              challengeId,
              partner?.user_id || null,
              partnerName
            );
          }
        } else {
          // Check if deadline passed and challenge failed
          if (challenge.deadline) {
            const deadline = new Date(challenge.deadline);
            const now = new Date();
            if (now > deadline) {
              await supabase
                .from('challenges')
                .update({ status: 'failed' })
                .eq('id', challengeId);

              // Update all progress statuses to failed
              for (const participant of participants || []) {
                await supabase
                  .from('challenge_progress')
                  .update({ status: 'failed' })
                  .eq('challenge_id', challengeId)
                  .eq('user_id', participant.user_id);
              }
            }
          }
        }
      } else if (challenge.mode === 'vs') {
        // VS: Find winner (most reps during challenge period)
        // Get challenge start time (created_at) and deadline
        const challengeStart = new Date(challenge.created_at);
        const challengeDeadline = challenge.deadline ? new Date(challenge.deadline) : new Date();
        challengeDeadline.setHours(23, 59, 59, 999); // End of day

        const now = new Date();
        if (now > challengeDeadline) {
          // Challenge period ended, determine winner
          let maxReps = 0;
          let winnerId: string | null = null;

          for (const participant of participants || []) {
            const userProgress = progressMap.get(participant.user_id);
            const reps = userProgress?.reps_completed || 0;
            if (reps > maxReps) {
              maxReps = reps;
              winnerId = participant.user_id;
            }
          }

          await supabase
            .from('challenges')
            .update({
              status: 'completed',
              winner_id: winnerId,
            })
            .eq('id', challengeId);

          // Update progress statuses
          for (const participant of participants || []) {
            const status = participant.user_id === winnerId ? 'completed' : 'failed';
            await supabase
              .from('challenge_progress')
              .update({ status })
              .eq('challenge_id', challengeId)
              .eq('user_id', participant.user_id);
          }

          // Notify all participants of results and record achievement for winner
          try {
            const { data: winnerData } = winnerId ? await supabase
              .from('users')
              .select('username, email')
              .eq('id', winnerId)
              .single() : { data: null };
            
            const winnerName = winnerData?.username || winnerData?.email?.split('@')[0] || 'Unknown';
            
            for (const participant of participants || []) {
              const isWinner = participant.user_id === winnerId;
              
              // Create challenge win notification
              await notificationService.createChallengeWinNotification(
                participant.user_id,
                challengeId,
                isWinner ? undefined : winnerName,
                'vs'
              );

              // Record achievement for the winner
              if (isWinner && winnerId) {
                // Get opponent name for achievement context
                const opponent = (participants || []).find((p: any) => p.user_id !== winnerId);
                let opponentName: string | null = null;
                
                if (opponent) {
                  const { data: opponentData } = await supabase
                    .from('users')
                    .select('username, email')
                    .eq('id', opponent.user_id)
                    .single();
                  opponentName = opponentData?.username || opponentData?.email?.split('@')[0] || null;
                }

                // Record challenge win achievement
                await achievementService.initialize(winnerId);
                await achievementService.recordChallengeWin(
                  challengeId,
                  opponent?.user_id || null,
                  opponentName
                );
              }
            }
          } catch (notifError) {
            console.error('[SocialService] Error creating VS completion notifications:', notifError);
          }
        }
      }

      return { success: true };
    } catch (error: any) {
      console.error('[SocialService] Error checking challenge completion:', error);
      return { success: false, error: error.message || 'Failed to check challenge completion' };
    }
  }

  async updateChallengeProgress(challengeId: string, repsCompleted: number): Promise<{ success: boolean; error?: string }> {
    // This method is now handled by SupabaseWorkoutService.updateChallengeProgress
    // Keeping for backward compatibility
    return { success: true };
  }

  // ============ GROUPS MANAGEMENT ============

  async createGroup(name: string, memberIds?: string[]): Promise<{ success: boolean; groupId?: string; error?: string }> {
    if (!this.currentUserId) {
      return { success: false, error: 'No user logged in' };
    }

    try {
      // Create group
      const { data: group, error: groupError } = await supabase
        .from('groups')
        .insert({
          name,
          created_by: this.currentUserId,
        })
        .select()
        .single();

      if (groupError) throw groupError;

      // Add creator as member
      const members = [this.currentUserId, ...(memberIds || [])].map(userId => ({
        group_id: group.id,
        user_id: userId,
      }));

      const { error: membersError } = await supabase
        .from('group_members')
        .insert(members);

      if (membersError) {
        console.error('[SocialService] Error adding group members:', membersError);
        // Try to delete the group if members couldn't be added
        await supabase.from('groups').delete().eq('id', group.id);
        throw membersError;
      }

      // Notify members (except creator) that they were added to the group
      try {
        const { data: creatorData } = await supabase
          .from('users')
          .select('username, email')
          .eq('id', this.currentUserId)
          .single();
        
        const creatorName = creatorData?.username || creatorData?.email?.split('@')[0] || 'Someone';
        
        for (const userId of memberIds || []) {
          if (userId !== this.currentUserId) {
            await notificationService.createNotification(
              userId,
              'group_added',
              'Added to Group',
              `${creatorName} added you to the group "${name}"`,
              {
                group_id: group.id,
                friend_id: this.currentUserId,
              }
            );
          }
        }
      } catch (notifError) {
        console.error('[SocialService] Error creating group notifications:', notifError);
        // Don't fail group creation if notifications fail
      }

      console.log('[SocialService] ✅ Group created successfully:', group.id, 'with', members.length, 'members');
      return { success: true, groupId: group.id };
    } catch (error: any) {
      console.error('[SocialService] Error creating group:', error);
      return { success: false, error: error.message || 'Failed to create group' };
    }
  }

  async getMyGroups(): Promise<Array<Group & { memberCount?: number }>> {
    if (!this.currentUserId) return [];

    try {
      console.log('[SocialService] Getting groups for user:', this.currentUserId);
      
      // Step 1: Get group memberships
      const { data: memberships, error: memberError } = await supabase
        .from('group_members')
        .select('group_id')
        .eq('user_id', this.currentUserId);

      if (memberError) {
        console.error('[SocialService] Error getting group memberships:', memberError);
        throw memberError;
      }

      if (!memberships || memberships.length === 0) return [];

      const groupIds = memberships.map(m => m.group_id);

      // Step 2: Get group details and member counts in parallel
      const [groupsResult, memberCountsResult] = await Promise.allSettled([
        supabase
        .from('groups')
        .select('*')
          .in('id', groupIds),
        // Get all member counts in one query using a more efficient approach
        Promise.all(groupIds.map(groupId =>
          supabase
            .from('group_members')
            .select('*', { count: 'exact', head: true })
            .eq('group_id', groupId)
        ))
      ]);

      if (groupsResult.status === 'rejected' || groupsResult.value.error) {
        const error = groupsResult.status === 'rejected' ? groupsResult.reason : groupsResult.value.error;
        console.error('[SocialService] Error getting groups:', error);
        throw error;
      }

      const groups = groupsResult.value.data || [];
      const memberCounts = memberCountsResult.status === 'fulfilled' 
        ? memberCountsResult.value.map((result: any) => result.count || 0)
        : groups.map(() => 0);

      // Combine groups with their member counts
      return groups.map((group, index) => ({
          ...group,
        memberCount: memberCounts[index] || 0
      }));
    } catch (error) {
      console.error('[SocialService] Error in getMyGroups:', error);
      return [];
    }
  }

  async getGroupMembers(groupId: string): Promise<Array<{ userId: string; username: string | null }>> {
    if (!this.currentUserId) {
      await this.initialize();
    }
    if (!this.currentUserId) {
      return [];
    }

    try {
      const { data: members, error } = await supabase
        .from('group_members')
        .select(`
          user_id,
          users:user_id (
            id,
            username
          )
        `)
        .eq('group_id', groupId);

      if (error) {
        console.error('[SocialService] Error getting group members:', error);
        return [];
      }

      return (members || []).map((m: any) => ({
        userId: m.user_id,
        username: m.users?.username || null,
      }));
    } catch (error) {
      console.error('[SocialService] Error getting group members:', error);
      return [];
    }
  }

  /**
   * Process recurring challenges - create new challenges when recurring ones end
   * This should be called periodically (e.g., via a cron job or scheduled task)
   */
  async processRecurringChallenges(): Promise<void> {
    if (!this.currentUserId) {
      await this.initialize();
    }
    if (!this.currentUserId) {
      console.error('[SocialService] No user logged in for processing recurring challenges');
      return;
    }

    try {
      const now = new Date().toISOString();

      // Find all recurring challenges that have ended (deadline has passed)
      // and haven't been processed yet (status is still 'active' or 'completed')
      const { data: expiredRecurringChallenges, error: fetchError } = await supabase
        .from('challenges')
        .select('*')
        .eq('is_recurring', true)
        .lte('deadline', now)
        .in('status', ['active', 'completed', 'expired']);

      if (fetchError) {
        console.error('[SocialService] Error fetching recurring challenges:', fetchError);
        return;
      }

      if (!expiredRecurringChallenges || expiredRecurringChallenges.length === 0) {
        console.log('[SocialService] No recurring challenges to process');
        return;
      }

      console.log(`[SocialService] Processing ${expiredRecurringChallenges.length} recurring challenges`);

      // For each expired recurring challenge, create a new one with the same parameters
      for (const oldChallenge of expiredRecurringChallenges) {
        try {
          // Calculate new start and end dates
          // New start date = old end date
          const oldEndDate = new Date(oldChallenge.deadline!);
          const oldStartDate = oldChallenge.start_date ? new Date(oldChallenge.start_date) : new Date(oldChallenge.created_at);
          
          // Calculate duration
          const durationMs = oldEndDate.getTime() - oldStartDate.getTime();
          
          // New start date is the old end date
          const newStartDate = new Date(oldEndDate);
          // New end date is start date + duration
          const newEndDate = new Date(newStartDate.getTime() + durationMs);

          // Get all participants from the old challenge
          const { data: participants } = await supabase
            .from('challenge_participants')
            .select('user_id')
            .eq('challenge_id', oldChallenge.id)
            .eq('status', 'accepted');

          const participantIds = participants
            ?.filter(p => p.user_id !== oldChallenge.created_by)
            .map(p => p.user_id) || [];

          // Create new challenge with same parameters
          const result = await this.createChallenge(
            oldChallenge.exercise_id,
            oldChallenge.mode,
            oldChallenge.target_reps || undefined,
            newEndDate,
            participantIds,
            newStartDate,
            true // isRecurring
          );

          if (result.success) {
            console.log(`[SocialService] ✅ Created recurring challenge ${result.challengeId} from ${oldChallenge.id}`);
            
            // Mark old challenge as expired if not already
            if (oldChallenge.status !== 'expired') {
              await supabase
                .from('challenges')
                .update({ status: 'expired' })
                .eq('id', oldChallenge.id);
            }
          } else {
            console.error(`[SocialService] ❌ Failed to create recurring challenge from ${oldChallenge.id}:`, result.error);
          }
        } catch (error: any) {
          console.error(`[SocialService] Error processing recurring challenge ${oldChallenge.id}:`, error);
        }
      }
    } catch (error: any) {
      console.error('[SocialService] Error processing recurring challenges:', error);
    }
  }
}

export const socialService = new SocialService();