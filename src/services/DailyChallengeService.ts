import AsyncStorage from '@react-native-async-storage/async-storage';

export interface DailyChallenge {
  squatReps: number | null;
  pushupReps: number | null;
  lastUpdated: number; // timestamp
}

const DAILY_CHALLENGE_KEY = '@daily_challenge';

class DailyChallengeService {
  async getDailyChallenge(): Promise<DailyChallenge | null> {
    try {
      const data = await AsyncStorage.getItem(DAILY_CHALLENGE_KEY);
      if (data) {
        return JSON.parse(data);
      }
      return null;
    } catch (error) {
      console.error('[DailyChallengeService] Error getting daily challenge:', error);
      return null;
    }
  }

  async setDailyChallenge(challenge: DailyChallenge): Promise<void> {
    try {
      const data = {
        ...challenge,
        lastUpdated: Date.now(),
      };
      await AsyncStorage.setItem(DAILY_CHALLENGE_KEY, JSON.stringify(data));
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
    try {
      await AsyncStorage.removeItem(DAILY_CHALLENGE_KEY);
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

