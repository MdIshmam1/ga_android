import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  StatusBar,
  ScrollView,
  RefreshControl,
  TouchableOpacity,
  Image,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { UI_COLORS, EXERCISES } from '../utils/constants';
import { workoutTrackingService, AchievementStats } from '../services/WorkoutTrackingService';
import GradientBackground from '../components/GradientBackground';
import SwipeableScreen from '../components/SwipeableScreen';

const ProfileScreen: React.FC = () => {
  const [achievements, setAchievements] = useState<AchievementStats[]>([]);
  const [dailyStreak, setDailyStreak] = useState<number>(0);
  const [longestStreak, setLongestStreak] = useState<number>(0);
  const [refreshing, setRefreshing] = useState(false);
  const [username, setUsername] = useState<string>('User'); // TODO: Load from user settings
  const [expandedExercises, setExpandedExercises] = useState<Set<string>>(new Set());

  useEffect(() => {
    loadProfileData();
  }, []);

  const loadProfileData = async () => {
    try {
      const [stats, streak, longest] = await Promise.all([
        workoutTrackingService.getAchievements(),
        workoutTrackingService.getDailyStreak(),
        workoutTrackingService.getLongestStreak(),
      ]);
      setAchievements(stats);
      setDailyStreak(streak);
      setLongestStreak(longest);
    } catch (error) {
      console.error('[ProfileScreen] Error loading profile data:', error);
    }
  };

  const toggleExercise = (exerciseId: string) => {
    setExpandedExercises(prev => {
      const newSet = new Set(prev);
      if (newSet.has(exerciseId)) {
        newSet.delete(exerciseId);
      } else {
        newSet.add(exerciseId);
      }
      return newSet;
    });
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await loadProfileData();
    setRefreshing(false);
  };

  const getAchievementForExercise = (exerciseId: string): AchievementStats | null => {
    return achievements.find(a => a.exerciseId === exerciseId) || null;
  };

  const formatValue = (exerciseId: string, value: number): string => {
    if (exerciseId === 'plank') {
      // For plank, show time in seconds
      const minutes = Math.floor(value / 60);
      const seconds = value % 60;
      if (minutes > 0) {
        return `${minutes}m ${seconds}s`;
      }
      return `${seconds}s`;
    }
    return value.toString();
  };

  return (
    <GradientBackground>
      <SwipeableScreen currentTab="Profile">
        <SafeAreaView style={styles.container}>
        <StatusBar barStyle="light-content" backgroundColor={UI_COLORS.PRIMARY} />
        
        <ScrollView 
        style={styles.content} 
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        {/* Profile Section */}
        <View style={styles.profileSection}>
          <View style={styles.profileHeader}>
            {/* Profile Picture */}
            <TouchableOpacity style={styles.profilePictureContainer}>
              <View style={styles.profilePicture}>
                <Ionicons name="person" size={40} color={UI_COLORS.PRIMARY} />
              </View>
            </TouchableOpacity>

            {/* Username and Streak */}
            <View style={styles.profileInfo}>
              <Text style={styles.username}>{username}</Text>
              <View style={styles.streakContainer}>
                <Ionicons name="flame" size={20} color={UI_COLORS.DANGER} />
                <Text style={styles.streakText}>{dailyStreak} day streak</Text>
              </View>
            </View>
          </View>
        </View>

        {/* Achievements Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Achievements</Text>
          
          {/* Longest Streak */}
          <View style={styles.streakCard}>
            <View style={styles.streakHeader}>
              <Ionicons name="flame" size={24} color={UI_COLORS.DANGER} />
              <Text style={styles.streakLabel}>Longest Streak</Text>
            </View>
            <Text style={styles.streakValue}>{longestStreak} days</Text>
          </View>

          {EXERCISES.map((exercise) => {
            const achievement = getAchievementForExercise(exercise.id);
            const runningTotal = achievement?.runningTotal || 0;
            const oneSetMax = achievement?.oneSetMax || 0;
            const singleDayMax = achievement?.singleDayMax || 0;
            const isExpanded = expandedExercises.has(exercise.id);

            return (
              <View key={exercise.id} style={styles.achievementCard}>
                <TouchableOpacity
                  style={styles.achievementHeader}
                  onPress={() => toggleExercise(exercise.id)}
                  activeOpacity={0.7}
                >
                  <Text style={styles.exerciseName}>{exercise.name}</Text>
                  <Ionicons
                    name={isExpanded ? 'chevron-up' : 'chevron-down'}
                    size={20}
                    color={UI_COLORS.DARK}
                  />
                </TouchableOpacity>

                {isExpanded && (
                  <View style={styles.statsContainer}>
                    {/* Running Total */}
                    <View style={styles.statItem}>
                      <Text style={styles.statLabel}>Running Total</Text>
                      <Text style={styles.statValue}>
                        {formatValue(exercise.id, runningTotal)}
                      </Text>
                    </View>

                    {/* 1 Set Max */}
                    <View style={styles.statItem}>
                      <Text style={styles.statLabel}>1 Set Max</Text>
                      <Text style={[styles.statValue, styles.highlightValue]}>
                        {formatValue(exercise.id, oneSetMax)}
                      </Text>
                    </View>

                    {/* Single Day Max */}
                    <View style={styles.statItem}>
                      <Text style={styles.statLabel}>Single Day Max</Text>
                      <Text style={[styles.statValue, styles.highlightValue]}>
                        {formatValue(exercise.id, singleDayMax)}
                      </Text>
                    </View>
                  </View>
                )}
              </View>
            );
          })}

          {achievements.length === 0 && (
            <View style={styles.emptyState}>
              <Text style={styles.emptyStateText}>
                No achievements yet{'\n'}
                Complete workouts to see your stats here
              </Text>
            </View>
          )}
        </View>
      </ScrollView>
        </SafeAreaView>
      </SwipeableScreen>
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
  },
  scrollContent: {
    padding: 20,
  },
  profileSection: {
    marginBottom: 24,
  },
  profileHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'white',
    borderRadius: 12,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  profilePictureContainer: {
    marginRight: 16,
  },
  profilePicture: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: UI_COLORS.LIGHT,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 4,
    borderColor: UI_COLORS.PRIMARY,
    shadowColor: UI_COLORS.PRIMARY,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 4,
  },
  profileInfo: {
    flex: 1,
    gap: 8,
  },
  username: {
    fontSize: 24,
    fontWeight: 'bold',
    color: UI_COLORS.DARK,
  },
  streakContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  streakText: {
    fontSize: 16,
    fontWeight: '700',
    color: UI_COLORS.WARNING,
  },
  section: {
    marginBottom: 20,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: UI_COLORS.DARK,
    marginBottom: 12,
  },
  streakCard: {
    backgroundColor: '#FFF5E6',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    shadowColor: UI_COLORS.WARNING,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: UI_COLORS.WARNING,
  },
  streakHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  streakLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: UI_COLORS.DARK,
  },
  streakValue: {
    fontSize: 20,
    fontWeight: 'bold',
    color: UI_COLORS.WARNING,
    textShadowColor: UI_COLORS.WARNING + '50',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 4,
  },
  achievementCard: {
    backgroundColor: 'white',
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    shadowColor: UI_COLORS.PRIMARY,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 3,
    borderWidth: 1,
    borderColor: UI_COLORS.LIGHT,
  },
  achievementHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E0E0E0',
  },
  exerciseName: {
    fontSize: 16,
    fontWeight: '600',
    color: UI_COLORS.DARK,
  },
  statsContainer: {
    gap: 12,
  },
  statItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
  },
  statLabel: {
    fontSize: 14,
    color: '#666',
    flex: 1,
  },
  statValue: {
    fontSize: 16,
    fontWeight: '600',
    color: UI_COLORS.PRIMARY,
    textAlign: 'right',
  },
  highlightValue: {
    color: UI_COLORS.SUCCESS,
    fontSize: 16,
    fontWeight: '600',
  },
  emptyState: {
    backgroundColor: 'white',
    borderRadius: 12,
    padding: 40,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 20,
  },
  emptyStateText: {
    fontSize: 16,
    color: UI_COLORS.DARK,
    textAlign: 'center',
    opacity: 0.6,
    lineHeight: 24,
  },
});

export default ProfileScreen;
