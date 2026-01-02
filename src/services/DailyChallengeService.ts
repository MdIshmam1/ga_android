import { supabase } from './supabase';
import { notificationService } from './NotificationService';
import { achievementService } from './AchievementService';
import { pushNotificationService } from './PushNotificationService';

export interface DailyChallenge {
  squatReps: number | null;
  pushupReps: number | null;
  lastUpdated: number; // timestamp
}

class DailyChallengeService {
  private currentUserId: string | null = null;

  async initialize() {
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      this.currentUserId = user.id;
    }
  }

  async getDailyChallenge(): Promise<DailyChallenge | null> {
    if (!this.currentUserId) {
      await this.initialize();
    }
    if (!this.currentUserId) return null;

    try {
      // Get exercise IDs
      const { data: exercises } = await supabase
        .from('exercises')
        .select('id, slug')
        .in('slug', ['squat', 'pushup']);

      if (!exercises || exercises.length === 0) {
        return null;
      }

      const squatExercise = exercises.find(e => e.slug === 'squat');
      const pushupExercise = exercises.find(e => e.slug === 'pushup');

      // Get daily challenge settings for user
      const { data: settings } = await supabase
        .from('daily_challenge_settings')
        .select('*')
        .eq('user_id', this.currentUserId)
        .in('exercise_id', exercises.map(e => e.id));

      if (!settings || settings.length === 0) {
        return null;
      }

      const squatSetting = settings.find(s => s.exercise_id === squatExercise?.id);
      const pushupSetting = settings.find(s => s.exercise_id === pushupExercise?.id);

      return {
        squatReps: squatSetting?.target_reps || null,
        pushupReps: pushupSetting?.target_reps || null,
        lastUpdated: Date.now(),
      };
    } catch (error) {
      console.error('[DailyChallengeService] Error getting daily challenge:', error);
      return null;
    }
  }

  async setDailyChallenge(challenge: DailyChallenge): Promise<void> {
    if (!this.currentUserId) {
      await this.initialize();
    }
    if (!this.currentUserId) {
      throw new Error('No user logged in');
    }

    try {
      // Get exercise IDs
      const { data: exercises } = await supabase
        .from('exercises')
        .select('id, slug')
        .in('slug', ['squat', 'pushup']);

      if (!exercises || exercises.length === 0) {
        throw new Error('Exercises not found');
      }

      const squatExercise = exercises.find(e => e.slug === 'squat');
      const pushupExercise = exercises.find(e => e.slug === 'pushup');

      // Delete existing settings
      await supabase
        .from('daily_challenge_settings')
        .delete()
        .eq('user_id', this.currentUserId)
        .in('exercise_id', exercises.map(e => e.id));

      // Insert new settings
      const newSettings: Array<{ user_id: string; exercise_id: string; target_reps: number }> = [];

      if (challenge.squatReps !== null && squatExercise) {
        newSettings.push({
          user_id: this.currentUserId,
          exercise_id: squatExercise.id,
          target_reps: challenge.squatReps,
        });
      }

      if (challenge.pushupReps !== null && pushupExercise) {
        newSettings.push({
          user_id: this.currentUserId,
          exercise_id: pushupExercise.id,
          target_reps: challenge.pushupReps,
        });
      }

      if (newSettings.length > 0) {
        const { error } = await supabase
          .from('daily_challenge_settings')
          .insert(newSettings);

        if (error) throw error;
      }
    } catch (error) {
      console.error('[DailyChallengeService] Error setting daily challenge:', error);
      throw error;
    }
  }

  async updateDailyChallenge(updates: Partial<DailyChallenge>): Promise<void> {
    try {
      const current = await this.getDailyChallenge();
      const updated: DailyChallenge = {
        squatReps: updates.squatReps !== undefined ? updates.squatReps : current?.squatReps ?? null,
        pushupReps: updates.pushupReps !== undefined ? updates.pushupReps : current?.pushupReps ?? null,
        lastUpdated: Date.now(),
      };
      await this.setDailyChallenge(updated);
    } catch (error) {
      console.error('[DailyChallengeService] Error updating daily challenge:', error);
      throw error;
    }
  }

  async clearDailyChallenge(): Promise<void> {
    if (!this.currentUserId) {
      await this.initialize();
    }
    if (!this.currentUserId) {
      throw new Error('No user logged in');
    }

    try {
      // Get exercise IDs
      const { data: exercises } = await supabase
        .from('exercises')
        .select('id, slug')
        .in('slug', ['squat', 'pushup']);

      if (!exercises || exercises.length === 0) {
        return;
      }

      // Delete all daily challenge settings for user
      await supabase
        .from('daily_challenge_settings')
        .delete()
        .eq('user_id', this.currentUserId)
        .in('exercise_id', exercises.map(e => e.id));
    } catch (error) {
      console.error('[DailyChallengeService] Error clearing daily challenge:', error);
      throw error;
    }
  }

  // Check if daily challenge is completed for today
  async isChallengeCompletedToday(): Promise<{ completed: boolean; squatCompleted: boolean; pushupCompleted: boolean }> {
    if (!this.currentUserId) {
      await this.initialize();
    }
    if (!this.currentUserId) {
      return { completed: false, squatCompleted: false, pushupCompleted: false };
    }

    try {
      const challenge = await this.getDailyChallenge();
      if (!challenge) {
        return { completed: false, squatCompleted: false, pushupCompleted: false };
      }

      // Check if today is already marked as completed
      const { formatLocalDate } = await import('../utils/dateUtils');
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const todayString = formatLocalDate(today);

      const { data: existingCompletion } = await supabase
        .from('daily_challenge_completions')
        .select('id')
        .eq('user_id', this.currentUserId)
        .eq('completion_date', todayString)
        .maybeSingle();

      if (existingCompletion) {
        // Already marked as completed
        return { completed: true, squatCompleted: true, pushupCompleted: true };
      }

      // Check actual completion by comparing reps
      const { supabaseWorkoutService } = await import('./SupabaseWorkoutService');
      await supabaseWorkoutService.initialize();
      
      const todayWorkouts = await supabaseWorkoutService.getWorkoutsForDate(today);
      
      // Get exercise IDs
      const { data: exercises } = await supabase
        .from('exercises')
        .select('id, slug')
        .in('slug', ['squat', 'pushup']);

      if (!exercises || exercises.length === 0) {
        return { completed: false, squatCompleted: false, pushupCompleted: false };
      }

      const squatExercise = exercises.find(e => e.slug === 'squat');
      const pushupExercise = exercises.find(e => e.slug === 'pushup');

      // Calculate reps for each exercise
      const squatReps = todayWorkouts
        .filter(w => w.exerciseId === 'squat')
        .reduce((sum, w) => sum + w.value, 0);
      
      const pushupReps = todayWorkouts
        .filter(w => w.exerciseId === 'pushup')
        .reduce((sum, w) => sum + w.value, 0);

      const squatCompleted = challenge.squatReps === null || squatReps >= challenge.squatReps;
      const pushupCompleted = challenge.pushupReps === null || pushupReps >= challenge.pushupReps;

      // Both must be completed if both are set
      const completed = (challenge.squatReps === null || squatCompleted) && 
                        (challenge.pushupReps === null || pushupCompleted);

      return { completed, squatCompleted, pushupCompleted };
    } catch (error) {
      console.error('[DailyChallengeService] Error checking challenge completion:', error);
      return { completed: false, squatCompleted: false, pushupCompleted: false };
    }
  }

  /**
   * Check if daily challenge is completed and return detailed status
   */
  async checkDailyChallengeCompletion(): Promise<{ 
    completed: boolean; 
    squatCompleted: boolean; 
    pushupCompleted: boolean;
    squatReps: number;
    pushupReps: number;
    squatTarget: number | null;
    pushupTarget: number | null;
  }> {
    if (!this.currentUserId) {
      await this.initialize();
    }
    if (!this.currentUserId) {
      return { 
        completed: false, 
        squatCompleted: false, 
        pushupCompleted: false,
        squatReps: 0,
        pushupReps: 0,
        squatTarget: null,
        pushupTarget: null,
      };
    }

    try {
      const challenge = await this.getDailyChallenge();
      if (!challenge) {
        return { 
          completed: false, 
          squatCompleted: false, 
          pushupCompleted: false,
          squatReps: 0,
          pushupReps: 0,
          squatTarget: null,
          pushupTarget: null,
        };
      }

      // Get today's workout data
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      
      const { supabaseWorkoutService } = await import('./SupabaseWorkoutService');
      await supabaseWorkoutService.initialize();
      const todayWorkouts = await supabaseWorkoutService.getWorkoutsForDate(today);

      // Calculate reps for each exercise
      const squatReps = todayWorkouts
        .filter(w => w.exerciseId === 'squat')
        .reduce((sum, w) => sum + w.value, 0);
      
      const pushupReps = todayWorkouts
        .filter(w => w.exerciseId === 'pushup')
        .reduce((sum, w) => sum + w.value, 0);

      const squatCompleted = challenge.squatReps === null || squatReps >= challenge.squatReps;
      const pushupCompleted = challenge.pushupReps === null || pushupReps >= challenge.pushupReps;

      // Both must be completed if both are set
      const completed = (challenge.squatReps === null || squatCompleted) && 
                        (challenge.pushupReps === null || pushupCompleted);

      return {
        completed,
        squatCompleted,
        pushupCompleted,
        squatReps,
        pushupReps,
        squatTarget: challenge.squatReps,
        pushupTarget: challenge.pushupReps,
      };
    } catch (error) {
      console.error('[DailyChallengeService] Error checking daily challenge completion:', error);
      return { 
        completed: false, 
        squatCompleted: false, 
        pushupCompleted: false,
        squatReps: 0,
        pushupReps: 0,
        squatTarget: null,
        pushupTarget: null,
      };
    }
  }

  /**
   * Mark a date as having completed the daily challenge
   */
  async markDailyChallengeCompleted(date: Date): Promise<boolean> {
    if (!this.currentUserId) {
      await this.initialize();
    }
    if (!this.currentUserId) {
      return false;
    }

    try {
      const { formatLocalDate } = await import('../utils/dateUtils');
      const dateString = formatLocalDate(date);

      // Check if already exists
      const { data: existing } = await supabase
        .from('daily_challenge_completions')
        .select('id')
        .eq('user_id', this.currentUserId)
        .eq('completion_date', dateString)
        .maybeSingle();

      if (existing) {
        // Already marked, return true
        return true;
      }

      // Insert new completion
      const { error } = await supabase
        .from('daily_challenge_completions')
        .insert({
          user_id: this.currentUserId,
          completion_date: dateString,
        });

      if (error) {
        console.error('[DailyChallengeService] Error marking completion:', error);
        return false;
      }

      // Cancel streak warning notification (challenge is completed)
      await pushNotificationService.cancelStreakWarning();

      // Check for streak record achievement
      await this.checkStreakRecord();

      return true;
    } catch (error) {
      console.error('[DailyChallengeService] Error marking daily challenge completed:', error);
      return false;
    }
  }

  /**
   * Check if the current streak beats the longest streak record
   */
  private async checkStreakRecord(): Promise<void> {
    if (!this.currentUserId) return;

    try {
      const { formatLocalDate } = await import('../utils/dateUtils');
      
      // Get current streak
      const { supabaseWorkoutService } = await import('./SupabaseWorkoutService');
      await supabaseWorkoutService.initialize();
      const streakData = await supabaseWorkoutService.getDailyStreak();
      const currentStreak = streakData.count;

      if (currentStreak <= 0) return;

      // Get longest streak from user_streaks table
      const { data: userStreak } = await supabase
        .from('user_streaks')
        .select('longest_streak')
        .eq('user_id', this.currentUserId)
        .maybeSingle();

      const previousLongest = userStreak?.longest_streak || 0;

      // Check if current streak beats the record
      if (currentStreak > previousLongest) {
        // Update longest streak in database
        if (userStreak) {
          await supabase
            .from('user_streaks')
            .update({ 
              current_streak: currentStreak,
              longest_streak: currentStreak,
              last_completed_date: formatLocalDate(new Date())
            })
            .eq('user_id', this.currentUserId);
        } else {
          await supabase
            .from('user_streaks')
            .insert({
              user_id: this.currentUserId,
              current_streak: currentStreak,
              longest_streak: currentStreak,
              last_completed_date: formatLocalDate(new Date())
            });
        }

        // Record achievement
        await achievementService.initialize(this.currentUserId);
        await achievementService.detectStreakRecord(currentStreak);

        console.log(`[DailyChallengeService] 🎯 New streak record: ${currentStreak} days!`);
      } else {
        // Just update current streak
        if (userStreak) {
          await supabase
            .from('user_streaks')
            .update({ 
              current_streak: currentStreak,
              last_completed_date: formatLocalDate(new Date())
            })
            .eq('user_id', this.currentUserId);
        } else {
          await supabase
            .from('user_streaks')
            .insert({
              user_id: this.currentUserId,
              current_streak: currentStreak,
              longest_streak: currentStreak,
              last_completed_date: formatLocalDate(new Date())
            });
        }
      }
    } catch (error) {
      console.error('[DailyChallengeService] Error checking streak record:', error);
    }
  }

  /**
   * Get completed dates within a date range
   */
  async getCompletedDates(startDate: Date, endDate: Date): Promise<string[]> {
    if (!this.currentUserId) {
      await this.initialize();
    }
    if (!this.currentUserId) {
      return [];
    }

    try {
      const { formatLocalDate } = await import('../utils/dateUtils');
      const startString = formatLocalDate(startDate);
      const endString = formatLocalDate(endDate);

      const { data: completions, error } = await supabase
        .from('daily_challenge_completions')
        .select('completion_date')
        .eq('user_id', this.currentUserId)
        .gte('completion_date', startString)
        .lte('completion_date', endString)
        .order('completion_date', { ascending: true });

      if (error) {
        console.error('[DailyChallengeService] Error getting completed dates:', error);
        return [];
      }

      return (completions || []).map(c => c.completion_date);
    } catch (error) {
      console.error('[DailyChallengeService] Error getting completed dates:', error);
      return [];
    }
  }
}

export const dailyChallengeService = new DailyChallengeService();

