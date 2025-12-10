import { supabase } from './supabase';
import { NotificationPreferences, Notification } from '../types/supabase';
import { createMMKV } from 'react-native-mmkv';

// Local storage for preferences (fast access)
const preferencesStorage = createMMKV({ id: 'notification-preferences' });
const PREFERENCES_CACHE_KEY = 'preferences_cache';

// Default preferences
const DEFAULT_PREFERENCES: Omit<NotificationPreferences, 'id' | 'user_id' | 'created_at' | 'updated_at'> = {
  challenges_enabled: true,
  reminders_enabled: true,
  achievements_enabled: true,
  workout_complete_enabled: true,
  weekly_summary_enabled: false,
  friend_activity_enabled: true,
  morning_reminder_enabled: true,
  morning_reminder_time: '10:00:00',
  evening_reminder_enabled: true,
  evening_reminder_time: '19:00:00',
  push_enabled: true,
};

class NotificationPreferencesService {
  private currentUserId: string | null = null;
  private cachedPreferences: NotificationPreferences | null = null;

  async initialize(userId?: string) {
    if (userId) {
      this.currentUserId = userId;
      this.cachedPreferences = null; // Clear cache when user changes
      return;
    }

    try {
      const { data: { user } } = await supabase.auth.getUser();
      this.currentUserId = user?.id || null;
    } catch (error) {
      console.error('[NotificationPreferencesService] Error initializing:', error);
      this.currentUserId = null;
    }
  }

