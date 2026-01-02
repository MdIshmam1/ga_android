import { supabase } from './supabase';
import { UserAchievement, UserExerciseStats } from '../types/supabase';
import { notificationService } from './NotificationService';
import { notificationPreferencesService } from './NotificationPreferencesService';

export interface AchievementResult {
  type: 'single_set_max' | 'daily_max' | 'longest_streak' | 'challenge_win';
  exerciseId?: string;
  exerciseName?: string;
  previousValue: number | null;
  newValue: number;
}

export interface SessionAchievementData {
  exerciseId: string;
  exerciseName: string;
  maxRepsInSession: number; // Best single set in this session
  totalRepsInSession: number; // Total reps for this exercise in session
}

class AchievementService {
  private currentUserId: string | null = null;
  private pendingAchievements: AchievementResult[] = [];

  async initialize(userId?: string) {
    if (userId) {
      this.currentUserId = userId;
      return;
    }

    try {
      const { data: { user } } = await supabase.auth.getUser();
      this.currentUserId = user?.id || null;
    } catch (error) {
      console.error('[AchievementService] Error initializing:', error);
      this.currentUserId = null;
    }
  }

  /**
   * Check for new records after a workout session ends
   * Returns array of achievements detected
   */
  async checkAndRecordNewRecords(
    sessionData: SessionAchievementData[]
  ): Promise<AchievementResult[]> {
    if (!this.currentUserId) {
      await this.initialize();
    }

    if (!this.currentUserId) {
      console.error('[AchievementService] No user logged in');
      return [];
    }

    const achievements: AchievementResult[] = [];

    for (const exercise of sessionData) {
      // Check for single set max
      const singleSetRecord = await this.detectSingleSetRecord(
        exercise.exerciseId,
        exercise.maxRepsInSession,
        exercise.exerciseName
      );
      if (singleSetRecord) {
        achievements.push(singleSetRecord);
      }

      // Check for daily max (total reps today)
      const dailyMaxRecord = await this.detectDailyMaxRecord(
        exercise.exerciseId,
        exercise.exerciseName
      );
      if (dailyMaxRecord) {
        achievements.push(dailyMaxRecord);
      }
    }

    // Store pending achievements for celebration modal
    this.pendingAchievements = [...this.pendingAchievements, ...achievements];

    return achievements;
  }

  /**
   * Detect if a single set beats the user's record
   */
  async detectSingleSetRecord(
    exerciseId: string,
    repsInSet: number,
    exerciseName: string
  ): Promise<AchievementResult | null> {
    if (!this.currentUserId) return null;

    try {
      // Get current best single set
      const { data: stats } = await supabase
        .from('user_exercise_stats')
        .select('best_single_set')
        .eq('user_id', this.currentUserId)
        .eq('exercise_id', exerciseId)
        .maybeSingle();

      const currentBest = stats?.best_single_set || 0;

      // Check if this set beats the record
      if (repsInSet > currentBest) {
        // Record the achievement
        await this.recordAchievement(
          'single_set_max',
          exerciseId,
          currentBest || null,
          repsInSet,
          { exercise_name: exerciseName }
        );

        return {
          type: 'single_set_max',
          exerciseId,
          exerciseName,
          previousValue: currentBest || null,
          newValue: repsInSet,
        };
      }

      return null;
    } catch (error) {
      console.error('[AchievementService] Error detecting single set record:', error);
      return null;
    }
  }

  /**
   * Detect if today's total beats the user's daily max record
   */
  async detectDailyMaxRecord(
    exerciseId: string,
    exerciseName: string
  ): Promise<AchievementResult | null> {
    if (!this.currentUserId) return null;

    try {
      // Get today's total reps for this exercise
      const { formatLocalDate } = await import('../utils/dateUtils');
      const today = formatLocalDate(new Date());
      const { data: todaySets } = await supabase
        .from('workout_sets')
        .select('rep_count, session_id')
        .eq('exercise_id', exerciseId)
        .gte('recorded_at', `${today}T00:00:00`)
        .lte('recorded_at', `${today}T23:59:59`);

      // Get session IDs for today's sets and filter by user
      if (!todaySets || todaySets.length === 0) return null;

      const sessionIds = [...new Set(todaySets.map(s => s.session_id))];
      const { data: sessions } = await supabase
        .from('workout_sessions')
        .select('id')
        .eq('user_id', this.currentUserId)
        .in('id', sessionIds);

      if (!sessions || sessions.length === 0) return null;

      const userSessionIds = new Set(sessions.map(s => s.id));
      const todayTotal = todaySets
        .filter(s => userSessionIds.has(s.session_id))
        .reduce((sum, set) => sum + set.rep_count, 0);

      // Get current best daily max
      const { data: stats } = await supabase
        .from('user_exercise_stats')
        .select('best_single_day')
        .eq('user_id', this.currentUserId)
        .eq('exercise_id', exerciseId)
        .maybeSingle();

      const currentBest = stats?.best_single_day || 0;

      // Check if today beats the record
      if (todayTotal > currentBest) {
        // Record the achievement
        await this.recordAchievement(
          'daily_max',
          exerciseId,
          currentBest || null,
          todayTotal,
          { exercise_name: exerciseName }
        );

        return {
          type: 'daily_max',
          exerciseId,
          exerciseName,
          previousValue: currentBest || null,
          newValue: todayTotal,
        };
      }

      return null;
    } catch (error) {
      console.error('[AchievementService] Error detecting daily max record:', error);
      return null;
    }
  }

