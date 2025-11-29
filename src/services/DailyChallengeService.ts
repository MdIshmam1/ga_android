import { supabase } from './supabase';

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
    try {
      const challenge = await this.getDailyChallenge();
      if (!challenge) {
        return { completed: false, squatCompleted: false, pushupCompleted: false };
      }

      // Get today's workout data
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      
      // This would need to integrate with WorkoutTrackingService
      // For now, return false as placeholder
      return { completed: false, squatCompleted: false, pushupCompleted: false };
    } catch (error) {
      console.error('[DailyChallengeService] Error checking challenge completion:', error);
      return { completed: false, squatCompleted: false, pushupCompleted: false };
    }
  }
}

export const dailyChallengeService = new DailyChallengeService();

