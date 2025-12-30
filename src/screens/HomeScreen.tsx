import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  StatusBar,
  TouchableOpacity,
  Dimensions,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { RootStackParamList, TabParamList } from '../../App';
import type { CompositeNavigationProp } from '@react-navigation/native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { UI_COLORS, EXERCISES } from '../utils/constants';
import { supabaseWorkoutService } from '../services/SupabaseWorkoutService';
import { dailyChallengeService } from '../services/DailyChallengeService';
import GradientBackground from '../components/GradientBackground';
import SwipeableScreen from '../components/SwipeableScreen';
import { useAuth } from '../contexts/AuthContext';
import StreakCalendarModal from '../components/StreakCalendarModal';
import StreakCelebrationModal from '../components/StreakCelebrationModal';
import { socialService } from '../services/SocialService';
import NotificationDropdown from '../components/NotificationDropdown';
import { notificationService } from '../services/NotificationService';
import { pushNotificationService } from '../services/PushNotificationService';
import { notificationPreferencesService } from '../services/NotificationPreferencesService';
import { Notification } from '../types/supabase';
import { profileCacheService } from '../services/ProfileCacheService';

type HomeScreenNavigationProp = CompositeNavigationProp<
  BottomTabNavigationProp<TabParamList, 'Home'>,
  NativeStackNavigationProp<RootStackParamList>
>;

const { width: screenWidth } = Dimensions.get('window');
// Calculate width: screen width - (left padding 20 + right padding 20 + gaps between 5 cards: 4 gaps * 12)
const EXERCISE_CARD_WIDTH = (screenWidth - 20 - 20 - (4 * 12)) / 5;

