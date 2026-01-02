import { createMMKV } from 'react-native-mmkv';
import { supabase } from './supabase';
import { supabaseWorkoutService } from './SupabaseWorkoutService';

// Create separate MMKV stores for different data types
const profileStorage = createMMKV({ id: 'profile-cache' });

// Cache keys
const CACHE_KEYS = {
  PROFILE: 'user_profile',
  ACHIEVEMENTS: 'achievements',
  STREAKS: 'streaks',
  FRIENDS: 'friends_list',
  LAST_FETCH: 'last_fetch_times',
};

// Cache TTL in milliseconds
const CACHE_TTL = {
  PROFILE: 5 * 60 * 1000,      // 5 minutes
  ACHIEVEMENTS: 2 * 60 * 1000,  // 2 minutes (changes with workouts)
  STREAKS: 2 * 60 * 1000,       // 2 minutes
  FRIENDS: 5 * 60 * 1000,       // 5 minutes
};

// Type definitions
export interface CachedProfile {
  id: string;
  height: number | null;
  weight: number | null;
  gender: string | null;
  age: number | null;
  avatar_url: string | null;
  username: string | null;
  email: string | null;
}

export interface CachedAchievement {
  exerciseId: string;
  exerciseName: string;
  runningTotal: number;
  oneSetMax: number;
  oneSetMaxDate: string | null;
  singleDayMax: number;
  singleDayMaxDate: string | null;
  lastUpdated: number;
}

export interface CachedStreaks {
  current: number;
  longest: number;
  isFrozen: boolean;
  lastStreakCount: number;
}

export interface CachedFriend {
  id: string;
  username: string;
  avatar_url: string | null;
  streak: number;
}

interface LastFetchTimes {
  profile?: number;
  achievements?: number;
  streaks?: number;
  friends?: number;
}

class ProfileCacheService {
  private currentUserId: string | null = null;
  private isFetching: { [key: string]: boolean } = {};
  private fetchPromises: { [key: string]: Promise<any> | null } = {};

  /**
   * Initialize the cache service with a user ID
   */
  initialize(userId: string) {
    // Clear cache if switching users
    if (this.currentUserId && this.currentUserId !== userId) {
      this.clearAllCache();
    }
    this.currentUserId = userId;
  }

  /**
   * Get the cache key with user ID prefix
   */
  private getCacheKey(key: string): string {
    return `${this.currentUserId}_${key}`;
  }

  /**
   * Check if cached data is still valid
   */
  private isCacheValid(cacheType: keyof typeof CACHE_TTL): boolean {
    if (!this.currentUserId) return false;
    if (!profileStorage || typeof profileStorage.getString !== 'function') return false;
    
    try {
      const lastFetchStr = profileStorage.getString(this.getCacheKey(CACHE_KEYS.LAST_FETCH));
      if (!lastFetchStr) return false;
      
      const lastFetch: LastFetchTimes = JSON.parse(lastFetchStr);
      const lastFetchTime = lastFetch[cacheType.toLowerCase() as keyof LastFetchTimes];
      
      if (!lastFetchTime) return false;
      
      return Date.now() - lastFetchTime < CACHE_TTL[cacheType];
    } catch {
      return false;
    }
  }

  /**
   * Update the last fetch time for a cache type
   */
  private updateLastFetchTime(cacheType: keyof typeof CACHE_TTL) {
    if (!profileStorage || typeof profileStorage.set !== 'function') return;
    
    try {
      const lastFetchStr = profileStorage.getString(this.getCacheKey(CACHE_KEYS.LAST_FETCH));
      const lastFetch: LastFetchTimes = lastFetchStr ? JSON.parse(lastFetchStr) : {};
      lastFetch[cacheType.toLowerCase() as keyof LastFetchTimes] = Date.now();
      profileStorage.set(this.getCacheKey(CACHE_KEYS.LAST_FETCH), JSON.stringify(lastFetch));
    } catch (error) {
      console.error('[ProfileCacheService] Error updating last fetch time:', error);
    }
  }

  /**
   * Set cached data
   */
  private setCache<T>(key: string, data: T) {
    try {
      if (profileStorage && typeof profileStorage.set === 'function') {
        profileStorage.set(this.getCacheKey(key), JSON.stringify(data));
      }
    } catch (error) {
      console.error('[ProfileCacheService] Error setting cache:', error);
    }
  }

