import { supabase } from './supabase';
import { Notification } from '../types/supabase';
import { createMMKV } from 'react-native-mmkv';
import { notificationPreferencesService } from './NotificationPreferencesService';

// Local storage for notifications (fast access, offline support)
const notificationStorage = createMMKV({ id: 'notifications' });
const NOTIFICATIONS_CACHE_KEY = 'notifications_cache';
const NOTIFICATIONS_CACHE_TIME_KEY = 'notifications_cache_time';
const DISMISSED_NOTIFICATIONS_KEY = 'dismissed_notifications'; // Track recently dismissed IDs
const DISMISSAL_BLOCK_TIME_KEY = 'dismissal_block_time'; // Block cache repopulation after dismissal
const CACHE_TTL = 10000; // 10 seconds (reduced for faster notification refresh)
const DISMISSAL_BLOCK_DURATION = 2000; // 2 seconds - prevent cache repopulation immediately after dismissal

class NotificationService {
  private currentUserId: string | null = null;

  async initialize(userId?: string) {
    if (userId) {
      this.currentUserId = userId;
      return;
    }

    try {
      const { data: { user } } = await supabase.auth.getUser();
      this.currentUserId = user?.id || null;
    } catch (error) {
      console.error('[NotificationService] Error initializing:', error);
      this.currentUserId = null;
    }
  }

  /**
   * Create a notification
   */
  async createNotification(
    userId: string,
    type: Notification['type'],
    title: string,
    message: string,
    data?: Notification['data']
  ): Promise<{ success: boolean; notificationId?: string; error?: string }> {
    try {
      // Check user preferences (except for setup notifications which are always allowed)
      if (type !== 'daily_challenge_setup') {
        const shouldNotify = await notificationPreferencesService.shouldNotify(type);
        if (!shouldNotify) {
          // User has disabled this notification type, silently skip
          return { success: true };
        }
      }

      // Check for duplicate notifications (same type, same user, within last hour)
      const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
      const { data: existing } = await supabase
        .from('notifications')
        .select('id')
        .eq('user_id', userId)
        .eq('type', type)
        .eq('dismissed', false)
        .gte('created_at', oneHourAgo)
        .limit(1)
        .maybeSingle();

      if (existing) {
        // Duplicate notification, skip creation
        return { success: true, notificationId: existing.id };
      }

      const { data: notification, error } = await supabase
        .from('notifications')
        .insert({
          user_id: userId,
          type,
          title,
          message,
          data: data || null,
          read: false,
          dismissed: false,
        })
        .select()
        .single();

      if (error) throw error;

      // Invalidate local cache
      this.invalidateCache();

      return { success: true, notificationId: notification.id };
    } catch (error: any) {
      console.error('[NotificationService] Error creating notification:', error);
      return { success: false, error: error.message || 'Failed to create notification' };
    }
  }

