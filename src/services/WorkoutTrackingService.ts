import AsyncStorage from '@react-native-async-storage/async-storage';

export interface WorkoutRecord {
  id: string;
  exerciseId: string;
  exerciseName: string;
  value: number; // Reps for most exercises, seconds for plank
  timestamp: number; // Unix timestamp in milliseconds
  date: string; // YYYY-MM-DD format for easy day-based queries
  setNumber: number; // Which set this belongs to
  sessionId: string; // Groups sets together (same session = same workout)
}

export interface AchievementStats {
  exerciseId: string;
  exerciseName: string;
  runningTotal: number; // Cumulative total
  oneSetMax: number; // Max in a single set (15s break = new set)
  singleDayMax: number; // Max in a single day (12am-11:59pm)
  lastUpdated: number; // Timestamp of last update
}

const STORAGE_KEYS = {
  WORKOUTS: '@WorkoutTracker:workouts',
  ACHIEVEMENTS: '@WorkoutTracker:achievements',
  CURRENT_SESSION: '@WorkoutTracker:currentSession',
};

const SET_BREAK_DURATION_MS = 15000; // 15 seconds of inactivity = new set

/**
 * Service for tracking workouts and achievements
 */
export class WorkoutTrackingService {
  private currentSessionId: string | null = null;
  private lastActivityTime: number = 0;
  private currentSetNumber: number = 1;