  /**
   * Get user's notification preferences
   * Returns defaults if no preferences exist
   */
  async getPreferences(): Promise<NotificationPreferences> {
    if (!this.currentUserId) {
      await this.initialize();
    }

    if (!this.currentUserId) {
      // Return defaults with placeholder values
      return {
        id: '',
        user_id: '',
        ...DEFAULT_PREFERENCES,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
    }

    // Check local cache first
    if (this.cachedPreferences) {
      return this.cachedPreferences;
    }

    // Check MMKV cache
    const mmkvCached = this.getFromMMKV();
    if (mmkvCached) {
      this.cachedPreferences = mmkvCached;
      return mmkvCached;
    }

    try {
      const { data: preferences, error } = await supabase
        .from('notification_preferences')
        .select('*')
        .eq('user_id', this.currentUserId)
        .maybeSingle();

      if (error) throw error;

      if (preferences) {
        this.cachedPreferences = preferences;
        this.saveToMMKV(preferences);
        return preferences;
      }

      // No preferences found, create defaults
      const newPreferences = await this.createDefaultPreferences();
      return newPreferences;
    } catch (error: any) {
      console.error('[NotificationPreferencesService] Error getting preferences:', error);
      // Return defaults on error
      return {
        id: '',
        user_id: this.currentUserId,
        ...DEFAULT_PREFERENCES,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
    }
  }

  /**
   * Save user's notification preferences
   */
  async savePreferences(
    updates: Partial<Omit<NotificationPreferences, 'id' | 'user_id' | 'created_at' | 'updated_at'>>
  ): Promise<{ success: boolean; error?: string }> {
    if (!this.currentUserId) {
      await this.initialize();
    }

    if (!this.currentUserId) {
      return { success: false, error: 'No user logged in' };
    }

    try {
      // Upsert preferences
      const { data: preferences, error } = await supabase
        .from('notification_preferences')
        .upsert({
          user_id: this.currentUserId,
          ...updates,
        }, {
          onConflict: 'user_id',
        })
        .select()
        .single();

      if (error) throw error;

      // Update caches
      this.cachedPreferences = preferences;
      this.saveToMMKV(preferences);

      return { success: true };
    } catch (error: any) {
      console.error('[NotificationPreferencesService] Error saving preferences:', error);
      return { success: false, error: error.message || 'Failed to save preferences' };
    }
  }

  /**
   * Check if a specific notification type should be sent
   */
  async shouldNotify(type: Notification['type']): Promise<boolean> {
    const prefs = await this.getPreferences();

    // Map notification types to preference flags
    switch (type) {
      // Achievement notifications
      case 'new_personal_record':
      case 'new_streak_record':
        return prefs.achievements_enabled;

      // Challenge notifications
      case 'friend_challenge':
      case 'group_challenge_created':
      case 'challenge_completed':
      case 'challenge_deadline':
      case 'social_challenge_win':
        return prefs.challenges_enabled;

      // Reminder notifications
      case 'daily_reminder':
      case 'streak_warning':
        return prefs.reminders_enabled;

      // Friend activity
      case 'friend_request_accepted':
      case 'group_added':
      case 'opponent_progress':
        return prefs.friend_activity_enabled;

      // Workout complete
      case 'workout_complete':
        return prefs.workout_complete_enabled;

      // Weekly summary
      case 'weekly_summary':
        return prefs.weekly_summary_enabled;

      // Setup notifications always allowed
      case 'daily_challenge_setup':
        return true;

      default:
        return true;
    }
  }

  /**
   * Check if push notifications are enabled
   */
  async isPushEnabled(): Promise<boolean> {
    const prefs = await this.getPreferences();
    return prefs.push_enabled;
  }

  /**
   * Get reminder times
   */
  async getReminderTimes(): Promise<{
    morning: { enabled: boolean; time: string };
    evening: { enabled: boolean; time: string };
  }> {
    const prefs = await this.getPreferences();
    return {
      morning: {
        enabled: prefs.morning_reminder_enabled,
        time: prefs.morning_reminder_time,
      },
      evening: {
        enabled: prefs.evening_reminder_enabled,
        time: prefs.evening_reminder_time,
      },
    };
  }

  /**
   * Update reminder time
   */
  async updateReminderTime(
    reminderType: 'morning' | 'evening',
    time: string,
    enabled?: boolean
  ): Promise<{ success: boolean; error?: string }> {
    const updates: Partial<NotificationPreferences> = {};

    if (reminderType === 'morning') {
      updates.morning_reminder_time = time;
      if (enabled !== undefined) {
        updates.morning_reminder_enabled = enabled;
      }
    } else {
      updates.evening_reminder_time = time;
      if (enabled !== undefined) {
        updates.evening_reminder_enabled = enabled;
      }
    }

    return this.savePreferences(updates);
  }

  // Private helpers

  private async createDefaultPreferences(): Promise<NotificationPreferences> {
    if (!this.currentUserId) {
      throw new Error('No user logged in');
    }

    try {
      const { data: preferences, error } = await supabase
        .from('notification_preferences')
        .insert({
          user_id: this.currentUserId,
          ...DEFAULT_PREFERENCES,
        })
        .select()
        .single();

      if (error) throw error;

      this.cachedPreferences = preferences;
      this.saveToMMKV(preferences);
      return preferences;
    } catch (error: any) {
      console.error('[NotificationPreferencesService] Error creating default preferences:', error);
      // Return defaults with placeholder values
      return {
        id: '',
        user_id: this.currentUserId,
        ...DEFAULT_PREFERENCES,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
    }
  }

  private getFromMMKV(): NotificationPreferences | null {
    try {
      const cached = preferencesStorage.getString(PREFERENCES_CACHE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached);
        // Validate that it's for the current user
        if (parsed.user_id === this.currentUserId) {
          return parsed;
        }
      }
    } catch (error) {
      // Cache invalid
    }
    return null;
  }

  private saveToMMKV(preferences: NotificationPreferences): void {
    try {
      preferencesStorage.set(PREFERENCES_CACHE_KEY, JSON.stringify(preferences));
    } catch (error) {
      // Ignore cache errors
    }
  }

  /**
   * Clear cache (call on logout)
   */
  clearCache(): void {
    this.cachedPreferences = null;
    try {
      preferencesStorage.delete(PREFERENCES_CACHE_KEY);
    } catch (error) {
      // Ignore
    }
  }
}

export const notificationPreferencesService = new NotificationPreferencesService();

