import { Platform, PermissionsAndroid, Alert, NativeModules, NativeEventEmitter } from 'react-native';
import { supabase } from './supabase';
import { notificationPreferencesService } from './NotificationPreferencesService';
import { createMMKV } from 'react-native-mmkv';
import { TriggerType, RepeatFrequency } from '@notifee/react-native';

// Note: @notifee/react-native should be installed for local notifications
// For now, we'll create a service that can work with or without notifee

// Local storage for notification settings
const pushStorage = createMMKV({ id: 'push-notifications' });
const DEVICE_TOKEN_KEY = 'device_token';
const PUSH_PERMISSION_KEY = 'push_permission_granted';

// Notification category IDs for grouping
export const NOTIFICATION_CATEGORIES = {
  CHALLENGES: 'challenges',
  ACHIEVEMENTS: 'achievements',
  REMINDERS: 'reminders',
  SOCIAL: 'social',
} as const;

export type NotificationCategory = typeof NOTIFICATION_CATEGORIES[keyof typeof NOTIFICATION_CATEGORIES];

interface ScheduledNotification {
  id: string;
  title: string;
  body: string;
  data?: Record<string, any>;
  triggerTime: Date;
}

class PushNotificationService {
  private currentUserId: string | null = null;
  private deviceToken: string | null = null;
  private notifee: any = null;
  private scheduledReminders: Map<string, string> = new Map(); // id -> notification id
  private tokenPromiseResolve: ((token: string) => void) | null = null;
  private tokenPromiseReject: ((error: Error) => void) | null = null;

  async initialize(userId?: string) {
    if (userId) {
      this.currentUserId = userId;
    } else {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        this.currentUserId = user?.id || null;
      } catch (error) {
        console.error('[PushNotificationService] Error initializing:', error);
        this.currentUserId = null;
      }
    }

    // Try to load notifee (optional dependency)
    try {
      this.notifee = require('@notifee/react-native').default;
    } catch (error) {
      console.log('[PushNotificationService] @notifee/react-native not installed - local notifications disabled');
      this.notifee = null;
    }

    // Load cached device token
    const cachedToken = pushStorage.getString(DEVICE_TOKEN_KEY);
    if (cachedToken) {
      this.deviceToken = cachedToken;
    }

    // Setup notification channels for Android
    await this.setupNotificationChannels();