  /**
   * Get cached data
   */
  private getCache<T>(key: string): T | null {
    try {
      if (profileStorage && typeof profileStorage.getString === 'function') {
        const data = profileStorage.getString(this.getCacheKey(key));
        return data ? JSON.parse(data) : null;
      }
      return null;
    } catch {
      return null;
    }
  }

  // ================== PROFILE DATA ==================

  /**
   * Get profile data - returns cached immediately, refreshes in background
   */
  async getProfile(forceRefresh = false): Promise<{ data: CachedProfile | null; isFromCache: boolean }> {
    if (!this.currentUserId) {
      return { data: null, isFromCache: false };
    }

    const cached = this.getCache<CachedProfile>(CACHE_KEYS.PROFILE);
    const cacheValid = this.isCacheValid('PROFILE');

    // If we have valid cache and not forcing refresh, return cache and refresh in background
    if (cached && cacheValid && !forceRefresh) {
      // Background refresh
      this.refreshProfileInBackground();
      return { data: cached, isFromCache: true };
    }

    // If we have stale cache, return it immediately but also refresh
    if (cached && !forceRefresh) {
      this.refreshProfileInBackground();
      return { data: cached, isFromCache: true };
    }

    // No cache or forced refresh - fetch fresh data
    const freshData = await this.fetchProfile();
    return { data: freshData, isFromCache: false };
  }

  /**
   * Fetch fresh profile data from Supabase
   */
  private async fetchProfile(): Promise<CachedProfile | null> {
    if (!this.currentUserId || this.isFetching['profile']) {
      // Return existing promise if already fetching
      if (this.fetchPromises['profile']) {
        return this.fetchPromises['profile'];
      }
      return null;
    }

    this.isFetching['profile'] = true;

    const fetchPromise = (async () => {
      try {
        const { data, error } = await supabase
          .from('users')
          .select('id, height, weight, gender, age, avatar_url, username, email')
          .eq('id', this.currentUserId!)
          .single();

        if (error) throw error;

        const profile: CachedProfile = {
          id: data.id,
          height: data.height,
          weight: data.weight,
          gender: data.gender,
          age: data.age,
          avatar_url: data.avatar_url,
          username: data.username,
          email: data.email,
        };

        this.setCache(CACHE_KEYS.PROFILE, profile);
        this.updateLastFetchTime('PROFILE');

        return profile;
      } catch (error) {
        console.error('[ProfileCacheService] Error fetching profile:', error);
        return null;
      } finally {
        this.isFetching['profile'] = false;
        this.fetchPromises['profile'] = null;
      }
    })();

    this.fetchPromises['profile'] = fetchPromise;
    return fetchPromise;
  }

  /**
   * Refresh profile in background (fire and forget)
   */
  private refreshProfileInBackground() {
    if (!this.isFetching['profile']) {
      this.fetchProfile().catch(() => {});
    }
  }

  // ================== ACHIEVEMENTS ==================

  /**
   * Get achievements - returns cached immediately, refreshes in background
   */
  async getAchievements(forceRefresh = false): Promise<{ data: CachedAchievement[]; isFromCache: boolean }> {
    if (!this.currentUserId) {
      return { data: [], isFromCache: false };
    }

    const cached = this.getCache<CachedAchievement[]>(CACHE_KEYS.ACHIEVEMENTS);
    const cacheValid = this.isCacheValid('ACHIEVEMENTS');

    if (cached && cached.length > 0 && cacheValid && !forceRefresh) {
      this.refreshAchievementsInBackground();
      return { data: cached, isFromCache: true };
    }

    if (cached && cached.length > 0 && !forceRefresh) {
      this.refreshAchievementsInBackground();
      return { data: cached, isFromCache: true };
    }

    const freshData = await this.fetchAchievements();
    return { data: freshData, isFromCache: false };
  }

