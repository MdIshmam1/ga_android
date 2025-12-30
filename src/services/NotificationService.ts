import { supabase } from './supabase';
import { Notification } from '../types/supabase';
import { createMMKV } from 'react-native-mmkv';
import { notificationPreferencesService } from './NotificationPreferencesService';

// Local storage for notifications (fast access, offline support)
const notificationStorage = createMMKV({ id: 'notifications' });
const NOTIFICATIONS_CACHE_KEY = 'notifications_cache';
const NOTIFICATIONS_CACHE_TIME_KEY = 'notifications_cache_time';
const CACHE_TTL = 60000; // 1 minute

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
      // Check cache first
      const cached = this.getCachedNotifications();
      if (cached) {
        // Defensive filtering: always filter dismissed notifications from cache
        // This handles cases where cache was set before a notification was dismissed
        const filtered = includeDismissed ? cached : cached.filter(n => !n.dismissed);
        return filtered;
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

      // Cache the results
      if (notifications) {
        this.setCachedNotifications(notifications);
      }

      return notifications || [];
    } catch (error: any) {
      console.error('[NotificationService] Error getting notifications:', error);
      // Return cached data if available, but filter dismissed notifications
      const cached = this.getCachedNotifications();
      if (cached) {
        const filtered = includeDismissed ? cached : cached.filter(n => !n.dismissed);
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

      // Invalidate cache
      this.invalidateCache();

      // Force a fresh fetch after a brief delay to ensure DB update propagates
      // This prevents race condition where cache is repopulated with stale data
      setTimeout(() => {
        this.invalidateCache(); // Double-check cache is cleared
      }, 100);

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
        return JSON.parse(cached);
      }
    } catch (error) {
      // Cache invalid, return null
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
}

export const notificationService = new NotificationService();