  /**
   * Get notifications for current user
   */
  async getNotifications(includeDismissed: boolean = false): Promise<Notification[]> {
    if (!this.currentUserId) {
      await this.initialize();
    }

    if (!this.currentUserId) {
      return [];
    }

    try {
      // Check if we're in a dismissal block period (recent dismissal)
      const dismissalBlockTime = notificationStorage.getNumber(DISMISSAL_BLOCK_TIME_KEY);
      const isDismissalBlocked = dismissalBlockTime != null && (Date.now() - dismissalBlockTime < DISMISSAL_BLOCK_DURATION);
      
      // Get list of recently dismissed notification IDs
      const dismissedIds = this.getDismissedNotificationIds();

      // Check cache first (but skip if in dismissal block period)
      // Also bypass cache if it's older than 5 seconds for real-time feel
      if (!isDismissalBlocked) {
        const cacheTime = notificationStorage.getNumber(NOTIFICATIONS_CACHE_TIME_KEY);
        const cacheAge = cacheTime ? Date.now() - cacheTime : Infinity;
        
        // Only use cache if it's less than 5 seconds old (for real-time notifications)
        if (cacheAge < 5000) {
          const cached = this.getCachedNotifications();
          if (cached && Array.isArray(cached)) {
            // Defensive filtering: always filter dismissed notifications from cache
            // This handles cases where cache was set before a notification was dismissed
            let filtered = includeDismissed ? cached : cached.filter(n => n && !n.dismissed);
            
            // Also filter out any notifications that are in the dismissed IDs list
            // This prevents recently dismissed notifications from appearing even if cache was set before dismissal
            if (Array.isArray(dismissedIds) && dismissedIds.length > 0) {
              filtered = filtered.filter(n => n && n.id && !dismissedIds.includes(n.id));
            }
            
            return filtered;
          }
        }
      }

      // Fetch from database
      let query = supabase
        .from('notifications')
        .select('*')
        .eq('user_id', this.currentUserId)
        .order('created_at', { ascending: false })
        .limit(50);

      if (!includeDismissed) {
        query = query.eq('dismissed', false);
      }

      const { data: notifications, error } = await query;

      if (error) throw error;

      // Filter out dismissed IDs even from fresh DB fetch (defense against race condition)
      let filteredNotifications = Array.isArray(notifications) ? notifications : [];
      if (!includeDismissed && Array.isArray(dismissedIds) && dismissedIds.length > 0) {
        filteredNotifications = filteredNotifications.filter(n => n && n.id && !dismissedIds.includes(n.id));
      }

      // Only cache if not in dismissal block period
      // This prevents caching stale data immediately after dismissal
      if (!isDismissalBlocked && filteredNotifications) {
        this.setCachedNotifications(filteredNotifications);
      }

      return filteredNotifications;
    } catch (error: any) {
      console.error('[NotificationService] Error getting notifications:', error);
      // Return cached data if available, but filter dismissed notifications
      const cached = this.getCachedNotifications();
      if (cached && Array.isArray(cached)) {
        const dismissedIds = this.getDismissedNotificationIds();
        let filtered = includeDismissed ? cached : cached.filter(n => n && !n.dismissed);
        if (Array.isArray(dismissedIds) && dismissedIds.length > 0) {
          filtered = filtered.filter(n => n && n.id && !dismissedIds.includes(n.id));
        }
        return filtered;
      }
      return [];
    }
  }

  /**
   * Get unread notification count
   */
  async getUnreadCount(): Promise<number> {
    const notifications = await this.getNotifications();
    return notifications.filter(n => !n.read).length;
  }

  /**
   * Mark notification as read
   */
  async markAsRead(notificationId: string): Promise<{ success: boolean; error?: string }> {
    if (!this.currentUserId) {
      await this.initialize();
    }

    if (!this.currentUserId) {
      return { success: false, error: 'No user logged in' };
    }

    try {
      const { error } = await supabase
        .from('notifications')
        .update({ read: true })
        .eq('id', notificationId)
        .eq('user_id', this.currentUserId);

      if (error) throw error;

      // Invalidate cache
      this.invalidateCache();

      return { success: true };
    } catch (error: any) {
      console.error('[NotificationService] Error marking notification as read:', error);
      return { success: false, error: error.message || 'Failed to mark as read' };
    }
  }

  /**
   * Dismiss notification
   */
  async dismissNotification(notificationId: string): Promise<{ success: boolean; error?: string }> {
    if (!this.currentUserId) {
      await this.initialize();
    }

    if (!this.currentUserId) {
      return { success: false, error: 'No user logged in' };
    }

    try {
      const { error } = await supabase
        .from('notifications')
        .update({ dismissed: true })
        .eq('id', notificationId)
        .eq('user_id', this.currentUserId);

      if (error) throw error;

      // Add to dismissed IDs list (prevents reappearance even if cache is stale)
      this.addDismissedNotificationId(notificationId);

      // Set dismissal block time (prevents cache repopulation immediately after dismissal)
      notificationStorage.set(DISMISSAL_BLOCK_TIME_KEY, Date.now());

      // Invalidate cache immediately
      this.invalidateCache();

      // Clear dismissal block after delay (allows cache to work normally again)
      setTimeout(() => {
        try {
          // Defensive check: ensure notificationStorage and delete method exist
          if (notificationStorage && typeof notificationStorage.delete === 'function') {
            notificationStorage.delete(DISMISSAL_BLOCK_TIME_KEY);
          }
          // Clean up old dismissed IDs (older than 5 minutes)
          // Defensive check: ensure method exists before calling
          if (this && typeof this.cleanupOldDismissedIds === 'function') {
            this.cleanupOldDismissedIds();
          }
        } catch (error) {
          // Silently fail - this is cleanup, not critical functionality
          // Log warning for debugging but don't throw
          console.warn('[NotificationService] Error in dismissal cleanup timeout:', error);
        }
      }, DISMISSAL_BLOCK_DURATION);

      return { success: true };
    } catch (error: any) {
      console.error('[NotificationService] Error dismissing notification:', error);
      return { success: false, error: error.message || 'Failed to dismiss notification' };
    }
  }