const HomeScreen: React.FC = () => {
  const navigation = useNavigation<HomeScreenNavigationProp>();
  const { user, refreshUser, isAuthenticated } = useAuth();
  const [dailyStreak, setDailyStreak] = useState<{ count: number; isFrozen: boolean; lastStreakCount: number }>({
    count: 0,
    isFrozen: false,
    lastStreakCount: 0,
  });
  const [hasDailyChallenge, setHasDailyChallenge] = useState<boolean>(false);
  const [isTodayCompleted, setIsTodayCompleted] = useState<boolean>(false);
  const [showCelebration, setShowCelebration] = useState<boolean>(false);
  const [showCalendar, setShowCalendar] = useState<boolean>(false);
  const previousCompletionStateRef = useRef<boolean | undefined>(undefined);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [showNotifications, setShowNotifications] = useState<boolean>(false);
  const [dailyChallenges, setDailyChallenges] = useState<Array<{
    id: string;
    exerciseName: string;
    targetReps: number | null;
    progress: number;
    isCompleted: boolean;
  }>>([]);
  const [isDailyGoalsExpanded, setIsDailyGoalsExpanded] = useState<boolean>(false);

  const username = user?.username || user?.email?.split('@')[0] || 'User';

  const loadProfileData = useCallback(async () => {
    try {
      // User must be authenticated to access this screen
      if (!isAuthenticated || !user?.id) {
        console.warn('[HomeScreen] User not authenticated, this should not happen');
        return;
      }

      // Load from Supabase
      await supabaseWorkoutService.initialize();
      await socialService.initialize();
      
      const streak = await supabaseWorkoutService.getDailyStreak();
      setDailyStreak(streak);
      
      // Check if there's an active daily challenge
      const dailyChallenge = await dailyChallengeService.getDailyChallenge();
      setHasDailyChallenge(dailyChallenge !== null);

      // Check if today's challenge is completed
      const completed = await supabaseWorkoutService.isTodayChallengeCompleted();
      setIsTodayCompleted(completed);
      // Initialize previous state on first load if not set
      if (previousCompletionStateRef.current === undefined) {
        previousCompletionStateRef.current = completed;
      }

      // Load daily challenges
      let resolvedChallenges: Array<{
        id: string;
        exerciseName: string;
        targetReps: number | null;
        progress: number;
        isCompleted: boolean;
      }> = [];
      
      try {
        const challenges = await socialService.getActiveChallengesForUser();
        const dailyChallenges = challenges.filter(c => c.id?.startsWith('daily_'));
        
        if (dailyChallenges.length > 0) {
          // Fetch today's workouts ONCE (not per challenge)
          const today = new Date();
          const workouts = await supabaseWorkoutService.getWorkoutsForDate(today);
          
          // Calculate progress for each daily challenge using the same workouts array
          resolvedChallenges = dailyChallenges.map((challenge) => {
            const exerciseSlug = challenge.exercise?.slug || '';
            
            if (!exerciseSlug) {
              console.warn('[HomeScreen] Daily challenge missing exercise slug:', challenge.id);
              return null;
            }
            
            // Filter workouts for this exercise and sum reps
            const progress = workouts
              .filter(w => w.exerciseId === exerciseSlug)
              .reduce((sum, w) => sum + w.value, 0);
            
            const targetReps = challenge.target_reps || null;
            const isCompleted = targetReps ? progress >= targetReps : false;
            
            if (__DEV__) {
              console.log(`[HomeScreen] Daily challenge progress - ${exerciseSlug}: ${progress}/${targetReps || 'N/A'} (${isCompleted ? 'completed' : 'in progress'})`);
            }
            
            return {
              id: challenge.id,
              exerciseName: challenge.exercise?.name || 'Unknown',
              targetReps,
              progress,
              isCompleted,
            };
          }).filter((c): c is NonNullable<typeof c> => c !== null); // Remove nulls
          
          setDailyChallenges(resolvedChallenges);
        } else {
          setDailyChallenges([]);
        }
      } catch (challengeError) {
        console.error('[HomeScreen] Error loading daily challenges:', challengeError);
        setDailyChallenges([]);
      }

      // Check if user has daily challenge, if not, create setup notification
      if (resolvedChallenges.length === 0 && user?.id) {
        try {
          await notificationService.initialize(user.id);
          await notificationService.createDailyChallengeSetupNotification(user.id);
        } catch (notifError) {
          console.error('[HomeScreen] Error creating daily challenge setup notification:', notifError);
        }
      }

      // Schedule streak warning if daily challenge is not completed
      // This will send a notification at 8 PM if the challenge isn't done
      if (resolvedChallenges.length > 0 && user?.id) {
        try {
          await pushNotificationService.initialize(user.id);
          const isCompleted = await supabaseWorkoutService.isTodayChallengeCompleted();
          
          if (!isCompleted) {
            // Schedule 8 PM warning
            await pushNotificationService.scheduleStreakWarning();
          } else {
            // Cancel warning if already completed
            await pushNotificationService.cancelStreakWarning();
          }
        } catch (pushError) {
          console.error('[HomeScreen] Error scheduling streak warning:', pushError);
        }
      }
    } catch (error) {
      console.error('[HomeScreen] Error loading profile data:', error);
    }
  }, [user?.id, isAuthenticated]);

  const checkForCompletion = useCallback(async () => {
    try {
      if (!isAuthenticated || !user?.id) {
        return;
      }

      // Add a small delay to ensure database updates are committed
      await new Promise<void>(resolve => setTimeout(() => resolve(), 500));
      
      await supabaseWorkoutService.initialize();
      const completed = await supabaseWorkoutService.isTodayChallengeCompleted();
      
      // Store the previous state before updating
      const wasCompleted = previousCompletionStateRef.current;
      
      // Removed verbose logging to prevent log spam
      
      // If it was not completed before but is now, show celebration
      // Only show if we have a previous state to compare (not on initial load)
      if (wasCompleted !== undefined && !wasCompleted && completed) {
        console.log('[HomeScreen] 🎉 Daily challenge just completed! Showing celebration.');
        setShowCelebration(true);
      }
      
      setIsTodayCompleted(completed);
      previousCompletionStateRef.current = completed;
    } catch (error) {
      console.error('[HomeScreen] Error checking completion:', error);
    }
  }, [isAuthenticated]);

  const loadNotifications = useCallback(async () => {
    try {
      await notificationService.initialize(user?.id);
      const notifs = await notificationService.getNotifications();
      setNotifications(notifs);
    } catch (error) {
      console.error('[HomeScreen] Error loading notifications:', error);
    }
  }, [user?.id]);

  const handleNotificationDismiss = useCallback((notificationId: string) => {
    // Optimistically update UI
    // Note: NotificationDropdown already calls dismissNotification() to update the database
    // We just need to update the local state here
    setNotifications(prev => prev.filter(n => n.id !== notificationId));
    
    // Don't reload immediately - let the next focus event handle refresh
    // This avoids race conditions with DB propagation
  }, []);

  // Load profile data on mount only
  useEffect(() => {
    const initializeAndPreload = async () => {
      await loadProfileData();
      await loadNotifications();
      
      // Preload profile/friends data for other screens in background
      // This gives instant navigation feel when user taps Profile or Friends
      if (user?.id) {
        profileCacheService.initialize(user.id);
        profileCacheService.preloadAll(); // Fire and forget
      }
    };
    
    initializeAndPreload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // Only run on mount

  // Automatically register device for push notifications if enabled
  useEffect(() => {
    const setupPushNotifications = async () => {
      if (!isAuthenticated || !user?.id) {
        return;
      }

      try {
        // Initialize push notification service
        await pushNotificationService.initialize(user.id);
        
        // Check if push notifications are enabled in preferences
        const preferences = await notificationPreferencesService.getPreferences();
        
        // If push is enabled, automatically register device
        if (preferences?.push_enabled) {
          console.log('[HomeScreen] Push notifications enabled - registering device...');
          const result = await pushNotificationService.registerDevice();
          if (result.success) {
            console.log('[HomeScreen] ✅ Device registered for push notifications');
          } else {
            console.warn('[HomeScreen] ⚠️ Failed to register device:', result.error);
          }
        } else {
          console.log('[HomeScreen] Push notifications not enabled in preferences - skipping device registration');
        }
      } catch (error) {
        console.error('[HomeScreen] Error setting up push notifications:', error);
      }
    };
    
    // Run after a short delay to ensure other services are initialized
    const timer = setTimeout(() => {
      setupPushNotifications();
    }, 1000);
    
    return () => clearTimeout(timer);
  }, [isAuthenticated, user?.id]);

  // Reload when screen comes into focus to check for:
  // 1. Daily challenge changes (new/modified challenges)
  // 2. Exercise activity (progress bars update)
  // 3. Notifications
  // 4. Streak achievement (daily goal completed)
  // 5. Streak counter updates
  // Using navigation.addListener for more reliable focus detection in nested navigators
  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', () => {
      console.log('[HomeScreen] Focus event received - refreshing all data');
      
      const refresh = async () => {
        try {
          // Refresh user data to pick up any profile changes (like username updates)
          await refreshUser();
          
          // Check and process expired challenges (backup to cron job)
          await socialService.checkExpiredChallenges();
          
          // Check for completion first, then load profile data
          // This ensures we detect the completion change before updating the state
          await checkForCompletion();
          
          // Load all profile data (daily challenges, streak, progress bars)
          await loadProfileData();
          
          // Load notifications
          await loadNotifications();
          
          console.log('[HomeScreen] Focus refresh completed');
        } catch (error) {
          console.error('[HomeScreen] Error during focus refresh:', error);
        }
      };
      
      refresh();
    });

    return unsubscribe;
  }, [navigation, refreshUser, checkForCompletion, loadProfileData, loadNotifications]);

  const handleExercisePress = (exerciseId: string) => {
    if (exerciseId === 'squat') {
      navigation.navigate('PhonePlacementGuide', { exerciseType: 'squats' });
    } else if (exerciseId === 'pushup') {
      navigation.navigate('PhonePlacementGuide', { exerciseType: 'pushups' });
    }
  };

  const getExerciseIcon = (exerciseId: string) => {
    // Minimal outline style icons for each exercise
    switch (exerciseId) {
      case 'squat':
        return 'body-outline'; // Body/person icon for squats
      case 'pushup':
        return 'fitness-outline'; // Fitness icon for push-ups
      default:
        return 'ellipse-outline';
    }
  };

  return (
    <GradientBackground>
      <SwipeableScreen currentTab="Home">
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={UI_COLORS.PRIMARY} />

        <View style={styles.content}>
        {/* Welcome Message */}
        <View style={styles.welcomeSection}>
          <Text style={styles.welcomeText}>Welcome, {username}!</Text>
          <TouchableOpacity
            style={styles.notificationIcon}
            onPress={() => setShowNotifications(true)}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Ionicons name="notifications-outline" size={24} color={UI_COLORS.DARK} />
            {notifications.filter(n => !n.read).length > 0 && (
              <View style={styles.notificationBadge}>
                <Text style={styles.notificationBadgeText}>
                  {notifications.filter(n => !n.read).length}
                </Text>
              </View>
            )}
          </TouchableOpacity>
        </View>

        {/* Main Action Buttons */}
        <View style={styles.buttonsSection}>
          {/* Main Record Workout Button */}
          <TouchableOpacity
            style={styles.mainButton}
            onPress={() => navigation.navigate('Camera')}
            activeOpacity={0.8}
          >
            <Ionicons name="videocam" size={48} color="white" />
            <Text style={styles.mainButtonText}>Record Workout</Text>
          </TouchableOpacity>


          {/* Secondary Buttons */}
          <View style={styles.secondaryButtonsContainer}>
            <TouchableOpacity
              style={[
                styles.secondaryButton,
                hasDailyChallenge && styles.secondaryButtonActive
              ]}
              onPress={() => {
                navigation.navigate('DailyChallenge');
              }}
              activeOpacity={0.8}
            >
              <Ionicons 
                name={hasDailyChallenge ? "trophy" : "trophy-outline"} 
                size={28} 
                color={hasDailyChallenge ? UI_COLORS.GOLD : UI_COLORS.PRIMARY} 
              />
              <View style={styles.secondaryButtonTextContainer}>
                <Text style={styles.secondaryButtonTextLine}>
                  Daily
                </Text>
                <Text style={styles.secondaryButtonTextLine}>
                  Challenge
                </Text>
                {hasDailyChallenge && (
                  <Text style={styles.activeLabel}>active</Text>
                )}
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.secondaryButton}
              onPress={() => {
                // Navigate to Friends tab
                navigation.navigate('Friends');
              }}
              activeOpacity={0.8}
            >
              <Ionicons name="people-outline" size={28} color={UI_COLORS.PRIMARY} />
              <View style={styles.secondaryButtonTextContainer}>
                <Text style={styles.secondaryButtonTextLine}>Challenge</Text>
                <Text style={styles.secondaryButtonTextLine}>a Friend</Text>
              </View>
            </TouchableOpacity>
          </View>
        </View>

        {/* Spacing between Record Workout and secondary buttons */}
        <View style={styles.buttonSpacing} />

        {/* Daily Goals Section - Always visible */}
        <View style={styles.dailyGoalsSection}>
          {dailyChallenges.length > 0 ? (() => {
            // Calculate overall progress using weighted average by target reps
            // Each goal's completion is capped at 100% (extra reps don't count)
            const totalTargets = dailyChallenges.reduce((sum, c) => sum + (c.targetReps || 0), 0);
            const overallProgressPercent = totalTargets > 0
              ? dailyChallenges.reduce((sum, challenge) => {
                  if (!challenge.targetReps) return sum;
                  // Cap each goal's completion at 100%
                  const goalCompletion = Math.min(100, (challenge.progress / challenge.targetReps) * 100);
                  // Weight by target reps: (completion% / 100) * targetReps
                  return sum + (goalCompletion / 100) * challenge.targetReps;
                }, 0) / totalTargets * 100
              : 0;
            const allCompleted = dailyChallenges.every(c => c.isCompleted);
            
            // Get progress bar color based on completion
            const getProgressColor = (percent: number) => {
              if (percent >= 100) return UI_COLORS.SUCCESS;
              if (percent >= 75) return UI_COLORS.WARNING;
              if (percent >= 50) return '#3B82F6'; // Blue
              if (percent >= 25) return '#8B5CF6'; // Purple
              return UI_COLORS.PRIMARY;
            };
            
            return (
              <TouchableOpacity
                style={[styles.dailyGoalsCard, allCompleted && styles.dailyGoalsCardCompleted]}
                onPress={() => setIsDailyGoalsExpanded(!isDailyGoalsExpanded)}
                activeOpacity={0.7}
              >
                {/* Overall Progress */}
                <View style={styles.dailyGoalsOverallProgress}>
                  <View style={styles.dailyGoalsOverallHeader}>
                    <View style={styles.dailyGoalsTitleContainer}>
                      <Ionicons name="trophy" size={22} color={UI_COLORS.GOLD} style={styles.trophyIcon} />
                      <Text style={styles.dailyGoalsTitle}>DAILY GOALS</Text>
                    </View>
                    <View style={styles.progressPercentageContainer}>
                      <Text style={[styles.progressPercentage, { color: getProgressColor(overallProgressPercent) }]}>
                        {Math.round(overallProgressPercent)}%
                      </Text>
                    </View>
                  </View>
                  <View style={styles.progressBarContainer}>
                    <View style={[
                      styles.progressBar, 
                      { 
                        width: `${Math.max(overallProgressPercent, 2)}%`,
                        backgroundColor: '#3B82F6' // Blue for overall completion bar
                      }
                    ]} />
                  </View>
                </View>
                
                {/* Individual Exercise Progress (shown when expanded) */}
                {isDailyGoalsExpanded && (
                  <View style={styles.dailyGoalsExpandedContent}>
                    {dailyChallenges.map((challenge, index) => {
                      const progressPercent = challenge.targetReps 
                        ? Math.min(100, (challenge.progress / challenge.targetReps) * 100)
                        : 0;
                      // Ensure minimum 2% width to show the bar is active even at 0
                      const displayPercent = Math.max(progressPercent, 2);
                      
                      return (
                        <View key={challenge.id} style={[styles.dailyChallengeItem, index > 0 && styles.dailyChallengeItemSpacing]}>
                          <View style={styles.dailyChallengeHeader}>
                            <View style={styles.dailyChallengeInfo}>
                              <Text style={styles.dailyChallengeName}>
                                {challenge.exerciseName}
                              </Text>
                            </View>
                            <View style={styles.dailyChallengeHeaderRight}>
                              <Text style={[styles.progressText, challenge.isCompleted && styles.progressTextCompleted]}>
                                {challenge.progress} / {challenge.targetReps || '∞'} reps
                              </Text>
                              {challenge.isCompleted && (
                                <View style={styles.completionBadge}>
                                  <Text style={styles.completionBadgeEmoji}>✅</Text>
                                </View>
                              )}
                            </View>
                          </View>
                          <View style={styles.dailyChallengeProgress}>
                            <View style={styles.progressBarContainer}>
                              <View style={[
                                styles.progressBar, 
                                { 
                                  width: `${displayPercent}%`,
                                  backgroundColor: UI_COLORS.DANGER // Red for individual exercise bars
                                }
                              ]} />
                            </View>
                          </View>
                        </View>
                      );
                    })}
                  </View>
                )}
                
                {/* Chevron at bottom right */}
                <View style={styles.chevronContainer}>
                  <Ionicons 
                    name={isDailyGoalsExpanded ? "chevron-up" : "chevron-down"} 
                    size={20} 
                    color={UI_COLORS.DARK} 
                  />
                </View>
              </TouchableOpacity>
            );
          })() : (
            // No daily challenge set up - show setup prompt
            <TouchableOpacity
              style={styles.dailyGoalsCard}
              onPress={() => navigation.navigate('DailyChallenge')}
              activeOpacity={0.7}
            >
              <View style={styles.dailyGoalsOverallProgress}>
                <View style={styles.dailyGoalsOverallHeader}>
                  <View style={styles.dailyGoalsTitleContainer}>
                    <Ionicons name="trophy-outline" size={22} color={UI_COLORS.PRIMARY} style={styles.trophyIcon} />
                    <Text style={styles.dailyGoalsTitle}>DAILY GOALS</Text>
                  </View>
                  <View style={styles.progressPercentageContainer}>
                    <Text style={[styles.progressPercentage, { color: UI_COLORS.PRIMARY }]}>
                      0%
                    </Text>
                  </View>
                </View>
                <View style={styles.progressBarContainer}>
                  <View style={[
                    styles.progressBar, 
                    { 
                      width: '2%',
                      backgroundColor: UI_COLORS.PRIMARY
                    }
                  ]} />
                </View>
                <View style={styles.setupPromptContainer}>
                  <Ionicons name="add-circle-outline" size={20} color={UI_COLORS.PRIMARY} />
                  <Text style={styles.setupPromptText}>
                    Set up your daily challenge to start tracking your progress
                  </Text>
                </View>
              </View>
            </TouchableOpacity>
          )}
        </View>

        {/* Streak Section - Always visible */}
        <View style={styles.streakSection}>
          <TouchableOpacity
            style={styles.streakContainer}
            onPress={() => setShowCalendar(true)}
            activeOpacity={0.7}
          >
            <Ionicons 
              name={(dailyStreak.isFrozen || (dailyStreak.count === 0 && dailyStreak.lastStreakCount > 0)) ? "close-outline" : "flame"} 
              size={24} 
              color={(dailyStreak.isFrozen || (dailyStreak.count === 0 && dailyStreak.lastStreakCount > 0)) ? '#999' : (isTodayCompleted ? UI_COLORS.DANGER : '#999')} 
            />
            <Text style={[
              styles.streakText,
              (dailyStreak.isFrozen || !isTodayCompleted || dailyStreak.count === 0) && styles.streakTextGrayed
            ]}>
              {(dailyStreak.isFrozen || (dailyStreak.count === 0 && dailyStreak.lastStreakCount > 0))
                ? `${dailyStreak.lastStreakCount} Day Winning Streak`
                : dailyStreak.count > 0 
                  ? `${dailyStreak.count} Day Winning Streak`
                  : 'No current streak'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Available Exercises Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Available Exercises</Text>
          
          <View style={styles.exercisesWrapper}>
            <View style={styles.exercisesContainer}>
              {EXERCISES.filter(exercise => exercise.id === 'squat' || exercise.id === 'pushup').map((exercise) => (
                <TouchableOpacity
                  key={exercise.id}
                  style={styles.exerciseCard}
                  onPress={() => handleExercisePress(exercise.id)}
                  activeOpacity={0.7}
                >
                  {/* Exercise Name */}
                  <Text style={styles.exerciseName}>
                    {exercise.name}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
          
          <Text style={styles.moreExercisesNote}>More exercises coming soon</Text>
        </View>
      </View>
    </SafeAreaView>
      </SwipeableScreen>

      {/* Streak Calendar Modal */}
      <StreakCalendarModal
        visible={showCalendar}
        onClose={() => setShowCalendar(false)}
      />

      {/* Streak Celebration Modal */}
      <StreakCelebrationModal
        visible={showCelebration}
        onClose={() => setShowCelebration(false)}
        streakCount={dailyStreak.count}
      />

      {/* Notification Dropdown */}
      <NotificationDropdown
        visible={showNotifications}
        notifications={notifications}
        onClose={() => setShowNotifications(false)}
        onNotificationClick={(notification) => {
          // Handle navigation based on notification type
          switch (notification.type) {
            // Achievement notifications -> Profile
            case 'new_personal_record':
            case 'new_streak_record':
            case 'weekly_summary':
              navigation.navigate('Profile');
              break;

            // Challenge win -> Friends (social challenges)
            case 'social_challenge_win':
            case 'challenge_completed':
            case 'friend_challenge':
            case 'opponent_progress':
            case 'group_challenge_created':
              navigation.navigate('Friends');
              break;

            // Workout complete -> Diary
            case 'workout_complete':
              navigation.navigate('Diary');
              break;

            // Streak warning -> Camera (start workout)
            case 'streak_warning':
            case 'daily_reminder':
              navigation.navigate('Camera');
              break;

            // Daily challenge setup -> Daily Challenge screen
            case 'daily_challenge_setup':
              navigation.navigate('DailyChallenge');
              break;

            // Group added -> Friends
            case 'group_added':
            case 'friend_request_accepted':
              navigation.navigate('Friends');
              break;

            // Default: based on data or Friends
            default:
              if (notification.data?.challenge_id) {
                navigation.navigate('Friends');
              } else if (notification.data?.group_id) {
                navigation.navigate('Friends');
              } else {
                navigation.navigate('Friends');
              }
          }
        }}
        onDismiss={handleNotificationDismiss}
      />
    </GradientBackground>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  content: {
    flex: 1,
    padding: 16,
    justifyContent: 'space-between',
  },
  welcomeSection: {
    marginBottom: 12,
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    position: 'relative',
    width: '100%',
  },
  welcomeText: {
    fontSize: 20,
    fontWeight: '700',
    color: UI_COLORS.DARK,
    textShadowColor: UI_COLORS.PRIMARY + '30',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 4,
    lineHeight: 24, // Match icon height for alignment
  },
  notificationIcon: {
    position: 'absolute',
    right: 20,
    top: '50%',
    marginTop: -12, // Half of icon height (24/2) to center vertically
    width: 40,
    height: 24,
    justifyContent: 'center',
    alignItems: 'center',
  },
  notificationBadge: {
    position: 'absolute',
    top: -2,
    right: -2,
    backgroundColor: UI_COLORS.DANGER,
    borderRadius: 10,
    minWidth: 20,
    height: 20,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 6,
  },
  notificationBadgeText: {
    color: 'white',
    fontSize: 12,
    fontWeight: 'bold',
  },
  streakSection: {
    marginBottom: 16,
    alignItems: 'center',
  },
  streakContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFF5E6',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 25,
    borderWidth: 2,
    borderColor: UI_COLORS.WARNING,
    shadowColor: UI_COLORS.WARNING,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 4,
    alignSelf: 'center', // Prevent expanding to full width
  },
  streakText: {
    fontSize: 14,
    fontWeight: '700',
    color: UI_COLORS.WARNING,
  },
  streakTextGrayed: {
    color: '#999',
  },
  buttonsSection: {
    marginBottom: 0,
  },
  buttonSpacing: {
    height: 30,
  },
  mainButton: {
    backgroundColor: '#FF6B35', // Orange color
    borderRadius: 20,
    paddingVertical: 40,
    paddingHorizontal: 24,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 12,
    marginBottom: 12,
    minHeight: 120, // About 1/3 of typical screen height
    shadowColor: '#FF6B35',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 8,
    borderWidth: 2,
    borderColor: '#FF8C5A', // Lighter orange border
  },
  mainButtonText: {
    fontSize: 24,
    fontWeight: 'bold',
    color: 'white',
  },
  secondaryButtonsContainer: {
    flexDirection: 'row',
    gap: 12,
  },
  secondaryButton: {
    flex: 1,
    backgroundColor: 'white',
    borderRadius: 16,
    padding: 16,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
    minHeight: 90,
    borderWidth: 2,
    borderColor: UI_COLORS.SECONDARY,
    shadowColor: UI_COLORS.SECONDARY,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
    elevation: 3,
  },
  secondaryButtonActive: {
    borderColor: UI_COLORS.GOLD,
    borderWidth: 3,
  },
  secondaryButtonTextContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryButtonText: {
    fontSize: 12,
    fontWeight: '700',
    color: UI_COLORS.SECONDARY,
  },
  secondaryButtonTextLine: {
    fontSize: 16,
    fontWeight: '700',
    color: UI_COLORS.SECONDARY,
    lineHeight: 20,
  },
  activeLabel: {
    fontSize: 14,
    fontWeight: '800',
    color: '#000000',
    fontStyle: 'italic',
    letterSpacing: 1,
    marginTop: 2,
    textTransform: 'uppercase',
  },
  section: {
    marginBottom: 0,
    alignItems: 'center',
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: UI_COLORS.DARK,
    marginBottom: 10,
    textAlign: 'center',
  },
  exercisesWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
  },
  exercisesContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
    flexWrap: 'wrap',
  },
  exerciseCard: {
    backgroundColor: 'white',
    borderRadius: 12,
    paddingVertical: 20,
    paddingHorizontal: 24,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 60,
    minWidth: 120,
    shadowColor: UI_COLORS.PRIMARY,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 3,
    borderWidth: 1,
    borderColor: UI_COLORS.LIGHT,
  },
  exerciseName: {
    fontSize: 16,
    fontWeight: '600',
    color: UI_COLORS.DARK,
    textAlign: 'center',
    lineHeight: 20,
  },
  moreExercisesNote: {
    fontSize: 12,
    color: UI_COLORS.DARK,
    textAlign: 'center',
    marginTop: 12,
    opacity: 0.6,
    fontStyle: 'italic',
  },
  dailyGoalsSection: {
    marginBottom: 16,
    width: '100%',
  },
  dailyGoalsHeader: {
    marginBottom: 12,
  },
  dailyGoalsHeaderContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dailyGoalsHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  dailyGoalsCheckmark: {
    marginLeft: 8,
  },
  dailyGoalsCard: {
    backgroundColor: 'white',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
    borderWidth: 2,
    borderColor: 'transparent',
    position: 'relative',
  },
  dailyGoalsCardCompleted: {
    borderColor: UI_COLORS.SUCCESS,
    backgroundColor: UI_COLORS.SUCCESS + '05',
  },
  chevronContainer: {
    position: 'absolute',
    bottom: 12,
    right: 12,
  },
  dailyGoalsOverallProgress: {
    gap: 8,
  },
  dailyGoalsOverallHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
    minHeight: 28, // Ensure consistent height for alignment
  },
  dailyGoalsTitleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  trophyIcon: {
    marginTop: 0,
  },
  dailyGoalsTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: UI_COLORS.DARK,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    lineHeight: 22,
  },
  progressPercentageContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  progressPercentage: {
    fontSize: 18,
    fontWeight: '700',
  },
  dailyGoalsExpandedContent: {
    marginTop: 16,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: UI_COLORS.LIGHT,
  },
  setupPromptContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: UI_COLORS.LIGHT,
  },
  setupPromptText: {
    fontSize: 14,
    color: UI_COLORS.DARK,
    flex: 1,
    opacity: 0.7,
  },
  dailyChallengeItem: {
    marginBottom: 0,
  },
  dailyChallengeItemSpacing: {
    marginTop: 16,
  },
  dailyChallengeHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  dailyChallengeInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  dailyChallengeName: {
    fontSize: 16,
    fontWeight: '600',
    color: UI_COLORS.DARK,
  },
  dailyChallengeHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dailyChallengeCheckmark: {
    marginLeft: 4,
  },
  progressTextCompleted: {
    color: UI_COLORS.SUCCESS,
    fontWeight: '700',
  },
  completionBadge: {
    backgroundColor: UI_COLORS.SUCCESS + '20',
    borderRadius: 10,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  completionBadgeEmoji: {
    fontSize: 14,
  },
  dailyChallengeProgress: {
    gap: 8,
  },
  progressBarContainer: {
    height: 10,
    backgroundColor: UI_COLORS.LIGHT,
    borderRadius: 5,
    overflow: 'hidden',
    position: 'relative',
    marginRight: 32, // Add right margin to leave room for chevron
  },
  progressBar: {
    height: '100%',
    backgroundColor: UI_COLORS.PRIMARY,
    borderRadius: 5,
    transition: 'width 0.3s ease',
  },
  milestoneContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
    paddingHorizontal: 2,
  },
  milestone: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: UI_COLORS.LIGHT,
    borderWidth: 1,
    borderColor: UI_COLORS.DARK + '20',
  },
  milestoneReached: {
    backgroundColor: UI_COLORS.SUCCESS,
    borderColor: UI_COLORS.SUCCESS,
    transform: [{ scale: 1.3 }],
  },
  progressText: {
    fontSize: 14,
    color: UI_COLORS.DARK,
    fontWeight: '500',
  },
});

export default HomeScreen;
