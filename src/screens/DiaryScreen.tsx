import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  StatusBar,
  ScrollView,
  TouchableOpacity,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { UI_COLORS } from '../utils/constants';
import DatePicker from '../components/DatePicker';
import { workoutTrackingService, WorkoutRecord } from '../services/WorkoutTrackingService';
import GradientBackground from '../components/GradientBackground';
import SwipeableScreen from '../components/SwipeableScreen';

const DiaryScreen: React.FC = () => {
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [workoutEntries, setWorkoutEntries] = useState<WorkoutRecord[]>([]);

  useEffect(() => {
    loadWorkouts();
  }, [selectedDate]);

  const loadWorkouts = async () => {
    try {
      const workouts = await workoutTrackingService.getWorkoutsForDate(selectedDate);
      setWorkoutEntries(workouts);
    } catch (error) {
      console.error('[DiaryScreen] Error loading workouts:', error);
    }
  };

  const formatDate = (timestamp: number) => {
    const date = new Date(timestamp);
    return date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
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
    return `${value} reps`;
  };

  // Group workouts by set
  const groupedWorkouts = workoutEntries.reduce((acc, workout) => {
    const key = `${workout.exerciseId}-${workout.setNumber}`;
    if (!acc[key]) {
      acc[key] = {
        exerciseId: workout.exerciseId,
        exerciseName: workout.exerciseName,
        setNumber: workout.setNumber,
        workouts: [],
        total: 0,
      };
    }
    acc[key].workouts.push(workout);
    acc[key].total += workout.value;
    return acc;
  }, {} as Record<string, { exerciseId: string; exerciseName: string; setNumber: number; workouts: WorkoutRecord[]; total: number }>);

  const filteredEntries = Object.values(groupedWorkouts).sort((a, b) => {
    // Sort by set number, then by exercise name
    if (a.setNumber !== b.setNumber) {
      return a.setNumber - b.setNumber;
    }
    return a.exerciseName.localeCompare(b.exerciseName);
  });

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
        {filteredEntries.length === 0 ? (
          <View style={styles.emptyState}>
            <Ionicons name="barbell-outline" size={50} color="#999" />
            <Text style={styles.emptyStateText}>
              No workouts recorded for this date{'\n'}
              Complete a workout to see it here
            </Text>
          </View>
        ) : (
          filteredEntries.map((group, index) => (
            <View key={`${group.exerciseId}-${group.setNumber}-${index}`} style={styles.entryCard}>
              <View style={styles.entryHeader}>
                <View style={styles.entryMetadata}>
                  <Ionicons
                    name="fitness-outline"
                    size={20}
                    color={UI_COLORS.PRIMARY}
                  />
                  <Text style={styles.entryDate}>
                    {formatDate(group.workouts[0]?.timestamp || Date.now())}
                  </Text>
                </View>
              </View>
              <View style={styles.entryContent}>
                <Text style={styles.exerciseName}>{group.exerciseName}</Text>
                <View style={styles.statsRow}>
                  <View style={styles.statItem}>
                    <Text style={styles.statLabel}>Set</Text>
                    <Text style={styles.statValue}>{group.setNumber}</Text>
                  </View>
                  <View style={styles.statItem}>
                    <Text style={styles.statLabel}>
                      {group.exerciseId === 'plank' ? 'Time' : 'Reps'}
                    </Text>
                    <Text style={styles.statValue}>
                      {formatValue(group.exerciseId, group.total)}
                    </Text>
                  </View>
                </View>
              </View>
            </View>
          ))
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
  entryCard: {
    backgroundColor: 'white',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  entryHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  entryMetadata: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  entryDate: {
    fontSize: 12,
    color: '#666',
  },
  entryContent: {
    gap: 8,
  },
  exerciseName: {
    fontSize: 18,
    fontWeight: '600',
    color: UI_COLORS.DARK,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 20,
  },
  statItem: {
    gap: 4,
  },
  statLabel: {
    fontSize: 12,
    color: '#999',
    textTransform: 'uppercase',
  },
  statValue: {
    fontSize: 16,
    fontWeight: '600',
    color: UI_COLORS.PRIMARY,
  },
});

export default DiaryScreen;