  /**
   * Detect if current streak beats the longest streak record
   */
  async detectStreakRecord(currentStreak: number): Promise<AchievementResult | null> {
    if (!this.currentUserId) {
      await this.initialize();
    }

    if (!this.currentUserId) return null;

    try {
      // Get current longest streak
      const { data: streakData } = await supabase
        .from('user_streaks')
        .select('longest_streak')
        .eq('user_id', this.currentUserId)
        .maybeSingle();

      const previousLongest = streakData?.longest_streak || 0;

      // Check if current streak beats the record
      if (currentStreak > previousLongest) {
        // Record the achievement
        await this.recordAchievement(
          'longest_streak',
          null,
          previousLongest || null,
          currentStreak,
          {}
        );

        // Store for celebration modal
        const achievement: AchievementResult = {
          type: 'longest_streak',
          previousValue: previousLongest || null,
          newValue: currentStreak,
        };
        this.pendingAchievements.push(achievement);

        return achievement;
      }

      return null;
    } catch (error) {
      console.error('[AchievementService] Error detecting streak record:', error);
      return null;
    }
  }

  /**
   * Record a challenge win achievement
   */
  async recordChallengeWin(
    challengeId: string,
    opponentId: string | null,
    opponentName: string | null
  ): Promise<AchievementResult | null> {
    if (!this.currentUserId) {
      await this.initialize();
    }

    if (!this.currentUserId) return null;

    try {
      // Get current win count
      const { data: stats } = await supabase
        .from('user_challenge_stats')
        .select('wins')
        .eq('user_id', this.currentUserId)
        .maybeSingle();

      const previousWins = stats?.wins || 0;
      const newWins = previousWins + 1;

      // Record the achievement
      await this.recordAchievement(
        'challenge_win',
        null,
        previousWins,
        newWins,
        {
          challenge_id: challengeId,
          opponent_id: opponentId,
          opponent_name: opponentName,
        }
      );

      const achievement: AchievementResult = {
        type: 'challenge_win',
        previousValue: previousWins,
        newValue: newWins,
      };
      this.pendingAchievements.push(achievement);

      return achievement;
    } catch (error) {
      console.error('[AchievementService] Error recording challenge win:', error);
      return null;
    }
  }

  /**
   * Record an achievement to the database and create notification
   */
  private async recordAchievement(
    type: UserAchievement['achievement_type'],
    exerciseId: string | null,
    previousValue: number | null,
    newValue: number,
    context: Record<string, any>
  ): Promise<void> {
    if (!this.currentUserId) return;

    try {
      // Check if user wants achievement notifications
      const shouldNotify = await notificationPreferencesService.shouldNotify(
        type === 'challenge_win' ? 'social_challenge_win' : 'new_personal_record'
      );

      // Insert achievement record
      const { error } = await supabase
        .from('user_achievements')
        .insert({
          user_id: this.currentUserId,
          exercise_id: exerciseId,
          achievement_type: type,
          previous_value: previousValue,
          new_value: newValue,
          context,
        });

      if (error) throw error;

      // Create notification if enabled
      if (shouldNotify) {
        await this.createAchievementNotification(type, context, previousValue, newValue);
      }
    } catch (error) {
      console.error('[AchievementService] Error recording achievement:', error);
    }
  }

