import { supabase, supabaseUrl } from './supabase';
import {
  Friendship,
  Challenge,
  ChallengeParticipant,
  User,
  Group,
  GroupMember
} from '../types/supabase';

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

  async initialize(userId?: string) {
    try {
      // If already initialized with the same user, return immediately
      if (this.currentUserId) {
        if (userId && this.currentUserId === userId) {
          console.log('[SocialService] Already initialized with userId:', this.currentUserId);
          return;
        }
        // If different user, re-initialize
        console.log('[SocialService] Re-initializing with new userId:', userId);
      }

      if (userId) {
        this.currentUserId = userId;
        console.log('[SocialService] ✅ Initialized with userId:', userId);
        return;
      }

      // Auto-initialize from current session (use getSession instead of getUser - faster!)
        // Auto-initializing from session (logging removed)
      
      try {
        // Use getSession() instead of getUser() - it's faster and reads from local storage
        const { data: { session }, error } = await supabase.auth.getSession();
        
        if (error) {
          console.error('[SocialService] Error getting session:', error);
          return;
        }
        
        if (session?.user) {
          this.currentUserId = session.user.id;
          // Auto-initialized from session (logging removed)
        } else {
          // Only log as debug - this is expected during logout
          // Don't log as warning to avoid noise during normal logout flow
          if (__DEV__) {
            console.log('[SocialService] ℹ️ No session found (expected during logout or before login)');
          }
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
      
      // Step 1: Get friendships (simple query)
      // Try splitting the OR query into two separate queries to avoid RLS issues
      console.log('[SocialService] Querying friendships with userId:', this.currentUserId);
      
      let friendships1: any[] = [];
      let friendships2: any[] = [];
      let friendshipsError: any = null;
      
      try {
        console.log('[SocialService] Query 1: Getting friendships where user is requester...');
        console.log('[SocialService] Current user ID:', this.currentUserId);
        
        // Query without timeout wrapper (the custom fetch already has a 5s timeout)
        const result1 = await supabase
          .from('friendships')
          .select('*')
          .eq('status', 'accepted')
          .eq('requester_id', this.currentUserId);
        
        console.log('[SocialService] Query 1 completed. Has data:', !!result1.data, 'Has error:', !!result1.error);
        if (result1.error) {
          console.error('[SocialService] Query 1 error:', result1.error.message, 'Code:', result1.error.code, 'Details:', result1.error.details);
        } else {
          console.log('[SocialService] Query 1 success, count:', result1.data?.length || 0);
        }
        
        friendships1 = result1.data || [];
        if (result1.error) {
          console.error('[SocialService] Query 1 error details:', JSON.stringify(result1.error, null, 2));
          friendshipsError = result1.error;
        } else {
          console.log('[SocialService] Query 1 success:', friendships1.length, 'friendships');
        }
      } catch (err: any) {
        console.error('[SocialService] Query 1 exception:', err?.message || err);
        friendshipsError = err;
      }
      
      try {
        console.log('[SocialService] Query 2: Getting friendships where user is addressee...');
        const result2 = await supabase
          .from('friendships')
          .select('*')
          .eq('status', 'accepted')
          .eq('addressee_id', this.currentUserId);
        
        friendships2 = result2.data || [];
        if (result2.error) {
          console.error('[SocialService] Query 2 error:', result2.error);
          friendshipsError = result2.error || friendshipsError;
        } else {
          console.log('[SocialService] Query 2 success:', friendships2.length, 'friendships');
        }
      } catch (err) {
        console.error('[SocialService] Query 2 exception:', err);
        friendshipsError = err || friendshipsError;
      }
      
      const friendships = [...friendships1, ...friendships2];
      console.log('[SocialService] Total friendships found:', friendships.length, 'Error:', friendshipsError?.message || 'none');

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

      // Step 3: Get user details separately
      const { data: users, error: usersError } = await supabase
        .from('users')
        .select('id, username, email')
        .in('id', friendUserIds);

      if (usersError) {
        console.error('[SocialService] Error getting users:', usersError);
        throw usersError;
      }

      const userMap = new Map((users || []).map(u => [u.id, u]));

      // Step 4: Try to get streaks (don't fail if this errors)
      let streakMap = new Map();
      try {
        const { data: streaks } = await supabase
          .from('user_streaks')
          .select('user_id, current_streak')
          .in('user_id', friendUserIds);

        if (streaks) {
          streakMap = new Map(streaks.map((s: any) => [s.user_id, s.current_streak || 0]));
        }
      } catch (streakError) {
        console.warn('[SocialService] Error getting streaks:', streakError);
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
    participantIds?: string[]
  ): Promise<{ success: boolean; challengeId?: string; error?: string }> {
    if (!this.currentUserId) {
      return { success: false, error: 'No user logged in' };
    }

    try {
      console.log('[SocialService] Creating challenge:', {
        exerciseId,
        mode,
        targetReps,
        deadline: deadline?.toISOString(),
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

          // Update all progress statuses to completed
          for (const participant of participants || []) {
            await supabase
              .from('challenge_progress')
              .update({ status: 'completed' })
              .eq('challenge_id', challengeId)
              .eq('user_id', participant.user_id);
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
      console.log('[SocialService] Querying group_members for userId:', this.currentUserId);
      const { data: memberships, error: memberError } = await supabase
        .from('group_members')
        .select('group_id')
        .eq('user_id', this.currentUserId);

      console.log('[SocialService] Group memberships query result - Error:', memberError?.message || 'none', 'Data:', memberships?.length || 0);

      if (memberError) {
        console.error('[SocialService] Error getting group memberships:', memberError);
        throw memberError;
      }

      if (!memberships || memberships.length === 0) return [];

      const groupIds = memberships.map(m => m.group_id);

      // Step 2: Get group details
      const { data: groups, error: groupError } = await supabase
        .from('groups')
        .select('*')
        .in('id', groupIds);

      if (groupError) {
        console.error('[SocialService] Error getting groups:', groupError);
        throw groupError;
      }

      // Step 3: Get member counts for each group
      const groupsWithCounts = await Promise.all((groups || []).map(async (group) => {
        const { count } = await supabase
          .from('group_members')
          .select('*', { count: 'exact', head: true })
          .eq('group_id', group.id);

        return {
          ...group,
          memberCount: count || 0
        };
      }));

      return groupsWithCounts;
    } catch (error) {
      console.error('[SocialService] Error in getMyGroups:', error);
      return [];
    }
  }
}

export const socialService = new SocialService();