  /**
   * Record a workout (rep or time)
   */
  async recordWorkout(
    exerciseId: string,
    exerciseName: string,
    value: number, // Reps or seconds
    timestamp: number = Date.now()
  ): Promise<void> {
    try {
      const now = timestamp;
      
      // Check if we need a new set (15 seconds of inactivity)
      // Only check if we have previous activity and it's a different exercise
      if (this.lastActivityTime > 0 && now - this.lastActivityTime > SET_BREAK_DURATION_MS) {
        // New set - increment set number
        this.currentSetNumber++;
        // Keep same session ID but increment set number
      }

      // Initialize session if needed
      if (!this.currentSessionId) {
        this.currentSessionId = this.generateSessionId();
        this.currentSetNumber = 1;
      }

      // Create workout record
      const date = this.getDateString(timestamp);
      const workout: WorkoutRecord = {
        id: this.generateId(),
        exerciseId,
        exerciseName,
        value,
        timestamp,
        date,
        setNumber: this.currentSetNumber,
        sessionId: this.currentSessionId,
      };

      // Save workout
      await this.saveWorkout(workout);

      // Update achievements
      await this.updateAchievements(workout);

      // Update last activity time
      this.lastActivityTime = now;

      console.log(`[WorkoutTracking] ✅ Recorded: ${exerciseName} - ${value} (Set ${this.currentSetNumber})`);
    } catch (error) {
      console.error('[WorkoutTracking] Error recording workout:', error);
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
  ): Promise<void> {
    // Calculate the increment
    const increment = currentRepCount - previousRepCount;
    if (increment > 0) {
      // Record the increment
      await this.recordWorkout(exerciseId, exerciseName, increment, timestamp);
    }
  }

  /**
   * Record time (for plank)
   */
  async recordTime(
    exerciseId: string,
    exerciseName: string,
    seconds: number,
    timestamp: number = Date.now()
  ): Promise<void> {
    await this.recordWorkout(exerciseId, exerciseName, seconds, timestamp);
  }

  /**
   * Get all workouts for a specific date
   */
  async getWorkoutsForDate(date: Date): Promise<WorkoutRecord[]> {
    try {
      const dateString = this.getDateString(date.getTime());
      const allWorkouts = await this.getAllWorkouts();
      return allWorkouts.filter(workout => workout.date === dateString);
    } catch (error) {
      console.error('[WorkoutTracking] Error getting workouts for date:', error);
      return [];
    }
  }

  /**
   * Get all workouts
   */
  async getAllWorkouts(): Promise<WorkoutRecord[]> {
    try {
      const data = await AsyncStorage.getItem(STORAGE_KEYS.WORKOUTS);
      if (!data) return [];
      return JSON.parse(data);
    } catch (error) {
      console.error('[WorkoutTracking] Error getting all workouts:', error);
      return [];
    }
  }

  /**
   * Get all achievements
   */
  async getAchievements(): Promise<AchievementStats[]> {
    try {
      const data = await AsyncStorage.getItem(STORAGE_KEYS.ACHIEVEMENTS);
      if (!data) return [];
      return JSON.parse(data);
    } catch (error) {
      console.error('[WorkoutTracking] Error getting achievements:', error);
      return [];
    }
  }

  /**
   * Get achievement for a specific exercise
   */
  async getAchievement(exerciseId: string): Promise<AchievementStats | null> {
    const achievements = await this.getAchievements();
    return achievements.find(a => a.exerciseId === exerciseId) || null;
  }

  /**
   * Get daily streak (consecutive days with any exercise recorded)
   */
  async getDailyStreak(): Promise<number> {
    try {
      const allWorkouts = await this.getAllWorkouts();
      if (allWorkouts.length === 0) return 0;

      // Get unique dates that have workouts, sorted descending
      const workoutDates = Array.from(new Set(allWorkouts.map(w => w.date)))
        .sort()
        .reverse();

      if (workoutDates.length === 0) return 0;

      // Check if today has a workout
      const today = this.getDateString(Date.now());
      const todayHasWorkout = workoutDates.includes(today);

      // Start counting from today or yesterday
      let streak = 0;
      let currentDate = new Date();
      currentDate.setHours(0, 0, 0, 0);

      // If today has a workout, start from today
      // Otherwise, start from yesterday
      if (!todayHasWorkout) {
        currentDate.setDate(currentDate.getDate() - 1);
      }

      // Count consecutive days backwards
      while (true) {
        const dateString = this.getDateString(currentDate.getTime());
        if (workoutDates.includes(dateString)) {
          streak++;
          currentDate.setDate(currentDate.getDate() - 1);
        } else {
          break;
        }
      }

      return streak;
    } catch (error) {
      console.error('[WorkoutTracking] Error calculating streak:', error);
      return 0;
    }
  }

  /**
   * Get longest streak ever achieved
   */
  async getLongestStreak(): Promise<number> {
    try {
      const allWorkouts = await this.getAllWorkouts();
      if (allWorkouts.length === 0) return 0;

      // Get unique dates that have workouts, sorted ascending (oldest first)
      const workoutDates = Array.from(new Set(allWorkouts.map(w => w.date)))
        .sort();

      if (workoutDates.length === 0) return 0;

      let longestStreak = 0;
      let currentStreak = 0;
      let previousDate: Date | null = null;

      for (const dateString of workoutDates) {
        const currentDate = new Date(dateString + 'T00:00:00');
        
        if (previousDate === null) {
          // First date
          currentStreak = 1;
        } else {
          // Check if this date is consecutive (1 day after previous)
          const daysDiff = Math.floor(
            (currentDate.getTime() - previousDate.getTime()) / (1000 * 60 * 60 * 24)
          );
          
          if (daysDiff === 1) {
            // Consecutive day
            currentStreak++;
          } else {
            // Gap found, reset streak
            longestStreak = Math.max(longestStreak, currentStreak);
            currentStreak = 1;
          }
        }
        
        previousDate = currentDate;
      }

      // Check final streak
      longestStreak = Math.max(longestStreak, currentStreak);

      return longestStreak;
    } catch (error) {
      console.error('[WorkoutTracking] Error calculating longest streak:', error);
      return 0;
    }
  }

  /**
   * Reset current session (call when user starts a new workout)
   */
  resetSession(): void {
    this.currentSessionId = null;
    this.currentSetNumber = 1;
    this.lastActivityTime = 0;
  }

  /**
   * Update last activity time (call when exercise is detected)
   */
  updateActivity(timestamp: number = Date.now()): void {
    this.lastActivityTime = timestamp;
  }

  /**
   * Save workout to storage
   */
  private async saveWorkout(workout: WorkoutRecord): Promise<void> {
    const allWorkouts = await this.getAllWorkouts();
    allWorkouts.push(workout);
    await AsyncStorage.setItem(STORAGE_KEYS.WORKOUTS, JSON.stringify(allWorkouts));
  }

  /**
   * Update achievements based on new workout
   */
  private async updateAchievements(workout: WorkoutRecord): Promise<void> {
    const achievements = await this.getAchievements();
    let achievement = achievements.find(a => a.exerciseId === workout.exerciseId);

    if (!achievement) {
      // Create new achievement
      achievement = {
        exerciseId: workout.exerciseId,
        exerciseName: workout.exerciseName,
        runningTotal: 0,
        oneSetMax: 0,
        singleDayMax: 0,
        lastUpdated: workout.timestamp,
      };
      achievements.push(achievement);
    }

    // Update running total (add the value)
    // The value is the increment, so we add it to the running total
    achievement.runningTotal += workout.value;

    // Update 1 set max
    const setTotal = await this.getSetTotal(workout.sessionId, workout.setNumber, workout.exerciseId);
    if (setTotal > achievement.oneSetMax) {
      achievement.oneSetMax = setTotal;
    }

    // Update single day max
    const dayTotal = await this.getDayTotal(workout.date, workout.exerciseId);
    if (dayTotal > achievement.singleDayMax) {
      achievement.singleDayMax = dayTotal;
    }

    achievement.lastUpdated = workout.timestamp;

    await AsyncStorage.setItem(STORAGE_KEYS.ACHIEVEMENTS, JSON.stringify(achievements));
  }

  /**
   * Get total for a specific set
   */
  private async getSetTotal(sessionId: string, setNumber: number, exerciseId: string): Promise<number> {
    const allWorkouts = await this.getAllWorkouts();
    const setWorkouts = allWorkouts.filter(
      w => w.sessionId === sessionId && w.setNumber === setNumber && w.exerciseId === exerciseId
    );
    
    // For plank, sum the seconds
    // For other exercises, sum the rep increments
    if (exerciseId === 'plank') {
      return setWorkouts.reduce((sum, w) => sum + w.value, 0);
    } else {
      // Sum all rep increments in this set
      return setWorkouts.reduce((sum, w) => sum + w.value, 0);
    }
  }

  /**
   * Get total for a specific day
   */
  private async getDayTotal(date: string, exerciseId: string): Promise<number> {
    const allWorkouts = await this.getAllWorkouts();
    const dayWorkouts = allWorkouts.filter(
      w => w.date === date && w.exerciseId === exerciseId
    );
    
    // For plank, sum the seconds
    // For other exercises, sum all rep increments for the day
    if (exerciseId === 'plank') {
      return dayWorkouts.reduce((sum, w) => sum + w.value, 0);
    } else {
      // Sum all rep increments for the day
      return dayWorkouts.reduce((sum, w) => sum + w.value, 0);
    }
  }

  /**
   * Get date string in YYYY-MM-DD format
   */
  private getDateString(timestamp: number): string {
    const date = new Date(timestamp);
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  /**
   * Generate unique ID
   */
  private generateId(): string {
    return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Generate session ID
   */
  private generateSessionId(): string {
    return `session-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }
}

// Export singleton instance
export const workoutTrackingService = new WorkoutTrackingService();

