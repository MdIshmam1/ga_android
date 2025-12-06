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
import { useFocusEffect } from '@react-navigation/native';
import StreakCalendarModal from '../components/StreakCalendarModal';
import StreakCelebrationModal from '../components/StreakCelebrationModal';
import { socialService } from '../services/SocialService';

type HomeScreenNavigationProp = CompositeNavigationProp<
  BottomTabNavigationProp<TabParamList, 'Home'>,
  NativeStackNavigationProp<RootStackParamList>
>;

const { width: screenWidth } = Dimensions.get('window');
// Calculate width: screen width - (left padding 20 + right padding 20 + gaps between 5 cards: 4 gaps * 12)
const EXERCISE_CARD_WIDTH = (screenWidth - 20 - 20 - (4 * 12)) / 5;

const HomeScreen: React.FC = () => {
  const navigation = useNavigation<HomeScreenNavigationProp>();
  const { user, refreshUser } = useAuth();
  const [dailyStreak, setDailyStreak] = useState<number>(0);
  const [hasDailyChallenge, setHasDailyChallenge] = useState<boolean>(false);
  const [isTodayCompleted, setIsTodayCompleted] = useState<boolean>(false);
  const [showCelebration, setShowCelebration] = useState<boolean>(false);
  const [showCalendar, setShowCalendar] = useState<boolean>(false);
  const previousCompletionStateRef = useRef<boolean | undefined>(undefined);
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
      const challenges = await socialService.getActiveChallengesForUser();
      const dailyChallengeList = challenges
        .filter(c => c.id?.startsWith('daily_'))
        .map(async (challenge) => {
          // Get today's reps for this exercise
          const today = new Date();
          const workouts = await supabaseWorkoutService.getWorkoutsForDate(today);
          const exerciseSlug = challenge.exercise?.slug || '';
          const progress = workouts
            .filter(w => w.exerciseId === exerciseSlug)
            .reduce((sum, w) => sum + w.value, 0);
          
          const targetReps = challenge.target_reps || null;
          const isCompleted = targetReps ? progress >= targetReps : false;
          
          return {
            id: challenge.id,
            exerciseName: challenge.exercise?.name || 'Unknown',
            targetReps,
            progress,
            isCompleted,
          };
        });
      
      const resolvedChallenges = await Promise.all(dailyChallengeList);
      setDailyChallenges(resolvedChallenges);
    } catch (error) {
      console.error('[HomeScreen] Error loading profile data:', error);
    }
  }, []);

  const checkForCompletion = useCallback(async () => {
    try {
      // Add a small delay to ensure database updates are committed
      await new Promise<void>(resolve => setTimeout(() => resolve(), 500));
      
      await supabaseWorkoutService.initialize();
      const completed = await supabaseWorkoutService.isTodayChallengeCompleted();
      
      // Store the previous state before updating
      const wasCompleted = previousCompletionStateRef.current;
      
      console.log('[HomeScreen] Checking completion:', {
        wasCompleted,
        completed,
        willShowCelebration: wasCompleted !== undefined && !wasCompleted && completed
      });
      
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
  }, []);

  useEffect(() => {
    loadProfileData();
  }, [loadProfileData]);

  // Reload when screen comes into focus to check for daily challenge updates
  useFocusEffect(
    useCallback(() => {
      // Refresh user data to pick up any profile changes (like username updates)
      refreshUser().then(() => {
        // Check for completion first, then load profile data
        // This ensures we detect the completion change before updating the state
        checkForCompletion().then(() => {
          loadProfileData();
        });
      });
    }, [refreshUser, checkForCompletion, loadProfileData])
  );

  const handleExercisePress = (exerciseId: string) => {
    // Navigate to camera screen
    navigation.navigate('Camera');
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
        </View>

        {/* Main Action Buttons */}
        <View style={styles.buttonsSection}>
          {/* Main Record Workout Button */}
          <TouchableOpacity
            style={styles.mainButton}
            onPress={() => handleExercisePress('')}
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

        {/* Daily Goals Section */}
        {dailyChallenges.length > 0 && (() => {
          // Calculate overall progress
          const totalProgress = dailyChallenges.reduce((sum, c) => sum + c.progress, 0);
          const totalTargets = dailyChallenges.reduce((sum, c) => sum + (c.targetReps || 0), 0);
          const overallProgressPercent = totalTargets > 0 
            ? Math.min(100, (totalProgress / totalTargets) * 100)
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
            <View style={styles.dailyGoalsSection}>
              {/* Combined Progress Card (always visible, expands to show individual bars) */}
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
                      {allCompleted && (
                        <View style={styles.achievementBadge}>
                          <Text style={styles.achievementEmoji}>🏆</Text>
                        </View>
                      )}
                    </View>
                    <View style={styles.progressPercentageContainer}>
                      <Text style={[styles.progressPercentage, { color: getProgressColor(overallProgressPercent) }]}>
                        {Math.round(overallProgressPercent)}%
                      </Text>
                      {allCompleted && <Text style={styles.completionEmoji}>🎉</Text>}
                    </View>
                  </View>
                  <View style={styles.progressBarContainer}>
                    <View style={[
                      styles.progressBar, 
                      { 
                        width: `${Math.max(overallProgressPercent, 2)}%`,
                        backgroundColor: getProgressColor(overallProgressPercent)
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
                      const barColor = getProgressColor(progressPercent);
                      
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
                                  backgroundColor: barColor
                                }
                              ]} />
                            </View>
                            {/* Progress milestones */}
                            <View style={styles.milestoneContainer}>
                              {[25, 50, 75, 100].map((milestone) => (
                                <View 
                                  key={milestone} 
                                  style={[
                                    styles.milestone,
                                    progressPercent >= milestone && styles.milestoneReached
                                  ]} 
                                />
                              ))}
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
            </View>
          );
        })()}

        {/* Streak Section - Only show if streak > 0 */}
        {dailyStreak > 0 && (
          <TouchableOpacity
            style={styles.streakSection}
            onPress={() => setShowCalendar(true)}
            activeOpacity={0.7}
          >
            <View style={styles.streakContainer}>
              <Ionicons 
                name="flame" 
                size={24} 
                color={isTodayCompleted ? UI_COLORS.DANGER : '#999'} 
              />
              <Text style={[
                styles.streakText,
                !isTodayCompleted && styles.streakTextGrayed
              ]}>
                {dailyStreak} Day Winning Streak
              </Text>
            </View>
          </TouchableOpacity>
        )}

        {/* Available Exercises Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Available Exercises</Text>
          
          <View style={styles.exercisesWrapper}>
            <View style={styles.exercisesContainer}>
              {EXERCISES.filter(exercise => exercise.id === 'squat' || exercise.id === 'pushup').map((exercise) => (
                <View
                  key={exercise.id}
                  style={styles.exerciseCard}
                >
                  {/* Exercise Name */}
                  <Text style={styles.exerciseName}>
                    {exercise.name}
                  </Text>
                </View>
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
        streakCount={dailyStreak}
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
  },
  welcomeText: {
    fontSize: 20,
    fontWeight: '700',
    color: UI_COLORS.DARK,
    textShadowColor: UI_COLORS.PRIMARY + '30',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 4,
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
  achievementBadge: {
    backgroundColor: UI_COLORS.GOLD + '20',
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 4,
    marginLeft: 8,
  },
  achievementEmoji: {
    fontSize: 16,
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
  completionEmoji: {
    fontSize: 16,
  },
  dailyGoalsExpandedContent: {
    marginTop: 16,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: UI_COLORS.LIGHT,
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