  /**
   * Fetch fresh achievements from service
   */
  private async fetchAchievements(): Promise<CachedAchievement[]> {
    if (this.isFetching['achievements']) {
      if (this.fetchPromises['achievements']) {
        return this.fetchPromises['achievements'];
      }
      return [];
    }

    this.isFetching['achievements'] = true;

    const fetchPromise = (async () => {
      try {
        await supabaseWorkoutService.initialize();
        const stats = await supabaseWorkoutService.getAchievements();
        
        this.setCache(CACHE_KEYS.ACHIEVEMENTS, stats);
        this.updateLastFetchTime('ACHIEVEMENTS');

        return stats;
      } catch (error) {
        console.error('[ProfileCacheService] Error fetching achievements:', error);
        return [];
      } finally {
        this.isFetching['achievements'] = false;
        this.fetchPromises['achievements'] = null;
      }
    })();

    this.fetchPromises['achievements'] = fetchPromise;
    return fetchPromise;
  }

  private refreshAchievementsInBackground() {
    if (!this.isFetching['achievements']) {
      this.fetchAchievements().catch(() => {});
    }
  }

  // ================== STREAKS ==================

  /**
   * Get streaks - returns cached immediately, refreshes in background
   */
  async getStreaks(forceRefresh = false): Promise<{ data: CachedStreaks; isFromCache: boolean }> {
    const defaultStreaks: CachedStreaks = { current: 0, longest: 0, isFrozen: false, lastStreakCount: 0 };
    
    if (!this.currentUserId) {
      return { data: defaultStreaks, isFromCache: false };
    }

    const cached = this.getCache<CachedStreaks>(CACHE_KEYS.STREAKS);
    const cacheValid = this.isCacheValid('STREAKS');

    if (cached && cacheValid && !forceRefresh) {
      this.refreshStreaksInBackground();
      return { data: cached, isFromCache: true };
    }

    if (cached && !forceRefresh) {
      this.refreshStreaksInBackground();
      return { data: cached, isFromCache: true };
    }

    const freshData = await this.fetchStreaks();
    return { data: freshData, isFromCache: false };
  }

  /**
   * Fetch fresh streaks from service
   */
  private async fetchStreaks(): Promise<CachedStreaks> {
    const defaultStreaks: CachedStreaks = { current: 0, longest: 0, isFrozen: false, lastStreakCount: 0 };

    if (this.isFetching['streaks']) {
      if (this.fetchPromises['streaks']) {
        return this.fetchPromises['streaks'];
      }
      return defaultStreaks;
    }

    this.isFetching['streaks'] = true;

    const fetchPromise = (async () => {
      try {
        await supabaseWorkoutService.initialize();
        const [streakData, longest] = await Promise.all([
          supabaseWorkoutService.getDailyStreak(),
          supabaseWorkoutService.getLongestStreak(),
        ]);

        const streaks: CachedStreaks = {
          current: streakData.count,
          longest,
          isFrozen: streakData.isFrozen,
          lastStreakCount: streakData.lastStreakCount,
        };

        this.setCache(CACHE_KEYS.STREAKS, streaks);
        this.updateLastFetchTime('STREAKS');

        return streaks;
      } catch (error) {
        console.error('[ProfileCacheService] Error fetching streaks:', error);
        return defaultStreaks;
      } finally {
        this.isFetching['streaks'] = false;
        this.fetchPromises['streaks'] = null;
      }
    })();

    this.fetchPromises['streaks'] = fetchPromise;
    return fetchPromise;
  }

  private refreshStreaksInBackground() {
    if (!this.isFetching['streaks']) {
      this.fetchStreaks().catch(() => {});
    }
  }

  // ================== FRIENDS ==================

  /**
   * Get friends list - returns cached immediately, refreshes in background
   */
  async getFriends(forceRefresh = false): Promise<{ data: CachedFriend[]; isFromCache: boolean }> {
    if (!this.currentUserId) {
      return { data: [], isFromCache: false };
    }

    const cached = this.getCache<CachedFriend[]>(CACHE_KEYS.FRIENDS);
    const cacheValid = this.isCacheValid('FRIENDS');

    if (cached && cacheValid && !forceRefresh) {
      this.refreshFriendsInBackground();
      return { data: cached, isFromCache: true };
    }

    if (cached && !forceRefresh) {
      this.refreshFriendsInBackground();
      return { data: cached, isFromCache: true };
    }

    const freshData = await this.fetchFriends();
    return { data: freshData, isFromCache: false };
  }

