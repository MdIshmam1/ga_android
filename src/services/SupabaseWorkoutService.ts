import { supabase } from './supabase';
import { notificationService } from './NotificationService';
import { achievementService, SessionAchievementData, AchievementResult } from './AchievementService';
import { pushNotificationService } from './PushNotificationService';
import { WorkoutSet, WorkoutSession, Exercise, UserExerciseStats } from '../types/supabase';

export interface WorkoutRecord {
  id: string;
  exerciseId: string;
  exerciseName: string;
  value: number;
  timestamp: number;
  setNumber: number;
  sessionId: string;
  sessionStartTime?: number;
  sessionEndTime?: number;
}

const SET_BREAK_DURATION_MS = 30000; // 30 seconds of inactivity = new set

class SupabaseWorkoutService {
  private currentSession: WorkoutSession | null = null;
  private currentUserId: string | null = null;
  private lastActivityTime: number = 0;
  private currentSetNumber: number = 1;
  private currentSetReps: Map<string, number> = new Map(); // Track reps per exercise in current set
  private pendingAchievements: AchievementResult[] = []; // Store achievements for celebration modal

  async initialize(userId?: string) {
    // Optional initialization - only needed for authenticated users
    // If no user is provided and no user is logged in, skip initialization
    if (userId) {
      this.currentUserId = userId;
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        await this.ensureUserProfile(userId, user.email);
      }
    } else {
      // Get current user (if authenticated)
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        this.currentUserId = user.id;
        // Ensure user profile exists
        await this.ensureUserProfile(user.id, user.email);
      } else {
        // No user logged in - this is OK for unauthenticated mode
        this.currentUserId = null;
      }
    }
  }

  private async ensureUserProfile(userId: string, email: string | undefined) {
    const { data: existingUser } = await supabase
      .from('users')
      .select('*')
      .eq('id', userId)
      .single();

    if (!existingUser) {
      await supabase
        .from('users')
        .insert({ id: userId, email: email || null });
    }
  }

  async startWorkoutSession(): Promise<WorkoutSession | null> {
    if (!this.currentUserId) {
      console.error('[SupabaseWorkoutService] No user logged in');
      return null;
    }

    // If there's an existing session that hasn't been ended, end it first
    if (this.currentSession) {
      console.log('[SupabaseWorkoutService] ⚠️ Found existing session, ending it before starting new one:', this.currentSession.id);
      await this.endWorkoutSession();
      // Double-check that session was cleared
      if (this.currentSession) {
        console.error('[SupabaseWorkoutService] ⚠️ Session was not cleared after endWorkoutSession! Force clearing...');
        this.currentSession = null;
      }
    }

    try {
      // Explicitly set started_at to ensure it's recorded
      const startedAt = new Date().toISOString();
      console.log('[SupabaseWorkoutService] Creating new session at:', startedAt);
      
      const { data, error } = await supabase
        .from('workout_sessions')
        .insert({
          user_id: this.currentUserId,
          started_at: startedAt,
        })
        .select()
        .single();

      if (error) throw error;

      // Verify we got a new session ID
      if (!data || !data.id) {
        throw new Error('Failed to create session - no ID returned');
      }

      this.currentSession = data;
      // Reset set tracking for new session
      this.currentSetNumber = 1;
      this.currentSetReps.clear();
      this.lastActivityTime = 0;
      
      console.log('[SupabaseWorkoutService] ✅ Started NEW workout session - ID:', data.id, 'Started at:', data.started_at);
      return data;
    } catch (error) {
      console.error('[SupabaseWorkoutService] ❌ Error starting session:', error);
      // Ensure session is null on error
      this.currentSession = null;
      return null;
    }
  }

  async endWorkoutSession(): Promise<void> {
    if (!this.currentSession) {
      console.log('[SupabaseWorkoutService] No active session to end (this is OK if session was already cleared)');
      return;
    }

    const sessionId = this.currentSession.id; // Store ID before clearing
    console.log('[SupabaseWorkoutService] Ending workout session:', sessionId);

    try {
      // Update session end time
      const { error } = await supabase
        .from('workout_sessions')
        .update({
          completed_at: new Date().toISOString(),
        })
        .eq('id', sessionId);

      if (error) throw error;

      // Calculate total reps per exercise for this session and update challenge progress
      await this.updateChallengeProgressForSession(sessionId);

      // Check challenge completion after updating progress
      await this.checkChallengeCompletions();

      // Check and mark daily challenge completion
      await this.checkAndMarkDailyChallengeCompletion();

      // Check for achievements (personal records)
      await this.checkAchievementsForSession(sessionId);

      // Send workout complete notification
      await this.sendWorkoutCompleteNotification(sessionId);

      // Note: Activity tracking removed - no longer needed for anonymous users

      console.log('[SupabaseWorkoutService] ✅ Successfully ended workout session:', sessionId);
    } catch (error) {
      console.error('[SupabaseWorkoutService] Error ending session:', error);
    } finally {
      // ALWAYS clear the session state, even if there was an error
      this.currentSession = null;
      console.log('[SupabaseWorkoutService] Cleared currentSession state');
    }
  }

  /**
   * Check for achievements (personal records) after a workout session
   */
  private async checkAchievementsForSession(sessionId: string): Promise<void> {
    if (!this.currentUserId) return;

    try {
      // Get workout sets for this session grouped by exercise
      const { data: workoutSets, error } = await supabase
        .from('workout_sets')
        .select(`
          exercise_id,
          rep_count,
          set_number,
          exercises:exercise_id (
            id,
            name,
            slug
          )
        `)
        .eq('session_id', sessionId);

      if (error || !workoutSets || workoutSets.length === 0) {
        return;
      }

      // Group by exercise and calculate max reps per set and total reps
      const exerciseData = new Map<string, {
        exerciseId: string;
        exerciseName: string;
        maxRepsInSession: number;
        totalRepsInSession: number;
      }>();

      for (const set of workoutSets) {
        const exerciseId = set.exercise_id;
        const exerciseName = (set as any).exercises?.name || 'Exercise';
        const repCount = set.rep_count || 0;

        if (!exerciseData.has(exerciseId)) {
          exerciseData.set(exerciseId, {
            exerciseId,
            exerciseName,
            maxRepsInSession: repCount,
            totalRepsInSession: repCount,
          });
        } else {
          const current = exerciseData.get(exerciseId)!;
          current.maxRepsInSession = Math.max(current.maxRepsInSession, repCount);
          current.totalRepsInSession += repCount;
        }
      }

      // Convert to array for achievement service
      const sessionAchievementData: SessionAchievementData[] = Array.from(exerciseData.values());

      // Check for achievements
      await achievementService.initialize(this.currentUserId);
      const achievements = await achievementService.checkAndRecordNewRecords(sessionAchievementData);

      if (achievements.length > 0) {
        this.pendingAchievements = achievements;
        console.log('[SupabaseWorkoutService] 🏆 New achievements detected:', achievements.length);

        // Schedule streak warning cancellation if daily challenge is now complete
        const isCompleted = await this.isTodayChallengeCompleted();
        if (isCompleted) {
          await pushNotificationService.cancelStreakWarning();
        }
      }
    } catch (error) {
      console.error('[SupabaseWorkoutService] Error checking achievements:', error);
    }
  }

  /**
   * Get pending achievements for celebration modal
   */
  getPendingAchievements(): AchievementResult[] {
    return [...this.pendingAchievements];
  }

  /**
   * Clear pending achievements after showing celebration modal
   */
  clearPendingAchievements(): void {
    this.pendingAchievements = [];
  }

  /**
   * Send workout complete notification after a session ends
   */
  private async sendWorkoutCompleteNotification(sessionId: string): Promise<void> {
    if (!this.currentUserId) return;

    try {
      // Get workout sets for this session
      const { data: workoutSets, error } = await supabase
        .from('workout_sets')
        .select(`
          exercise_id,
          rep_count,
          recorded_at,
          exercises:exercise_id (
            name
          )
        `)
        .eq('session_id', sessionId);

      if (error || !workoutSets || workoutSets.length === 0) {
        return; // No sets recorded, no notification needed
      }

      // Calculate total reps per exercise
      const exerciseTotals = new Map<string, { name: string; total: number }>();
      let earliestTime: Date | null = null;
      let latestTime: Date | null = null;

      for (const set of workoutSets) {
        const exerciseName = (set as any).exercises?.name || 'Exercise';
        const repCount = set.rep_count || 0;
        const recordedAt = new Date(set.recorded_at);

        if (!earliestTime || recordedAt < earliestTime) earliestTime = recordedAt;
        if (!latestTime || recordedAt > latestTime) latestTime = recordedAt;

        if (!exerciseTotals.has(set.exercise_id)) {
          exerciseTotals.set(set.exercise_id, { name: exerciseName, total: repCount });
        } else {
          const current = exerciseTotals.get(set.exercise_id)!;
          current.total += repCount;
        }
      }

      // Calculate session duration in seconds
      let sessionDuration: number | undefined;
      if (earliestTime && latestTime) {
        sessionDuration = Math.round((latestTime.getTime() - earliestTime.getTime()) / 1000);
      }

      // Create notification for primary exercise (one with most reps)
      let primaryExercise = { name: 'Exercise', total: 0 };
      let totalAllReps = 0;
      for (const [, data] of exerciseTotals) {
        totalAllReps += data.total;
        if (data.total > primaryExercise.total) {
          primaryExercise = data;
        }
      }

      // Only send if there were actual reps recorded
      if (totalAllReps > 0) {
        const exerciseNames = Array.from(exerciseTotals.values())
          .map(e => e.name)
          .join(' & ');

        await notificationService.createWorkoutCompleteNotification(
          this.currentUserId,
          exerciseNames,
          totalAllReps,
          sessionDuration
        );
      }
    } catch (error) {
      console.error('[SupabaseWorkoutService] Error sending workout complete notification:', error);
    }
  }

  /**
   * Get active challenges for a specific exercise
   */
  private async getActiveChallengesForExercise(exerciseId: string): Promise<string[]> {
    if (!this.currentUserId) return [];

    try {
      // Step 1: Get all challenge IDs where user is a participant
      const { data: participants, error: partError } = await supabase
        .from('challenge_participants')
        .select('challenge_id')
        .eq('user_id', this.currentUserId)
        .eq('status', 'accepted');

      if (partError) {
        console.error('[SupabaseWorkoutService] Error getting participants:', partError);
        return [];
      }

      if (!participants || participants.length === 0) return [];

      const challengeIds = participants.map((p: any) => p.challenge_id);

      // Step 2: Get challenges that match exercise_id and are active
      const now = new Date().toISOString();
      const { data: challenges, error: challengeError } = await supabase
        .from('challenges')
        .select('id, deadline')
        .in('id', challengeIds)
        .eq('exercise_id', exerciseId)
        .eq('status', 'active')
        .or(`deadline.is.null,deadline.gte.${now}`);

      if (challengeError) {
        console.error('[SupabaseWorkoutService] Error getting challenges:', challengeError);
        return [];
      }

      return (challenges || []).map((c: any) => c.id);
    } catch (error) {
      console.error('[SupabaseWorkoutService] Error getting active challenges:', error);
      return [];
    }
  }

  /**
   * Update challenge progress for all exercises in a session
   */
  private async updateChallengeProgressForSession(sessionId: string): Promise<void> {
    if (!this.currentUserId) return;

    try {
      // Get session details to check timing
      const { data: session, error: sessionError } = await supabase
        .from('workout_sessions')
        .select('started_at, completed_at')
        .eq('id', sessionId)
        .single();

      if (sessionError) throw sessionError;
      if (!session) return;

      const sessionStart = new Date(session.started_at);
      const sessionEnd = session.completed_at ? new Date(session.completed_at) : new Date();

      // Get all workout sets for this session
      const { data: workoutSets, error: setsError } = await supabase
        .from('workout_sets')
        .select(`
          exercise_id,
          rep_count,
          recorded_at,
          exercises:exercise_id (
            id,
            slug
          )
        `)
        .eq('session_id', sessionId);

      if (setsError) throw setsError;
      if (!workoutSets || workoutSets.length === 0) return;

      // Get all active challenges for exercises in this session
      const exerciseIds = Array.from(new Set(workoutSets.map((s: any) => s.exercise_id)));
      const allChallengeIds = new Set<string>();
      
      for (const exerciseId of exerciseIds) {
        const challengeIds = await this.getActiveChallengesForExercise(exerciseId);
        challengeIds.forEach(id => allChallengeIds.add(id));
      }

      // Get challenge details to check timing for VS mode
      if (allChallengeIds.size > 0) {
        const { data: challenges, error: challengeError } = await supabase
          .from('challenges')
          .select('id, mode, created_at, deadline')
          .in('id', Array.from(allChallengeIds));

        if (challengeError) throw challengeError;

        // Group by exercise and challenge, filtering by challenge period for VS mode
        const exerciseChallengeReps = new Map<string, Map<string, number>>();
        
        workoutSets.forEach((set: any) => {
          const exerciseId = set.exercise_id;
          const recordedAt = new Date(set.recorded_at);
          
          // Check which challenges this set applies to
          const applicableChallenges = (challenges || []).filter((c: any) => {
            if (c.mode === 'vs') {
              // VS mode: only count reps during challenge period
              const challengeStart = new Date(c.created_at);
              const challengeEnd = c.deadline ? new Date(c.deadline) : new Date();
              challengeEnd.setHours(23, 59, 59, 999);
              return recordedAt >= challengeStart && recordedAt <= challengeEnd;
            } else {
              // Co-op mode: count all reps
              return true;
            }
          });

          applicableChallenges.forEach((challenge: any) => {
            if (!exerciseChallengeReps.has(exerciseId)) {
              exerciseChallengeReps.set(exerciseId, new Map());
            }
            const challengeMap = exerciseChallengeReps.get(exerciseId)!;
            const currentTotal = challengeMap.get(challenge.id) || 0;
            challengeMap.set(challenge.id, currentTotal + (set.rep_count || 0));
          });
        });

        // Update challenge progress for each exercise-challenge combination
        for (const [exerciseId, challengeMap] of exerciseChallengeReps.entries()) {
          for (const [challengeId, totalReps] of challengeMap.entries()) {
            await this.updateChallengeProgress(challengeId, exerciseId, totalReps);
          }
        }
      }
    } catch (error) {
      console.error('[SupabaseWorkoutService] Error updating challenge progress:', error);
    }
  }

  /**
   * Update challenge progress for a specific challenge and exercise
   */
  private async updateChallengeProgress(
    challengeId: string,
    exerciseId: string,
    repsCompleted: number
  ): Promise<void> {
    if (!this.currentUserId) return;

    try {
      // Get or create challenge progress record
      const { data: existingProgress, error: fetchError } = await supabase
        .from('challenge_progress')
        .select('*')
        .eq('challenge_id', challengeId)
        .eq('user_id', this.currentUserId)
        .single();

      if (fetchError && fetchError.code !== 'PGRST116') {
        console.error('[SupabaseWorkoutService] Error fetching challenge progress:', fetchError);
        return;
      }

      const newRepsCompleted = (existingProgress?.reps_completed || 0) + repsCompleted;

      if (existingProgress) {
        // Update existing progress
        const { error: updateError } = await supabase
          .from('challenge_progress')
          .update({
            reps_completed: newRepsCompleted,
            updated_at: new Date().toISOString(),
          })
          .eq('id', existingProgress.id);

        if (updateError) throw updateError;
      } else {
        // Create new progress record
        const { error: insertError } = await supabase
          .from('challenge_progress')
          .insert({
            challenge_id: challengeId,
            user_id: this.currentUserId,
            reps_completed: newRepsCompleted,
            status: 'in_progress',
          });

        if (insertError) throw insertError;
      }

      console.log(`[SupabaseWorkoutService] Updated challenge progress: challenge ${challengeId}, +${repsCompleted} reps`);

      // Notify opponent(s) of progress (for VS mode challenges)
      try {
        const { data: challenge } = await supabase
          .from('challenges')
          .select('mode')
          .eq('id', challengeId)
          .single();

        if (challenge && challenge.mode === 'vs') {
          // Get all participants except current user
          const { data: participants } = await supabase
            .from('challenge_participants')
            .select('user_id')
            .eq('challenge_id', challengeId)
            .eq('status', 'accepted')
            .neq('user_id', this.currentUserId);

          if (participants && participants.length > 0) {
            const { data: userData } = await supabase
              .from('users')
              .select('username, email')
              .eq('id', this.currentUserId)
              .single();

            const userName = userData?.username || userData?.email?.split('@')[0] || 'Someone';
            const { data: exerciseData } = await supabase
              .from('exercises')
              .select('name')
              .eq('id', exerciseId)
              .single();

            const exerciseName = exerciseData?.name || 'exercise';

            // Notify each opponent
            for (const participant of participants) {
              await notificationService.createNotification(
                participant.user_id,
                'opponent_progress',
                'Opponent Progress Update',
                `${userName} just completed ${repsCompleted} ${exerciseName} reps in your VS challenge!`,
                {
                  challenge_id: challengeId,
                  friend_id: this.currentUserId,
                }
              );
            }
          }
        }
      } catch (notifError) {
        console.error('[SupabaseWorkoutService] Error creating progress notification:', notifError);
        // Don't fail progress update if notification fails
      }
    } catch (error) {
      console.error('[SupabaseWorkoutService] Error updating challenge progress:', error);
    }
  }

  /**
   * Record a rep increment (for exercises that count reps)
   * This should be called when a rep is completed (rep count increases)
   */
  async recordRep(
    exerciseId: string,
    exerciseName: string,
    currentRepCount: number,
    previousRepCount: number,
    timestamp: number = Date.now()
  ): Promise<boolean> {
    const increment = currentRepCount - previousRepCount;
    if (increment <= 0) {
      return false; // No increment to record
    }

    return await this.recordWorkoutIncrement(exerciseId, exerciseName, increment, timestamp);
  }

  /**
   * Record time (for plank)
   */
  async recordTime(
    exerciseId: string,
    exerciseName: string,
    seconds: number,
    timestamp: number = Date.now()
  ): Promise<boolean> {
    return await this.recordWorkoutIncrement(exerciseId, exerciseName, seconds, timestamp);
  }

  /**
   * Record a workout increment (rep or time)
   */
  private async recordWorkoutIncrement(
    exerciseId: string,
    exerciseName: string,
    value: number, // Rep increment or seconds
    timestamp: number = Date.now()
  ): Promise<boolean> {
    if (!this.currentUserId) {
      console.error('[SupabaseWorkoutService] No user logged in');
      return false;
    }

    try {
      const now = timestamp;

      // Check if we need a new set (30 seconds of inactivity since last rep)
      // lastActivityTime tracks when the last REP was recorded, not just any pose detection
      if (this.lastActivityTime > 0 && now - this.lastActivityTime > SET_BREAK_DURATION_MS) {
        // New set - increment set number and reset current set reps
        const timeSinceLastRep = Math.round((now - this.lastActivityTime) / 1000);
        this.currentSetNumber++;
        this.currentSetReps.clear();
        console.log(`[SupabaseWorkoutService] 🔄 New set detected (${timeSinceLastRep}s break) - Set ${this.currentSetNumber}`);
      }

      // Start a session if not already started
      // Note: This is a fallback - normally startWorkoutSession() should be called explicitly
      // when the record button is pressed
      if (!this.currentSession) {
        console.log('[SupabaseWorkoutService] ⚠️ No active session found in recordRep, creating one as fallback');
        const newSession = await this.startWorkoutSession();
        if (!newSession) {
          console.error('[SupabaseWorkoutService] Failed to create session in fallback');
          return false;
        }
      }

      if (!this.currentSession || !this.currentSession.id) {
        console.error('[SupabaseWorkoutService] ❌ No valid session available for recording');
        return false;
      }

      console.log('[SupabaseWorkoutService] Recording rep to session:', this.currentSession.id);

      // Get or create exercise
      const exercise = await this.getOrCreateExercise(exerciseId, exerciseName);
      if (!exercise) {
        console.error('[SupabaseWorkoutService] Failed to get/create exercise');
        return false;
      }

      // Update current set reps for this exercise
      const currentSetTotal = (this.currentSetReps.get(exerciseId) || 0) + value;
      this.currentSetReps.set(exerciseId, currentSetTotal);

      // Record the increment as a workout set
      const sessionId = this.currentSession.id;
      console.log(`[SupabaseWorkoutService] 📝 Recording ${exerciseName} - ${value} reps to session: ${sessionId} (Set ${this.currentSetNumber})`);
      
      const { data: workoutSet, error: setError } = await supabase
        .from('workout_sets')
        .insert({
          session_id: sessionId,
          exercise_id: exercise.id,
          rep_count: value, // Store the increment
          set_number: this.currentSetNumber, // Store the set number
        })
        .select()
        .single();

      if (setError) {
        console.error(`[SupabaseWorkoutService] ❌ Error recording set to session ${sessionId}:`, setError);
        throw setError;
      }

      console.log(`[SupabaseWorkoutService] ✅ Recorded: ${exerciseName} - ${value} reps (Set ${this.currentSetNumber}) to session ${sessionId}`);

      // Update user exercise stats
      await this.updateUserExerciseStats(exercise.id, value, currentSetTotal);

      // Update last activity time - this tracks when the last REP was recorded
      // This is used to detect 30-second breaks between sets
      const previousActivityTime = this.lastActivityTime;
      this.lastActivityTime = now;
      
      if (previousActivityTime > 0) {
        const timeSinceLastRep = Math.round((now - previousActivityTime) / 1000);
        if (timeSinceLastRep > 30) {
          console.log(`[SupabaseWorkoutService] ⏱️ Time since last rep: ${timeSinceLastRep}s`);
        }
      }

      return true;
    } catch (error) {
      console.error('[SupabaseWorkoutService] Error recording workout:', error);
      return false;
    }
  }

  /**
   * Reset current session (call when user starts a new workout)
   */
  resetSession(): void {
    if (this.currentSession) {
      console.log('[SupabaseWorkoutService] 🔄 Resetting session (clearing state) - old session ID:', this.currentSession.id);
    }
    this.currentSession = null;
    this.currentSetNumber = 1;
    this.lastActivityTime = 0;
    this.currentSetReps.clear();
    console.log('[SupabaseWorkoutService] ✅ Session state cleared');
  }

  /**
   * Get current session ID for debugging
   */
  getCurrentSessionId(): string | null {
    return this.currentSession?.id || null;
  }

  /**
   * Update last activity time (call when exercise is detected)
   */
  updateActivity(timestamp: number = Date.now()): void {
    this.lastActivityTime = timestamp;
  }

  private async getOrCreateExercise(slug: string, name: string): Promise<Exercise | null> {
    if (!slug || !name) {
      console.error('[SupabaseWorkoutService] Invalid exercise slug or name');
      return null;
    }

    try {
      // First, try to get existing exercise
      const { data: existingExercise, error: fetchError } = await supabase
        .from('exercises')
        .select('*')
        .eq('slug', slug)
        .single();

      if (existingExercise && !fetchError) {
        return existingExercise;
      }

      // Create new exercise if it doesn't exist
      const { data: newExercise, error } = await supabase
        .from('exercises')
        .insert({
          name,
          slug,
        })
        .select()
        .single();

      if (error) {
        // If it's a duplicate key error, try fetching again
        if (error.code === '23505') {
          const { data: retryExercise } = await supabase
            .from('exercises')
            .select('*')
            .eq('slug', slug)
            .single();
          return retryExercise || null;
        }
        throw error;
      }
      return newExercise;
    } catch (error) {
      console.error('[SupabaseWorkoutService] Error getting/creating exercise:', error);
      return null;
    }
  }

  private async updateUserExerciseStats(
    exerciseId: string,
    increment: number,
    currentSetTotal: number
  ): Promise<void> {
    if (!this.currentUserId) return;

    try {
      // Get current stats
      const { data: currentStats, error: statsError } = await supabase
        .from('user_exercise_stats')
        .select('*')
        .eq('user_id', this.currentUserId)
        .eq('exercise_id', exerciseId)
        .single();

      // Calculate today's total for this exercise
      // Get today's workouts and sum for this exercise
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const todayWorkouts = await this.getWorkoutsForDate(today);
      
      // Get exercise slug to filter workouts
      const { data: exerciseData } = await supabase
        .from('exercises')
        .select('slug')
        .eq('id', exerciseId)
        .single();
      
      const exerciseSlug = exerciseData?.slug || '';
      
      const todayTotal = todayWorkouts
        .filter(w => w.exerciseId === exerciseSlug)
        .reduce((sum, w) => sum + w.value, 0) + increment; // Add current increment

      if (currentStats && !statsError) {
        // Update existing stats
        const newTotalReps = (currentStats.total_reps || 0) + increment;
        const newBestSet = Math.max(currentStats.best_single_set || 0, currentSetTotal);
        const newBestDay = Math.max(currentStats.best_single_day || 0, todayTotal);

        await supabase
          .from('user_exercise_stats')
          .update({
            total_reps: newTotalReps,
            best_single_set: newBestSet,
            best_single_day: newBestDay,
            updated_at: new Date().toISOString(),
          })
          .eq('id', currentStats.id);
      } else {
        // Create new stats entry
        await supabase
          .from('user_exercise_stats')
          .insert({
            user_id: this.currentUserId,
            exercise_id: exerciseId,
            total_reps: increment,
            best_single_set: currentSetTotal,
            best_single_day: Math.max(increment, todayTotal),
          });
      }
    } catch (error: any) {
      // If stats don't exist (PGRST116), create them
      if (error?.code === 'PGRST116' || error?.message?.includes('No rows')) {
        try {
          await supabase
            .from('user_exercise_stats')
            .insert({
              user_id: this.currentUserId,
              exercise_id: exerciseId,
              total_reps: increment,
              best_single_set: currentSetTotal,
              best_single_day: increment,
            });
        } catch (insertError) {
          console.error('[SupabaseWorkoutService] Error creating stats:', insertError);
        }
      } else {
        console.error('[SupabaseWorkoutService] Error updating stats:', error);
      }
    }
  }

  async getWorkoutsForDate(date: Date): Promise<WorkoutRecord[]> {
    if (!this.currentUserId) {
      console.error('[SupabaseWorkoutService] No user logged in');
      return [];
    }

    try {
      const startOfDay = new Date(date);
      startOfDay.setHours(0, 0, 0, 0);

      const endOfDay = new Date(date);
      endOfDay.setHours(23, 59, 59, 999);

      const { data: workoutSets, error } = await supabase
        .from('workout_sets')
        .select(`
          id,
          rep_count,
          recorded_at,
          session_id,
          set_number,
          exercises:exercise_id (
            id,
            name,
            slug
          ),
          workout_sessions!inner (
            id,
            user_id,
            started_at,
            completed_at
          )
        `)
        .eq('workout_sessions.user_id', this.currentUserId)
        .gte('recorded_at', startOfDay.toISOString())
        .lte('recorded_at', endOfDay.toISOString())
        .order('recorded_at', { ascending: true });

      if (error) throw error;

      // Get unique sessions with their start/end times
      const sessionMap = new Map<string, { startTime: number; endTime: number | null }>();
      (workoutSets || []).forEach((set: any) => {
        const sessionId = set.workout_sessions.id;
        if (!sessionMap.has(sessionId)) {
          const startTime = new Date(set.workout_sessions.started_at).getTime();
          const endTime = set.workout_sessions.completed_at 
            ? new Date(set.workout_sessions.completed_at).getTime() 
            : null;
          sessionMap.set(sessionId, { startTime, endTime });
        }
      });

      // Transform to WorkoutRecord format
      // Use set_number from database if available, otherwise fall back to calculated set number
      const records: WorkoutRecord[] = (workoutSets || []).map((set: any) => {
        const exerciseSlug = set.exercises?.slug || 'unknown';
        // Use stored set_number if available, otherwise default to 1
        const setNumber = set.set_number || 1;
        
        const sessionInfo = sessionMap.get(set.session_id);

        return {
          id: set.id,
          exerciseId: exerciseSlug,
          exerciseName: set.exercises?.name || 'Unknown',
          value: set.rep_count,
          timestamp: new Date(set.recorded_at).getTime(),
          setNumber: setNumber,
          sessionId: set.session_id,
          sessionStartTime: sessionInfo?.startTime,
          sessionEndTime: sessionInfo?.endTime || undefined,
        };
      });

      return records;
    } catch (error) {
      console.error('[SupabaseWorkoutService] Error getting workouts:', error);
      return [];
    }
  }

  async getUserStats(): Promise<UserExerciseStats[]> {
    if (!this.currentUserId) {
      console.error('[SupabaseWorkoutService] No user logged in');
      return [];
    }

    try {
      const { data, error } = await supabase
        .from('user_exercise_stats')
        .select(`
          *,
          exercises:exercise_id (
            name,
            slug
          )
        `)
        .eq('user_id', this.currentUserId);

      if (error) throw error;
      return data || [];
    } catch (error) {
      console.error('[SupabaseWorkoutService] Error getting user stats:', error);
      return [];
    }
  }

  /**
   * Get achievements in the format expected by ProfileScreen
   */
  async getAchievements(): Promise<Array<{
    exerciseId: string;
    exerciseName: string;
    runningTotal: number;
    oneSetMax: number;
    singleDayMax: number;
    lastUpdated: number;
  }>> {
    if (!this.currentUserId) {
      return [];
    }

    try {
      const stats = await this.getUserStats();
      return stats.map((stat: any) => ({
        exerciseId: stat.exercises?.slug || '',
        exerciseName: stat.exercises?.name || 'Unknown',
        runningTotal: stat.total_reps || 0,
        oneSetMax: stat.best_single_set || 0,
        singleDayMax: stat.best_single_day || 0,
        lastUpdated: new Date(stat.updated_at || stat.created_at || Date.now()).getTime(),
      }));
    } catch (error) {
      console.error('[SupabaseWorkoutService] Error getting achievements:', error);
      return [];
    }
  }

  /**
   * Get daily streak (consecutive days with daily challenge completed)
   */
  async getDailyStreak(): Promise<{ count: number; isFrozen: boolean; lastStreakCount: number }> {
    if (!this.currentUserId) {
      return { count: 0, isFrozen: false, lastStreakCount: 0 };
    }

    try {
      // Get all daily challenge completions for this user
      const { data: completions, error } = await supabase
        .from('daily_challenge_completions')
        .select('completion_date')
        .eq('user_id', this.currentUserId)
        .order('completion_date', { ascending: false });

      if (error) throw error;
      if (!completions || completions.length === 0) {
        return { count: 0, isFrozen: false, lastStreakCount: 0 };
      }

      // Get unique dates (already unique due to UNIQUE constraint, but sort for safety)
      const completionDates = Array.from(
        new Set(completions.map(c => c.completion_date))
      ).sort().reverse();

      if (completionDates.length === 0) {
        return { count: 0, isFrozen: false, lastStreakCount: 0 };
      }

      // Check if today has a completion
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const todayString = today.toISOString().split('T')[0];
      const todayHasCompletion = completionDates.includes(todayString);

      // Check if yesterday has a completion
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      yesterday.setHours(0, 0, 0, 0);
      const yesterdayString = yesterday.toISOString().split('T')[0];
      const yesterdayHasCompletion = completionDates.includes(yesterdayString);

      // Calculate current active streak (consecutive days from today or yesterday)
      let activeStreak = 0;
      let currentDate = new Date();
      currentDate.setHours(0, 0, 0, 0);

      if (!todayHasCompletion) {
        currentDate.setDate(currentDate.getDate() - 1);
      }

      // Count consecutive days backwards from today/yesterday
      while (true) {
        const dateString = currentDate.toISOString().split('T')[0];
        if (completionDates.includes(dateString)) {
          activeStreak++;
          currentDate.setDate(currentDate.getDate() - 1);
        } else {
          break;
        }
      }

      // Calculate last streak count (the count before it was frozen/broken)
      // This is the same as activeStreak when active, or the broken streak when inactive
      let lastStreakCount = activeStreak;

      // If no active streak, find the most recent broken streak
      if (activeStreak === 0) {
        // Find the most recent streak that was broken
        // Look for the most recent completion and count backwards from there
        if (completionDates.length > 0) {
          const mostRecentDate = new Date(completionDates[0]);
          mostRecentDate.setHours(0, 0, 0, 0);
          let checkDate = new Date(mostRecentDate);
          let brokenStreak = 0;

          while (true) {
            const dateString = checkDate.toISOString().split('T')[0];
            if (completionDates.includes(dateString)) {
              brokenStreak++;
              checkDate.setDate(checkDate.getDate() - 1);
            } else {
              break;
            }
          }
          lastStreakCount = brokenStreak;
        }
      }

      // Determine if streak is frozen
      // Frozen if: 
      // 1. Yesterday was completed, today is not completed (recently broken)
      // OR
      // 2. No active streak but there was a previous streak (broken streak)
      const isFrozen = (!todayHasCompletion && yesterdayHasCompletion && activeStreak > 0) ||
                      (activeStreak === 0 && lastStreakCount > 0);

      return {
        count: activeStreak,
        isFrozen,
        lastStreakCount: isFrozen ? lastStreakCount : (activeStreak > 0 ? activeStreak : lastStreakCount),
      };
    } catch (error) {
      console.error('[SupabaseWorkoutService] Error calculating streak:', error);
      return { count: 0, isFrozen: false, lastStreakCount: 0 };
    }
  }

  /**
   * Get total workout count for current user
   */
  async getWorkoutCount(): Promise<number> {
    if (!this.currentUserId) {
      return 0;
    }

    try {
      const { count, error } = await supabase
        .from('workout_sessions')
        .select('*', { count: 'exact', head: true })
        .eq('user_id', this.currentUserId)
        .not('completed_at', 'is', null);

      if (error) {
        console.error('[SupabaseWorkoutService] Error getting workout count:', error);
        return 0;
      }

      return count || 0;
    } catch (error) {
      console.error('[SupabaseWorkoutService] Error getting workout count:', error);
      return 0;
    }
  }

  /**
   * Check if today's daily challenge is completed
   */
  async isTodayChallengeCompleted(): Promise<boolean> {
    if (!this.currentUserId) {
      return false;
    }

    try {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const todayString = today.toISOString().split('T')[0];

      const { data: completion, error } = await supabase
        .from('daily_challenge_completions')
        .select('id')
        .eq('user_id', this.currentUserId)
        .eq('completion_date', todayString)
        .maybeSingle();

      if (error) {
        console.error('[SupabaseWorkoutService] Error checking today completion:', error);
        return false;
      }

      return completion !== null;
    } catch (error) {
      console.error('[SupabaseWorkoutService] Error checking today completion:', error);
      return false;
    }
  }

  /**
   * Get longest streak ever achieved
   */
  async getLongestStreak(): Promise<number> {
    if (!this.currentUserId) {
      return 0;
    }

    try {
      // Get all workout sessions for this user
      const { data: sessions, error } = await supabase
        .from('workout_sessions')
        .select('started_at')
        .eq('user_id', this.currentUserId)
        .order('started_at', { ascending: true });

      if (error) throw error;
      if (!sessions || sessions.length === 0) return 0;

      // Get unique dates, sorted ascending
      const workoutDates = Array.from(
        new Set(
          sessions.map(s => {
            const date = new Date(s.started_at);
            date.setHours(0, 0, 0, 0);
            return date.toISOString().split('T')[0];
          })
        )
      ).sort();

      if (workoutDates.length === 0) return 0;

      let longestStreak = 0;
      let currentStreak = 0;
      let previousDate: Date | null = null;

      for (const dateString of workoutDates) {
        const currentDate = new Date(dateString + 'T00:00:00');

        if (previousDate === null) {
          currentStreak = 1;
        } else {
          const daysDiff = Math.floor(
            (currentDate.getTime() - previousDate.getTime()) / (1000 * 60 * 60 * 24)
          );

          if (daysDiff === 1) {
            currentStreak++;
          } else {
            longestStreak = Math.max(longestStreak, currentStreak);
            currentStreak = 1;
          }
        }

        previousDate = currentDate;
      }

      longestStreak = Math.max(longestStreak, currentStreak);
      return longestStreak;
    } catch (error) {
      console.error('[SupabaseWorkoutService] Error calculating longest streak:', error);
      return 0;
    }
  }

  async getTodayProgress(): Promise<{ completed: number; target: number }> {
    if (!this.currentUserId) {
      return { completed: 0, target: 0 };
    }

    try {
      const today = new Date();
      const workouts = await this.getWorkoutsForDate(today);
      const totalReps = workouts.reduce((sum, w) => sum + w.value, 0);

      // Get daily challenge settings
      const { data: challengeSettings } = await supabase
        .from('daily_challenge_settings')
        .select('target_reps')
        .eq('user_id', this.currentUserId);

      const totalTarget = (challengeSettings || []).reduce(
        (sum, setting) => sum + setting.target_reps,
        0
      );

      return {
        completed: totalReps,
        target: totalTarget || 100, // Default target if none set
      };
    } catch (error) {
      console.error('[SupabaseWorkoutService] Error getting today progress:', error);
      return { completed: 0, target: 100 };
    }
  }

  /**
   * Check all active challenges for completion
   */
  private async checkChallengeCompletions(): Promise<void> {
    if (!this.currentUserId) return;

    try {
      // Import socialService to check completions
      const { socialService } = await import('./SocialService');
      
      // Get all active challenges for user
      const activeChallenges = await socialService.getActiveChallenges();
      
      // Check each challenge for completion
      for (const challenge of activeChallenges) {
        await socialService.checkChallengeCompletion(challenge.id);
      }
    } catch (error) {
      console.error('[SupabaseWorkoutService] Error checking challenge completions:', error);
    }
  }

  /**
   * Check if daily challenge is completed and mark it if so
   * Returns true if the challenge was just completed (for splash screen trigger)
   */
  async checkAndMarkDailyChallengeCompletion(): Promise<boolean> {
    if (!this.currentUserId) {
      return false;
    }

    try {
      const { dailyChallengeService } = await import('./DailyChallengeService');
      await dailyChallengeService.initialize();

      // Check if already completed today
      const alreadyCompleted = await this.isTodayChallengeCompleted();
      if (alreadyCompleted) {
        console.log('[SupabaseWorkoutService] Daily challenge already completed today');
        return false; // Already completed earlier
      }

      // Check actual completion status
      const completionStatus = await dailyChallengeService.checkDailyChallengeCompletion();
      console.log('[SupabaseWorkoutService] Daily challenge completion status:', completionStatus);
      
      if (completionStatus.completed) {
        // Mark as completed
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const marked = await dailyChallengeService.markDailyChallengeCompleted(today);
        
        if (marked) {
          console.log('[SupabaseWorkoutService] ✅ Daily challenge completed and marked!');
          // Add a small delay to ensure database commit
          await new Promise<void>(resolve => setTimeout(() => resolve(), 200));
          return true; // Just completed now
        } else {
          console.log('[SupabaseWorkoutService] ⚠️ Failed to mark daily challenge as completed');
        }
      } else {
        console.log('[SupabaseWorkoutService] Daily challenge not yet completed:', {
          squatCompleted: completionStatus.squatCompleted,
          pushupCompleted: completionStatus.pushupCompleted,
          squatReps: completionStatus.squatReps,
          pushupReps: completionStatus.pushupReps,
          squatTarget: completionStatus.squatTarget,
          pushupTarget: completionStatus.pushupTarget,
        });
      }

      return false;
    } catch (error) {
      console.error('[SupabaseWorkoutService] Error checking daily challenge completion:', error);
      return false;
    }
  }

  /**
   * Get all dates where workouts were performed within a date range
   * Returns array of date strings in format 'YYYY-MM-DD'
   */
  async getWorkoutDates(startDate: Date, endDate: Date): Promise<string[]> {
    if (!this.currentUserId) {
      console.error('[SupabaseWorkoutService] No user logged in');
      return [];
    }

    try {
      const startString = startDate.toISOString().split('T')[0];
      const endString = endDate.toISOString().split('T')[0];

      // Get all workout sessions within the date range
      const { data: sessions, error } = await supabase
        .from('workout_sessions')
        .select('started_at')
        .eq('user_id', this.currentUserId)
        .gte('started_at', `${startString}T00:00:00.000Z`)
        .lte('started_at', `${endString}T23:59:59.999Z`)
        .order('started_at', { ascending: true });

      if (error) {
        console.error('[SupabaseWorkoutService] Error getting workout dates:', error);
        return [];
      }

      // Extract unique dates from sessions
      const workoutDates = Array.from(
        new Set(
          (sessions || []).map(s => {
            const date = new Date(s.started_at);
            date.setHours(0, 0, 0, 0);
            return date.toISOString().split('T')[0];
          })
        )
      );

      return workoutDates;
    } catch (error) {
      console.error('[SupabaseWorkoutService] Error getting workout dates:', error);
      return [];
    }
  }
}

export const supabaseWorkoutService = new SupabaseWorkoutService();