  /**
   * Mark all notifications as read
   */
  async markAllAsRead(): Promise<{ success: boolean; error?: string }> {
    if (!this.currentUserId) {
      await this.initialize();
    }

    if (!this.currentUserId) {
      return { success: false, error: 'No user logged in' };
    }

    try {
      const { error } = await supabase
        .from('notifications')
        .update({ read: true })
        .eq('user_id', this.currentUserId)
        .eq('dismissed', false)
        .eq('read', false);

      if (error) throw error;

      // Invalidate cache
      this.invalidateCache();

      return { success: true };
    } catch (error: any) {
      console.error('[NotificationService] Error marking all as read:', error);
      return { success: false, error: error.message || 'Failed to mark all as read' };
    }
  }

  /**
   * Check for new notifications (polling)
   */
  async checkForNewNotifications(lastChecked?: Date): Promise<Notification[]> {
    const notifications = await this.getNotifications();
    
    if (!lastChecked) {
      return notifications;
    }

    return notifications.filter(n => new Date(n.created_at) > lastChecked);
  }

  /**
   * Create "daily challenge setup" notification for new users
   */
  async createDailyChallengeSetupNotification(userId: string): Promise<void> {
    // Check if user already has this notification
    const { data: existing } = await supabase
      .from('notifications')
      .select('id')
      .eq('user_id', userId)
      .eq('type', 'daily_challenge_setup')
      .maybeSingle();

    if (existing) {
      // Already exists, don't create duplicate
      return;
    }

    await this.createNotification(
      userId,
      'daily_challenge_setup',
      'Create Your First Daily Challenge!',
      'Set up a daily challenge to track your progress and build a winning streak.',
      null
    );
  }

  /**
   * Create achievement notification (personal record)
   */
  async createAchievementNotification(
    userId: string,
    achievementType: 'single_set_max' | 'daily_max',
    exerciseName: string,
    newRecord: number,
    previousRecord?: number
  ): Promise<{ success: boolean; error?: string }> {
    // Check user preferences
    const shouldNotify = await notificationPreferencesService.shouldNotify('new_personal_record');
    if (!shouldNotify) {
      return { success: true }; // Silently skip
    }

    const title = achievementType === 'single_set_max' 
      ? '🏆 New Single Set Record!' 
      : '🔥 New Daily Record!';
    
    const message = achievementType === 'single_set_max'
      ? `You did ${newRecord} ${exerciseName} in one set!${previousRecord ? ` Previous: ${previousRecord}` : ''}`
      : `You did ${newRecord} ${exerciseName} today!${previousRecord ? ` Previous: ${previousRecord}` : ''}`;

    return this.createNotification(userId, 'new_personal_record', title, message, {
      achievement_type: achievementType,
      exercise_name: exerciseName,
      new_value: newRecord,
      previous_value: previousRecord,
    });
  }

  /**
   * Create streak record notification
   */
  async createStreakRecordNotification(
    userId: string,
    newStreak: number,
    previousStreak?: number
  ): Promise<{ success: boolean; error?: string }> {
    // Check user preferences
    const shouldNotify = await notificationPreferencesService.shouldNotify('new_streak_record');
    if (!shouldNotify) {
      return { success: true }; // Silently skip
    }

    const title = '🎯 New Streak Record!';
    const message = `Your ${newStreak} day streak is your new personal best!${
      previousStreak ? ` Previous: ${previousStreak} days` : ''
    }`;

    return this.createNotification(userId, 'new_streak_record', title, message, {
      achievement_type: 'longest_streak',
      new_value: newStreak,
      previous_value: previousStreak,
    });
  }

  /**
   * Create challenge win notification
   */
  async createChallengeWinNotification(
    userId: string,
    challengeId: string,
    opponentName?: string,
    mode?: 'vs' | 'coop'
  ): Promise<{ success: boolean; error?: string }> {
    // Check user preferences
    const shouldNotify = await notificationPreferencesService.shouldNotify('social_challenge_win');
    if (!shouldNotify) {
      return { success: true }; // Silently skip
    }

    const title = mode === 'coop' ? '🤝 Co-op Challenge Complete!' : '🏅 You Won!';
    const message = opponentName
      ? mode === 'coop'
        ? `You and ${opponentName} completed the challenge together!`
        : `You beat ${opponentName} in your challenge!`
      : 'You won your challenge!';

    return this.createNotification(userId, 'social_challenge_win', title, message, {
      challenge_id: challengeId,
    });
  }

