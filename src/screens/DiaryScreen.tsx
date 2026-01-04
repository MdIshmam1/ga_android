import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  StatusBar,
  ScrollView,
  TouchableOpacity,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { UI_COLORS } from '../utils/constants';
import DatePicker from '../components/DatePicker';
import { supabaseWorkoutService, WorkoutRecord } from '../services/SupabaseWorkoutService';
import { dailyChallengeService } from '../services/DailyChallengeService';
import { useAuth } from '../contexts/AuthContext';
import GradientBackground from '../components/GradientBackground';
import SwipeableScreen from '../components/SwipeableScreen';

const DiaryScreen: React.FC = () => {
  const navigation = useNavigation();
  const { isAuthenticated } = useAuth();
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [workoutEntries, setWorkoutEntries] = useState<WorkoutRecord[]>([]);
  const [dailyChallenge, setDailyChallenge] = useState<{
    squatReps: number | null;
    pushupReps: number | null;
  } | null>(null);

  const loadWorkouts = useCallback(async () => {
    try {
      if (!isAuthenticated) {
        // User must be authenticated to access this screen
        setWorkoutEntries([]);
        setDailyChallenge(null);
        return;
      }

      // Load from Supabase
      await supabaseWorkoutService.initialize();
      await dailyChallengeService.initialize();
      
      // Load workouts for the selected date
      const workouts = await supabaseWorkoutService.getWorkoutsForDate(selectedDate);
      setWorkoutEntries(workouts);
      
      // Load daily challenge settings
      const challenge = await dailyChallengeService.getDailyChallenge();
      setDailyChallenge(challenge);
    } catch (error) {
      console.error('[DiaryScreen] Error loading workouts:', error);
    }
  }, [selectedDate, isAuthenticated]);

  useEffect(() => {
    loadWorkouts();
  }, [loadWorkouts]);

  // Refresh workouts when screen comes into focus (e.g., after returning from Camera screen)
  // Using navigation.addListener for more reliable focus detection in nested navigators
  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', () => {
      console.log('[DiaryScreen] Focus event received - refreshing workout data');
      loadWorkouts();
    });

    return unsubscribe;
  }, [navigation, loadWorkouts]);


  const formatTime = (timestamp: number) => {
    const date = new Date(timestamp);
    return date.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const formatDateTime = (timestamp: number) => {
    const date = new Date(timestamp);
    return date.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  // Group workouts by session, then by exercise, then by set
  interface SessionGroup {
    sessionId: string;
    startTime: number;
    endTime: number | null;
    exercises: Map<string, {
      exerciseId: string;
      exerciseName: string;
      sets: Array<{
        setNumber: number;
        reps: number;
      }>;
    }>;
  }

  const sessionsMap = new Map<string, SessionGroup>();

  workoutEntries.forEach((workout) => {
    const sessionId = workout.sessionId || 'unknown';
    
    if (!sessionsMap.has(sessionId)) {
      sessionsMap.set(sessionId, {
        sessionId,
        startTime: workout.sessionStartTime || workout.timestamp,
        endTime: workout.sessionEndTime || null,
        exercises: new Map(),
      });
    }

    const session = sessionsMap.get(sessionId)!;
    
    if (!session.exercises.has(workout.exerciseId)) {
      session.exercises.set(workout.exerciseId, {
        exerciseId: workout.exerciseId,
        exerciseName: workout.exerciseName,
        sets: [],
      });
    }

    const exercise = session.exercises.get(workout.exerciseId)!;
    
    // Check if this set number already exists, if so add reps to it
    const existingSet = exercise.sets.find(s => s.setNumber === workout.setNumber);
    if (existingSet) {
      existingSet.reps += workout.value;
    } else {
      exercise.sets.push({
        setNumber: workout.setNumber,
        reps: workout.value,
      });
    }
  });

  // Convert to array and sort by session start time (oldest first)
  // This ensures Session 1 is the first session of the day chronologically
  const sessionsSorted = Array.from(sessionsMap.values()).sort((a, b) => {
    return a.startTime - b.startTime; // Oldest first
  });
  
  // Assign session numbers based on chronological order
  // Session 1 = oldest, Session N = newest
  const sessionsWithNumbers = sessionsSorted.map((session, index) => ({
    ...session,
    sessionNumber: index + 1, // Session 1, 2, 3, etc. based on chronological order
  }));

  // Calculate cumulative reps and detect completion milestones
  interface CompletionInfo {
    exerciseCompleted: string | null; // Exercise slug that was completed in this session ('squat', 'pushup', 'both', or null)
    overallCompleted: boolean; // Whether entire daily challenge was completed in this session
  }

  const sessionsWithCompletions = sessionsWithNumbers.map((session, index) => {
    const completionInfo: CompletionInfo = {
      exerciseCompleted: null,
      overallCompleted: false,
    };

    if (!dailyChallenge) {
      return { ...session, completionInfo };
    }

    // Calculate cumulative reps up to and including this session
    const cumulativeReps: { [exerciseSlug: string]: number } = {
      squat: 0,
      pushup: 0,
    };

    // Sum reps from all previous sessions and this session
    for (let i = 0; i <= index; i++) {
      const prevSession = sessionsWithNumbers[i];
      Array.from(prevSession.exercises.values()).forEach((exercise) => {
        const exerciseSlug = exercise.exerciseId; // exerciseId is the slug (e.g., 'squat', 'pushup')
        const sessionReps = exercise.sets.reduce((sum, set) => sum + set.reps, 0);
        
        if (exerciseSlug === 'squat' || exerciseSlug === 'pushup') {
          cumulativeReps[exerciseSlug] = (cumulativeReps[exerciseSlug] || 0) + sessionReps;
        }
      });
    }

    // Calculate cumulative reps BEFORE this session (to detect if this session caused completion)
    const previousCumulativeReps: { [exerciseSlug: string]: number } = {
      squat: 0,
      pushup: 0,
    };

    if (index > 0) {
      for (let i = 0; i < index; i++) {
        const prevSession = sessionsWithNumbers[i];
        Array.from(prevSession.exercises.values()).forEach((exercise) => {
          const exerciseSlug = exercise.exerciseId;
          const sessionReps = exercise.sets.reduce((sum, set) => sum + set.reps, 0);
          
          if (exerciseSlug === 'squat' || exerciseSlug === 'pushup') {
            previousCumulativeReps[exerciseSlug] = (previousCumulativeReps[exerciseSlug] || 0) + sessionReps;
          }
        });
      }
    }

    // Check if this session completed any exercise goal
    if (dailyChallenge.squatReps !== null) {
      const wasCompletedBefore = previousCumulativeReps.squat >= dailyChallenge.squatReps;
      const isCompletedNow = cumulativeReps.squat >= dailyChallenge.squatReps;
      
      if (!wasCompletedBefore && isCompletedNow) {
        completionInfo.exerciseCompleted = 'squat';
      }
    }

    if (dailyChallenge.pushupReps !== null) {
      const wasCompletedBefore = previousCumulativeReps.pushup >= dailyChallenge.pushupReps;
      const isCompletedNow = cumulativeReps.pushup >= dailyChallenge.pushupReps;
      
      if (!wasCompletedBefore && isCompletedNow) {
        // If squat was also completed in this session, mark both
        if (completionInfo.exerciseCompleted === 'squat') {
          // Both completed in same session - will show both messages
          completionInfo.exerciseCompleted = 'both';
        } else {
          completionInfo.exerciseCompleted = 'pushup';
        }
      }
    }

    // Check if this session completed the overall daily challenge
    const squatCompleted = dailyChallenge.squatReps === null || cumulativeReps.squat >= dailyChallenge.squatReps;
    const pushupCompleted = dailyChallenge.pushupReps === null || cumulativeReps.pushup >= dailyChallenge.pushupReps;
    const allCompleted = squatCompleted && pushupCompleted;

    // Check if it was completed before this session
    const squatCompletedBefore = dailyChallenge.squatReps === null || previousCumulativeReps.squat >= dailyChallenge.squatReps;
    const pushupCompletedBefore = dailyChallenge.pushupReps === null || previousCumulativeReps.pushup >= dailyChallenge.pushupReps;
    const allCompletedBefore = squatCompletedBefore && pushupCompletedBefore;

    if (!allCompletedBefore && allCompleted) {
      completionInfo.overallCompleted = true;
    }

    return { ...session, completionInfo };
  });
  
  // Reverse to show newest first, but keep chronological numbering
  const sessions = sessionsWithCompletions.reverse();

  return (
    <GradientBackground>
      <SwipeableScreen currentTab="Diary">
        <SafeAreaView style={styles.container} edges={['top']}>
        <StatusBar barStyle="dark-content" backgroundColor="white" />
        
        {/* Date Picker */}
        <View style={styles.dateSection}>
        <DatePicker
          selectedDate={selectedDate}
          onDateChange={(date) => {
            setSelectedDate(date);
            // Workouts will reload via useEffect
          }}
        />
      </View>

      {/* Workout Entries */}
      <ScrollView 
        style={styles.content}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {sessions.length === 0 ? (
          <View style={styles.emptyState}>
            <Ionicons name="barbell-outline" size={50} color="#999" />
            <Text style={styles.emptyStateText}>
              No workouts recorded for this date{'\n'}
              Complete a workout to see it here
            </Text>
          </View>
        ) : (
          sessions.map((session) => {
            const sessionNumber = session.sessionNumber; // Already assigned based on chronological order
            return (
            <View key={session.sessionId} style={styles.sessionCard}>
              {/* Session Header */}
              <View style={styles.sessionHeader}>
                <View style={styles.sessionHeaderLeft}>
                  <Ionicons
                    name="videocam"
                    size={20}
                    color={UI_COLORS.PRIMARY}
                  />
                  <View style={styles.sessionTimeContainer}>
                    <Text style={styles.sessionTimeLabel}>Session {sessionNumber}</Text>
                    <Text style={styles.sessionTime}>
                      {formatTime(session.startTime)}
                      {session.endTime ? ` - ${formatTime(session.endTime)}` : ' - In Progress'}
                    </Text>
                  </View>
                </View>
              </View>

              {/* Exercises in this session */}
              <View style={styles.exercisesContainer}>
                {Array.from(session.exercises.values()).map((exercise, exerciseIndex) => {
                  // Sort sets by set number
                  const sortedSets = [...exercise.sets].sort((a, b) => a.setNumber - b.setNumber);
                  const totalReps = sortedSets.reduce((sum, set) => sum + set.reps, 0);

                  return (
                    <View key={`${exercise.exerciseId}-${exerciseIndex}`} style={styles.exerciseCard}>
                      {/* Exercise Header */}
                      <View style={styles.exerciseHeader}>
                        <Text style={styles.exerciseName}>{exercise.exerciseName}</Text>
                        <Text style={styles.totalReps}>{totalReps} reps total</Text>
                      </View>

                      {/* Sets */}
                      <View style={styles.setsContainer}>
                        {sortedSets.map((set, setIndex) => (
                          <View key={`set-${set.setNumber}-${setIndex}`} style={styles.setItem}>
                            <View style={styles.setInfo}>
                              <Text style={styles.setLabel}>Set {set.setNumber}</Text>
                              <Text style={styles.setReps}>{set.reps} reps</Text>
                            </View>
                          </View>
                        ))}
                      </View>
                    </View>
                  );
                })}
              </View>

              {/* Daily Challenge Completion Indicators */}
              {session.completionInfo && dailyChallenge && (
                <View style={styles.completionIndicatorsContainer}>
                  {/* Exercise-specific completion */}
                  {session.completionInfo.exerciseCompleted === 'squat' && dailyChallenge.squatReps !== null && (
                    <View style={styles.completionIndicator}>
                      <Ionicons name="checkmark-circle" size={18} color={UI_COLORS.SUCCESS} />
                      <Text style={styles.completionText}>
                        {dailyChallenge.squatReps} Squats Daily Goal Completed
                      </Text>
                    </View>
                  )}
                  {session.completionInfo.exerciseCompleted === 'pushup' && dailyChallenge.pushupReps !== null && (
                    <View style={styles.completionIndicator}>
                      <Ionicons name="checkmark-circle" size={18} color={UI_COLORS.SUCCESS} />
                      <Text style={styles.completionText}>
                        {dailyChallenge.pushupReps} Push-ups Daily Goal Completed
                      </Text>
                    </View>
                  )}
                  {session.completionInfo.exerciseCompleted === 'both' && (
                    <>
                      {dailyChallenge.squatReps !== null && (
                        <View style={styles.completionIndicator}>
                          <Ionicons name="checkmark-circle" size={18} color={UI_COLORS.SUCCESS} />
                          <Text style={styles.completionText}>
                            {dailyChallenge.squatReps} Squats Daily Goal Completed
                          </Text>
                        </View>
                      )}
                      {dailyChallenge.pushupReps !== null && (
                        <View style={styles.completionIndicator}>
                          <Ionicons name="checkmark-circle" size={18} color={UI_COLORS.SUCCESS} />
                          <Text style={styles.completionText}>
                            {dailyChallenge.pushupReps} Push-ups Daily Goal Completed
                          </Text>
                        </View>
                      )}
                    </>
                  )}

                  {/* Overall daily challenge completion */}
                  {session.completionInfo.overallCompleted && (
                    <View style={[styles.completionIndicator, styles.overallCompletionIndicator]}>
                      <Ionicons name="trophy" size={18} color={UI_COLORS.GOLD} />
                      <Text style={[styles.completionText, styles.overallCompletionText]}>
                        Daily Challenge Completed!
                      </Text>
                    </View>
                  )}
                </View>
              )}
            </View>
            );
          })
        )}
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
  dateSection: {
    paddingHorizontal: 20,
    paddingTop: 16,
    backgroundColor: 'transparent',
  },
  content: {
    flex: 1,
  },
  scrollContent: {
    padding: 20,
    paddingTop: 16,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 50,
  },
  emptyStateText: {
    marginTop: 15,
    fontSize: 16,
    color: '#999',
    textAlign: 'center',
    lineHeight: 24,
  },
  sessionCard: {
    backgroundColor: 'white',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 3,
  },
  sessionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E0E0E0',
  },
  sessionHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  sessionTimeContainer: {
    flex: 1,
  },
  sessionTimeLabel: {
    fontSize: 11,
    color: '#999',
    textTransform: 'uppercase',
    marginBottom: 2,
  },
  sessionTime: {
    fontSize: 14,
    fontWeight: '600',
    color: UI_COLORS.DARK,
  },
  exercisesContainer: {
    gap: 12,
  },
  exerciseCard: {
    backgroundColor: '#F9F9F9',
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
  },
  exerciseHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  exerciseName: {
    fontSize: 16,
    fontWeight: '600',
    color: UI_COLORS.DARK,
  },
  totalReps: {
    fontSize: 14,
    fontWeight: '500',
    color: UI_COLORS.PRIMARY,
  },
  setsContainer: {
    gap: 8,
  },
  setItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 12,
    backgroundColor: 'white',
    borderRadius: 8,
  },
  setInfo: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flex: 1,
  },
  setLabel: {
    fontSize: 14,
    color: '#666',
    fontWeight: '500',
  },
  setReps: {
    fontSize: 14,
    fontWeight: '600',
    color: UI_COLORS.PRIMARY,
  },
  completionIndicatorsContainer: {
    marginTop: 16,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: '#E0E0E0',
    gap: 8,
  },
  completionIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: UI_COLORS.SUCCESS + '15',
    borderRadius: 8,
    padding: 10,
    gap: 8,
  },
  completionText: {
    fontSize: 14,
    fontWeight: '600',
    color: UI_COLORS.SUCCESS,
    flex: 1,
  },
  overallCompletionIndicator: {
    backgroundColor: UI_COLORS.GOLD + '15',
    borderWidth: 1,
    borderColor: UI_COLORS.GOLD + '40',
  },
  overallCompletionText: {
    color: UI_COLORS.GOLD,
  },
});

export default DiaryScreen;