  /**
   * Fetch fresh friends list
   */
  private async fetchFriends(): Promise<CachedFriend[]> {
    if (this.isFetching['friends']) {
      if (this.fetchPromises['friends']) {
        return this.fetchPromises['friends'];
      }
      return [];
    }

    this.isFetching['friends'] = true;

    const fetchPromise = (async () => {
      try {
        const { socialService } = await import('./SocialService');
        await socialService.initialize(this.currentUserId!);
        const friends = await socialService.getFriends();

        const cachedFriends: CachedFriend[] = friends.map(f => ({
          id: f.id,
          username: f.username,
          avatar_url: f.avatar_url || null,
          streak: f.streak || 0,
        }));

        this.setCache(CACHE_KEYS.FRIENDS, cachedFriends);
        this.updateLastFetchTime('FRIENDS');

        return cachedFriends;
      } catch (error) {
        console.error('[ProfileCacheService] Error fetching friends:', error);
        return [];
      } finally {
        this.isFetching['friends'] = false;
        this.fetchPromises['friends'] = null;
      }
    })();

    this.fetchPromises['friends'] = fetchPromise;
    return fetchPromise;
  }

  private refreshFriendsInBackground() {
    if (!this.isFetching['friends']) {
      this.fetchFriends().catch(() => {});
    }
  }

  // ================== PRELOADING ==================

  /**
   * Preload all profile-related data in background
   * Call this from HomeScreen after initial load
   */
  async preloadAll() {
    if (!this.currentUserId) return;

    // Fire all fetches in parallel, don't await
    Promise.all([
      this.getProfile(),
      this.getAchievements(),
      this.getStreaks(),
      this.getFriends(),
    ]).catch(error => {
      console.error('[ProfileCacheService] Error preloading:', error);
    });
  }

  // ================== CACHE INVALIDATION ==================

  /**
   * Invalidate specific cache
   */
  invalidateCache(cacheType?: 'profile' | 'achievements' | 'streaks' | 'friends') {
    if (!this.currentUserId) return;
    if (!profileStorage || typeof profileStorage.getString !== 'function') return;

    try {
      const lastFetchStr = profileStorage.getString(this.getCacheKey(CACHE_KEYS.LAST_FETCH));
      const lastFetch: LastFetchTimes = lastFetchStr ? JSON.parse(lastFetchStr) : {};

      if (cacheType) {
        // Invalidate specific cache
        lastFetch[cacheType as keyof LastFetchTimes] = 0;
      } else {
        // Invalidate all
        lastFetch.profile = 0;
        lastFetch.achievements = 0;
        lastFetch.streaks = 0;
        lastFetch.friends = 0;
      }

      if (typeof profileStorage.set === 'function') {
        profileStorage.set(this.getCacheKey(CACHE_KEYS.LAST_FETCH), JSON.stringify(lastFetch));
      }
    } catch (error) {
      console.error('[ProfileCacheService] Error invalidating cache:', error);
    }
  }

  /**
   * Clear all cached data (on logout)
   */
  clearAllCache() {
    if (!this.currentUserId) return;

    try {
      // Safety check - ensure profileStorage is initialized
      if (profileStorage && typeof profileStorage.delete === 'function') {
        profileStorage.delete(this.getCacheKey(CACHE_KEYS.PROFILE));
        profileStorage.delete(this.getCacheKey(CACHE_KEYS.ACHIEVEMENTS));
        profileStorage.delete(this.getCacheKey(CACHE_KEYS.STREAKS));
        profileStorage.delete(this.getCacheKey(CACHE_KEYS.FRIENDS));
        profileStorage.delete(this.getCacheKey(CACHE_KEYS.LAST_FETCH));
      }
    } catch (error) {
      console.error('[ProfileCacheService] Error clearing cache:', error);
    }
  }

  /**
   * Check if we have any cached data (for skeleton decision)
   */
  hasCachedData(cacheType: 'profile' | 'achievements' | 'streaks' | 'friends'): boolean {
    if (!this.currentUserId) return false;

    const keyMap = {
      profile: CACHE_KEYS.PROFILE,
      achievements: CACHE_KEYS.ACHIEVEMENTS,
      streaks: CACHE_KEYS.STREAKS,
      friends: CACHE_KEYS.FRIENDS,
    };

    const data = this.getCache<any>(keyMap[cacheType]);
    return data !== null && (Array.isArray(data) ? data.length > 0 : true);
  }
}

export const profileCacheService = new ProfileCacheService();