  /**
   * Create streak warning notification (8 PM warning)
   */
  async createStreakWarningNotification(userId: string): Promise<{ success: boolean; error?: string }> {
    // Check user preferences
    const shouldNotify = await notificationPreferencesService.shouldNotify('streak_warning');
    if (!shouldNotify) {
      return { success: true }; // Silently skip
    }

    return this.createNotification(
      userId,
      'streak_warning',
      '⚠️ Streak at Risk!',
      'Complete your daily challenge before midnight to keep your streak going!',
      null
    );
  }

  /**
   * Create workout complete notification
   */
  async createWorkoutCompleteNotification(
    userId: string,
    exerciseName: string,
    totalReps: number,
    sessionDuration?: number
  ): Promise<{ success: boolean; error?: string }> {
    // Check user preferences
    const shouldNotify = await notificationPreferencesService.shouldNotify('workout_complete');
    if (!shouldNotify) {
      return { success: true }; // Silently skip
    }

    const durationText = sessionDuration 
      ? ` in ${Math.floor(sessionDuration / 60)} minutes` 
      : '';
    
    return this.createNotification(
      userId,
      'workout_complete',
      '💪 Workout Complete!',
      `You did ${totalReps} ${exerciseName}${durationText}. Great job!`,
      {
        exercise_name: exerciseName,
        total_reps: totalReps,
        duration: sessionDuration,
      }
    );
  }

  /**
   * Create weekly summary notification
   */
  async createWeeklySummaryNotification(
    userId: string,
    stats: {
      totalWorkouts: number;
      totalReps: number;
      streakDays: number;
      challengesWon: number;
    }
  ): Promise<{ success: boolean; error?: string }> {
    // Check user preferences
    const shouldNotify = await notificationPreferencesService.shouldNotify('weekly_summary');
    if (!shouldNotify) {
      return { success: true }; // Silently skip
    }

    const highlights: string[] = [];
    if (stats.totalWorkouts > 0) highlights.push(`${stats.totalWorkouts} workouts`);
    if (stats.totalReps > 0) highlights.push(`${stats.totalReps} total reps`);
    if (stats.streakDays > 0) highlights.push(`${stats.streakDays} day streak`);
    if (stats.challengesWon > 0) highlights.push(`${stats.challengesWon} challenges won`);

    const message = highlights.length > 0
      ? `This week: ${highlights.join(' • ')}`
      : 'Start next week strong! Set up a daily challenge.';

    return this.createNotification(
      userId,
      'weekly_summary',
      '📊 Weekly Summary',
      message,
      stats
    );
  }

