import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  StatusBar,
  ScrollView,
  TouchableOpacity,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { UI_COLORS } from '../utils/constants';
import DatePicker from '../components/DatePicker';
import { supabaseWorkoutService, WorkoutRecord } from '../services/SupabaseWorkoutService';
import GradientBackground from '../components/GradientBackground';
import SwipeableScreen from '../components/SwipeableScreen';

const DiaryScreen: React.FC = () => {
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [workoutEntries, setWorkoutEntries] = useState<WorkoutRecord[]>([]);

  const loadWorkouts = useCallback(async () => {
    try {
      // Initialize service if needed
      await supabaseWorkoutService.initialize();
      const workouts = await supabaseWorkoutService.getWorkoutsForDate(selectedDate);
      setWorkoutEntries(workouts);
    } catch (error) {
      console.error('[DiaryScreen] Error loading workouts:', error);
    }
  }, [selectedDate]);

  useEffect(() => {
    loadWorkouts();
  }, [loadWorkouts]);

  // Refresh workouts when screen comes into focus (e.g., after returning from Camera screen)
  useFocusEffect(
    useCallback(() => {
      loadWorkouts();
    }, [loadWorkouts])
  );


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
  
  // Reverse to show newest first, but keep chronological numbering
  const sessions = sessionsWithNumbers.reverse();

  return (
    <GradientBackground>
      <SwipeableScreen currentTab="Diary">
        <SafeAreaView style={styles.container}>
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
});

export default DiaryScreen;