  /**
   * Create notification for achievement
   */
  private async createAchievementNotification(
    type: UserAchievement['achievement_type'],
    context: Record<string, any>,
    previousValue: number | null,
    newValue: number
  ): Promise<void> {
    if (!this.currentUserId) return;

    let title: string;
    let message: string;
    let notificationType: 'new_personal_record' | 'new_streak_record' | 'social_challenge_win';

    switch (type) {
      case 'single_set_max':
        title = '🏆 New Personal Record!';
        message = `You did ${newValue} ${context.exercise_name || 'reps'} in a single set!${
          previousValue ? ` Previous best: ${previousValue}` : ''
        }`;
        notificationType = 'new_personal_record';
        break;

      case 'daily_max':
        title = '🔥 New Daily Record!';
        message = `You did ${newValue} ${context.exercise_name || 'reps'} today!${
          previousValue ? ` Previous best: ${previousValue}` : ''
        }`;
        notificationType = 'new_personal_record';
        break;

      case 'longest_streak':
        title = '🎯 New Streak Record!';
        message = `Your ${newValue} day streak is your new personal best!${
          previousValue ? ` Previous: ${previousValue} days` : ''
        }`;
        notificationType = 'new_streak_record';
        break;

      case 'challenge_win':
        title = '🏅 Challenge Won!';
        message = context.opponent_name
          ? `You beat ${context.opponent_name}! Total wins: ${newValue}`
          : `You won a challenge! Total wins: ${newValue}`;
        notificationType = 'social_challenge_win';
        break;

      default:
        return;
    }

    await notificationService.createNotification(
      this.currentUserId,
      notificationType,
      title,
      message,
      {
        achievement_type: type,
        exercise_name: context.exercise_name,
        previous_value: previousValue,
        new_value: newValue,
        ...context,
      }
    );
  }

  /**
   * Get pending achievements for celebration modal
   */
  getPendingAchievements(): AchievementResult[] {
    return [...this.pendingAchievements];
  }

  /**
   * Clear pending achievements after showing celebration
   */
  clearPendingAchievements(): void {
    this.pendingAchievements = [];
  }

  /**
   * Get user's achievement history
   */
  async getAchievementHistory(
    limit: number = 50
  ): Promise<UserAchievement[]> {
    if (!this.currentUserId) {
      await this.initialize();
    }

    if (!this.currentUserId) return [];

    try {
      const { data: achievements, error } = await supabase
        .from('user_achievements')
        .select('*')
        .eq('user_id', this.currentUserId)
        .order('achieved_at', { ascending: false })
        .limit(limit);

      if (error) throw error;

      return achievements || [];
    } catch (error) {
      console.error('[AchievementService] Error getting achievement history:', error);
      return [];
    }
  }

  /**
   * Get user's best records summary
   */
  async getBestRecords(): Promise<{
    singleSetMax: { exerciseId: string; exerciseName: string; value: number }[];
    dailyMax: { exerciseId: string; exerciseName: string; value: number }[];
    longestStreak: number;
    totalChallengeWins: number;
  }> {
    if (!this.currentUserId) {
      await this.initialize();
    }

    if (!this.currentUserId) {
      return {
        singleSetMax: [],
        dailyMax: [],
        longestStreak: 0,
        totalChallengeWins: 0,
      };
    }

    try {
      // Get exercise stats
      const { data: exerciseStats } = await supabase
        .from('user_exercise_stats')
        .select(`
          exercise_id,
          best_single_set,
          best_single_day,
          exercises (name)
        `)
        .eq('user_id', this.currentUserId);

      // Get streak data
      const { data: streakData } = await supabase
        .from('user_streaks')
        .select('longest_streak')
        .eq('user_id', this.currentUserId)
        .maybeSingle();

      // Get challenge wins
      const { data: challengeStats } = await supabase
        .from('user_challenge_stats')
        .select('wins')
        .eq('user_id', this.currentUserId)
        .maybeSingle();

      const singleSetMax: { exerciseId: string; exerciseName: string; value: number }[] = [];
      const dailyMax: { exerciseId: string; exerciseName: string; value: number }[] = [];

      if (exerciseStats) {
        for (const stat of exerciseStats) {
          const exerciseName = (stat as any).exercises?.name || 'Unknown';
          
          if (stat.best_single_set > 0) {
            singleSetMax.push({
              exerciseId: stat.exercise_id,
              exerciseName,
              value: stat.best_single_set,
            });
          }
          
          if (stat.best_single_day > 0) {
            dailyMax.push({
              exerciseId: stat.exercise_id,
              exerciseName,
              value: stat.best_single_day,
            });
          }
        }
      }

      return {
        singleSetMax,
        dailyMax,
        longestStreak: streakData?.longest_streak || 0,
        totalChallengeWins: challengeStats?.wins || 0,
      };
    } catch (error) {
      console.error('[AchievementService] Error getting best records:', error);
      return {
        singleSetMax: [],
        dailyMax: [],
        longestStreak: 0,
        totalChallengeWins: 0,
      };
    }
  }
}

export const achievementService = new AchievementService();