  // Cache management
  private getCachedNotifications(): Notification[] | null {
    try {
      const cacheTime = notificationStorage.getNumber(NOTIFICATIONS_CACHE_TIME_KEY);
      if (!cacheTime || Date.now() - cacheTime > CACHE_TTL) {
        return null;
      }

      const cached = notificationStorage.getString(NOTIFICATIONS_CACHE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached);
        // Validate that parsed data is an array
        if (Array.isArray(parsed)) {
          return parsed;
        } else {
          // Invalid cache data, clear it
          this.invalidateCache();
          return null;
        }
      }
    } catch (error) {
      // Cache invalid, return null
      console.warn('[NotificationService] Error reading cache:', error);
      this.invalidateCache(); // Clear corrupted cache
    }
    return null;
  }

  private setCachedNotifications(notifications: Notification[]): void {
    try {
      notificationStorage.set(NOTIFICATIONS_CACHE_KEY, JSON.stringify(notifications));
      notificationStorage.set(NOTIFICATIONS_CACHE_TIME_KEY, Date.now());
    } catch (error) {
      // Ignore cache errors
    }
  }

  private invalidateCache(): void {
    try {
      notificationStorage.delete(NOTIFICATIONS_CACHE_KEY);
      notificationStorage.delete(NOTIFICATIONS_CACHE_TIME_KEY);
    } catch (error) {
      // Ignore cache errors
    }
  }

  /**
   * Track dismissed notification IDs to prevent reappearance
   */
  private addDismissedNotificationId(notificationId: string): void {
    try {
      // Get existing dismissed notifications with timestamps
      const dismissedData = notificationStorage.getString(DISMISSED_NOTIFICATIONS_KEY);
      let dismissedWithTime: Array<{ id: string; dismissedAt: number }> = [];
      
      if (dismissedData) {
        try {
          dismissedWithTime = JSON.parse(dismissedData) as Array<{ id: string; dismissedAt: number }>;
          // Validate structure
          if (!Array.isArray(dismissedWithTime)) {
            dismissedWithTime = [];
          }
        } catch (parseError) {
          // If parse fails, start fresh
          dismissedWithTime = [];
        }
      }
      
      // Check if already exists
      const exists = dismissedWithTime.some(item => item.id === notificationId);
      if (!exists) {
        // Add new dismissal with current timestamp
        dismissedWithTime.push({
          id: notificationId,
          dismissedAt: Date.now(),
        });
        notificationStorage.set(DISMISSED_NOTIFICATIONS_KEY, JSON.stringify(dismissedWithTime));
      }
    } catch (error) {
      console.error('[NotificationService] Error adding dismissed notification ID:', error);
      // Ignore errors to prevent breaking the dismissal flow
    }
  }

  /**
   * Get list of recently dismissed notification IDs
   */
  private getDismissedNotificationIds(): string[] {
    try {
      const dismissedData = notificationStorage.getString(DISMISSED_NOTIFICATIONS_KEY);
      if (dismissedData) {
        try {
          const dismissedWithTime = JSON.parse(dismissedData) as Array<{ id: string; dismissedAt: number }>;
          
          // Validate structure
          if (!Array.isArray(dismissedWithTime)) {
            return [];
          }
          
          // Only return IDs dismissed within last 5 minutes (to prevent list from growing indefinitely)
          const fiveMinutesAgo = Date.now() - 5 * 60 * 1000;
          return dismissedWithTime
            .filter(item => item && typeof item === 'object' && item.id && typeof item.dismissedAt === 'number')
            .filter(item => item.dismissedAt > fiveMinutesAgo)
            .map(item => item.id);
        } catch (parseError) {
          // If parse fails, return empty array
          console.warn('[NotificationService] Error parsing dismissed notifications:', parseError);
          return [];
        }
      }
    } catch (error) {
      console.error('[NotificationService] Error getting dismissed notification IDs:', error);
    }
    return [];
  }

  /**
   * Clean up old dismissed IDs (older than 5 minutes)
   */
  private cleanupOldDismissedIds(): void {
    try {
      // Defensive check: ensure notificationStorage exists
      if (!notificationStorage || typeof notificationStorage.getString !== 'function') {
        return;
      }

      const dismissedData = notificationStorage.getString(DISMISSED_NOTIFICATIONS_KEY);
      if (dismissedData) {
        try {
          const dismissedWithTime = JSON.parse(dismissedData) as Array<{ id: string; dismissedAt: number }>;
          
          // Validate structure
          if (!Array.isArray(dismissedWithTime)) {
            if (notificationStorage && typeof notificationStorage.delete === 'function') {
              notificationStorage.delete(DISMISSED_NOTIFICATIONS_KEY);
            }
            return;
          }
          
          const fiveMinutesAgo = Date.now() - 5 * 60 * 1000;
          const recent = dismissedWithTime
            .filter(item => item && typeof item === 'object' && item.id && typeof item.dismissedAt === 'number')
            .filter(item => item.dismissedAt > fiveMinutesAgo);
          
          if (recent.length === 0) {
            if (notificationStorage && typeof notificationStorage.delete === 'function') {
              notificationStorage.delete(DISMISSED_NOTIFICATIONS_KEY);
            }
          } else {
            if (notificationStorage && typeof notificationStorage.set === 'function') {
              notificationStorage.set(DISMISSED_NOTIFICATIONS_KEY, JSON.stringify(recent));
            }
          }
        } catch (parseError) {
          // If parse fails, clear the corrupted data
          console.warn('[NotificationService] Error parsing dismissed notifications during cleanup:', parseError);
          if (notificationStorage && typeof notificationStorage.delete === 'function') {
            notificationStorage.delete(DISMISSED_NOTIFICATIONS_KEY);
          }
        }
      }
    } catch (error) {
      console.error('[NotificationService] Error cleaning up dismissed IDs:', error);
    }
  }
}

export const notificationService = new NotificationService();