    // Setup iOS token listener if on iOS
    if (Platform.OS === 'ios') {
      this.setupIOSTokenListener();
    }
  }

  /**
   * Setup listener for iOS device token from native side
   */
  private setupIOSTokenListener() {
    try {
      // Listen for device token from native AppDelegate
      // The token will be sent via a native event
      const { DeviceTokenModule } = NativeModules;
      if (DeviceTokenModule) {
        const eventEmitter = new NativeEventEmitter(DeviceTokenModule);
        eventEmitter.addListener('DeviceTokenReceived', (data: { token: string }) => {
          console.log('[PushNotificationService] Device token received from native:', data.token);
          if (this.tokenPromiseResolve) {
            this.tokenPromiseResolve(data.token);
            this.tokenPromiseResolve = null;
            this.tokenPromiseReject = null;
          }
        });
      }
    } catch (error) {
      console.warn('[PushNotificationService] Could not setup iOS token listener:', error);
    }
  }

  /**
   * Request push notification permissions and register device
   */
  async registerDevice(): Promise<{ success: boolean; token?: string; error?: string }> {
    if (!this.currentUserId) {
      return { success: false, error: 'No user logged in' };
    }

    try {
      // Request permissions
      const hasPermission = await this.requestPermissions();
      if (!hasPermission) {
        return { success: false, error: 'Permission denied' };
      }

      // Get device token
      const token = await this.getDeviceToken();
      if (!token) {
        return { success: false, error: 'Failed to get device token' };
      }

      // Store token in database
      const platform = Platform.OS as 'ios' | 'android';
      const { error } = await supabase
        .from('device_tokens')
        .upsert({
          user_id: this.currentUserId,
          token,
          platform,
          status: 'active',
        }, {
          onConflict: 'token',
        });

      if (error) throw error;

      // Cache token locally
      this.deviceToken = token;
      pushStorage.set(DEVICE_TOKEN_KEY, token);
      pushStorage.set(PUSH_PERMISSION_KEY, 'true');

      return { success: true, token };
    } catch (error: any) {
      console.error('[PushNotificationService] Error registering device:', error);
      return { success: false, error: error.message || 'Failed to register device' };
    }
  }

  /**
   * Request notification permissions
   */
  private async requestPermissions(): Promise<boolean> {
    try {
      if (Platform.OS === 'ios') {
        if (this.notifee) {
          const settings = await this.notifee.requestPermission();
          return settings.authorizationStatus >= 1; // AUTHORIZED or PROVISIONAL
        }
        // Fallback: assume permission granted if notifee not installed
        return true;
      } else {
        // Android 13+ requires POST_NOTIFICATIONS permission
        if (Platform.Version >= 33) {
          const result = await PermissionsAndroid.request(
            PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS
          );
          return result === PermissionsAndroid.RESULTS.GRANTED;
        }
        return true; // Older Android versions don't need runtime permission
      }
    } catch (error) {
      console.error('[PushNotificationService] Error requesting permissions:', error);
      return false;
    }
  }

  /**
   * Get device token for push notifications
   */
  private async getDeviceToken(): Promise<string | null> {
    try {
      if (Platform.OS === 'ios') {
        // Check if we have a cached token
        const cachedToken = pushStorage.getString(DEVICE_TOKEN_KEY);
        if (cachedToken) {
          console.log('[PushNotificationService] Using cached APNs token');
          return cachedToken;
        }

        // Try to get token from native module (with retries)
        const { DeviceTokenModule } = NativeModules;
        if (DeviceTokenModule && DeviceTokenModule.getDeviceToken) {
          // Try up to 3 times with delays (token might not be ready immediately)
          for (let attempt = 0; attempt < 3; attempt++) {
            try {
              const token = await DeviceTokenModule.getDeviceToken();
              if (token) {
                console.log('[PushNotificationService] APNs token retrieved from native module:', token);
                pushStorage.set(DEVICE_TOKEN_KEY, token);
                return token;
              }
            } catch (nativeError: any) {
              if (nativeError.code === 'NO_TOKEN' && attempt < 2) {
                // Token not ready yet, wait and retry
                console.log(`[PushNotificationService] Token not ready, retrying in ${(attempt + 1) * 1000}ms...`);
                await new Promise<void>(resolve => setTimeout(() => resolve(), (attempt + 1) * 1000));
                continue;
              }
              console.warn('[PushNotificationService] Could not get token from native module:', nativeError);
            }
          }
        } else {
          console.warn('[PushNotificationService] DeviceTokenModule not available');
        }

        // Fallback: Wait for token via event (with timeout)
        return new Promise<string | null>((resolve) => {
          this.tokenPromiseResolve = resolve;
          this.tokenPromiseReject = null;

          // Timeout after 5 seconds
          setTimeout(() => {
            if (this.tokenPromiseResolve === resolve) {
              this.tokenPromiseResolve = null;
              this.tokenPromiseReject = null;
              console.warn('[PushNotificationService] Timeout waiting for device token via event');
              resolve(null);
            }
          }, 5000);
        });
      } else {
        // Android: For now, return null - FCM token retrieval would go here
        console.log('[PushNotificationService] Android FCM token retrieval not yet implemented');
        return null;
      }
    } catch (error) {
      console.error('[PushNotificationService] Error getting device token:', error);
      return null;
    }
  }

  /**
   * Setup notification channels for Android
   */
  private async setupNotificationChannels(): Promise<void> {
    if (Platform.OS !== 'android' || !this.notifee) return;

    try {
      // Challenges channel
      await this.notifee.createChannel({
        id: NOTIFICATION_CATEGORIES.CHALLENGES,
        name: 'Challenges',
        description: 'Challenge invites, updates, and results',
        importance: 4, // HIGH
      });

      // Achievements channel
      await this.notifee.createChannel({
        id: NOTIFICATION_CATEGORIES.ACHIEVEMENTS,
        name: 'Achievements',
        description: 'Personal records and achievements',
        importance: 4, // HIGH
      });

      // Reminders channel
      await this.notifee.createChannel({
        id: NOTIFICATION_CATEGORIES.REMINDERS,
        name: 'Reminders',
        description: 'Daily workout reminders',
        importance: 3, // DEFAULT
      });

      // Social channel
      await this.notifee.createChannel({
        id: NOTIFICATION_CATEGORIES.SOCIAL,
        name: 'Social',
        description: 'Friend activity and groups',
        importance: 3, // DEFAULT
      });
    } catch (error) {
      console.error('[PushNotificationService] Error setting up channels:', error);
    }
  }

  /**
   * Schedule daily reminders based on user preferences
   */
  async scheduleDailyReminders(): Promise<void> {
    if (!this.currentUserId) return;

    try {
      // Get user's reminder preferences
      const reminderTimes = await notificationPreferencesService.getReminderTimes();

      // Cancel existing reminders first
      await this.cancelScheduledReminders();

      // Schedule morning reminder
      if (reminderTimes.morning.enabled) {
        await this.scheduleRepeatingReminder(
          'morning_reminder',
          'Ready for your workout today?',
          '💪 Start your day strong with some exercise!',
          reminderTimes.morning.time
        );
      }

      // Schedule evening reminder
      if (reminderTimes.evening.enabled) {
        await this.scheduleRepeatingReminder(
          'evening_reminder',
          "Don't forget your workout!",
          '🏋️ There\'s still time to hit your daily goal.',
          reminderTimes.evening.time
        );
      }

      console.log('[PushNotificationService] Daily reminders scheduled');
    } catch (error) {
      console.error('[PushNotificationService] Error scheduling reminders:', error);
    }
  }

  /**
   * Schedule a repeating reminder at a specific time
   */
  private async scheduleRepeatingReminder(
    id: string,
    title: string,
    body: string,
    time: string // 'HH:MM:SS' format
  ): Promise<void> {
    if (!this.notifee) {
      console.log(`[PushNotificationService] Skipping reminder ${id} - notifee not installed`);
      return;
    }

    try {
      const [hours, minutes] = time.split(':').map(Number);
      
      // Calculate next trigger time
      const now = new Date();
      const trigger = new Date();
      trigger.setHours(hours, minutes, 0, 0);
      
      // If time has passed today, schedule for tomorrow
      if (trigger <= now) {
        trigger.setDate(trigger.getDate() + 1);
      }

      // Create trigger for daily repetition
      const notificationId = await this.notifee.createTriggerNotification(
        {
          id,
          title,
          body,
          android: {
            channelId: NOTIFICATION_CATEGORIES.REMINDERS,
            smallIcon: 'ic_notification',
            pressAction: {
              id: 'default',
            },
          },
          ios: {
            categoryId: NOTIFICATION_CATEGORIES.REMINDERS,
          },
          data: {
            type: 'daily_reminder',
          },
        },
        {
          type: TriggerType.TIMESTAMP,
          timestamp: trigger.getTime(),
          repeatFrequency: RepeatFrequency.DAILY,
        }
      );

      this.scheduledReminders.set(id, notificationId);
    } catch (error) {
      console.error(`[PushNotificationService] Error scheduling reminder ${id}:`, error);
    }
  }

  /**
   * Cancel all scheduled reminders
   */
  async cancelScheduledReminders(): Promise<void> {
    if (!this.notifee) return;

    try {
      for (const [id, notificationId] of this.scheduledReminders) {
        await this.notifee.cancelTriggerNotification(notificationId);
      }
      this.scheduledReminders.clear();
    } catch (error) {
      console.error('[PushNotificationService] Error canceling reminders:', error);
    }
  }

  /**
   * Schedule streak warning for 8 PM
   */
  async scheduleStreakWarning(): Promise<void> {
    if (!this.notifee) return;

    try {
      const now = new Date();
      const warningTime = new Date();
      warningTime.setHours(20, 0, 0, 0); // 8 PM

      // Only schedule if it's before 8 PM today
      if (now >= warningTime) {
        return;
      }

      // Cancel existing warning if any
      await this.cancelStreakWarning();

      // Ensure timestamp is an integer (milliseconds since epoch)
      const timestamp = Math.floor(warningTime.getTime());

      await this.notifee.createTriggerNotification(
        {
          id: 'streak_warning',
          title: '⚠️ Streak at Risk!',
          body: 'Complete your daily challenge before midnight to keep your streak going!',
          android: {
            channelId: NOTIFICATION_CATEGORIES.REMINDERS,
            smallIcon: 'ic_notification',
            importance: 4, // HIGH
            pressAction: {
              id: 'default',
            },
          },
          ios: {
            categoryId: NOTIFICATION_CATEGORIES.REMINDERS,
          },
          data: {
            type: 'streak_warning',
          },
        },
        {
          type: TriggerType.TIMESTAMP,
          timestamp: timestamp, // Explicitly ensure it's an integer
        }
      );

      console.log('[PushNotificationService] Streak warning scheduled for 8 PM');
    } catch (error) {
      console.error('[PushNotificationService] Error scheduling streak warning:', error);
    }
  }

  /**
   * Cancel streak warning (called when daily challenge is completed)
   */
  async cancelStreakWarning(): Promise<void> {
    if (!this.notifee) return;

    try {
      await this.notifee.cancelTriggerNotification('streak_warning');
    } catch (error) {
      // Ignore - notification might not exist
    }
  }

  /**
   * Display a local notification immediately
   */
  async displayLocalNotification(
    title: string,
    body: string,
    category: NotificationCategory,
    data?: Record<string, any>
  ): Promise<void> {
    if (!this.notifee) {
      console.log(`[PushNotificationService] Would display: ${title} - ${body}`);
      return;
    }

    try {
      await this.notifee.displayNotification({
        title,
        body,
        android: {
          channelId: category,
          smallIcon: 'ic_notification',
          pressAction: {
            id: 'default',
          },
        },
        ios: {
          categoryId: category,
        },
        data,
      });
    } catch (error) {
      console.error('[PushNotificationService] Error displaying notification:', error);
    }
  }

  /**
   * Send push notification via Supabase Edge Function
   * This is for server-side initiated notifications
   */
  async sendPushViaServer(
    userId: string,
    title: string,
    body: string,
    category: NotificationCategory,
    data?: Record<string, any>
  ): Promise<{ success: boolean; error?: string }> {
    try {
      const { data: result, error } = await supabase.functions.invoke('send-push-notification', {
        body: {
          userId,
          title,
          body,
          category,
          data,
        },
      });

      if (error) throw error;

      return { success: true };
    } catch (error: any) {
      console.error('[PushNotificationService] Error sending push via server:', error);
      return { success: false, error: error.message || 'Failed to send push notification' };
    }
  }

  /**
   * Unregister device (call on logout)
   */
  async unregisterDevice(): Promise<void> {
    if (!this.currentUserId || !this.deviceToken) return;

    try {
      // Mark token as revoked
      await supabase
        .from('device_tokens')
        .update({ status: 'revoked' })
        .eq('user_id', this.currentUserId)
        .eq('token', this.deviceToken);

      // Clear local storage
      pushStorage.delete(DEVICE_TOKEN_KEY);
      this.deviceToken = null;

      // Cancel all scheduled notifications
      await this.cancelScheduledReminders();
      await this.cancelStreakWarning();
    } catch (error) {
      console.error('[PushNotificationService] Error unregistering device:', error);
    }
  }

  /**
   * Check if push notifications are enabled
   */
  isPushEnabled(): boolean {
    return pushStorage.getString(PUSH_PERMISSION_KEY) === 'true';
  }

  /**
   * Get current device token
   */
  getDeviceTokenSync(): string | null {
    return this.deviceToken;
  }
}

export const pushNotificationService = new PushNotificationService();

