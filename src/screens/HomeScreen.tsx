import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  SafeAreaView,
  StatusBar,
  Dimensions,
  ScrollView,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { UI_COLORS } from '../utils/constants';

type RootStackParamList = {
  Home: undefined;
  Camera: undefined;
  WorkoutHistory: undefined;
};

type NavigationProp = NativeStackNavigationProp<RootStackParamList, 'Home'>;

const { width: screenWidth } = Dimensions.get('window');

const HomeScreen: React.FC = () => {
  const navigation = useNavigation<NavigationProp>();

  const handleRecordWorkout = () => {
    navigation.navigate('Camera');
  };

  const handleViewHistory = () => {
    navigation.navigate('WorkoutHistory');
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={UI_COLORS.PRIMARY} />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.title}>WorkoutTracker</Text>
          <Text style={styles.subtitle}>AI-Powered Fitness Coach</Text>
        </View>

        {/* Main Action Button */}
        <TouchableOpacity
          style={styles.recordButton}
          onPress={handleRecordWorkout}
          activeOpacity={0.8}
        >
          <View style={styles.recordButtonInner}>
            <View style={styles.recordIcon} />
            <Text style={styles.recordButtonText}>Record Workout</Text>
            <Text style={styles.recordButtonSubtext}>
              Start tracking with AI pose detection
            </Text>
          </View>
        </TouchableOpacity>

        {/* Quick Stats */}
        <View style={styles.statsContainer}>
          <Text style={styles.sectionTitle}>Today's Stats</Text>
          <View style={styles.statsGrid}>
            <View style={styles.statCard}>
              <Text style={styles.statValue}>0</Text>
              <Text style={styles.statLabel}>Workouts</Text>
            </View>
            <View style={styles.statCard}>
              <Text style={styles.statValue}>0</Text>
              <Text style={styles.statLabel}>Minutes</Text>
            </View>
            <View style={styles.statCard}>
              <Text style={styles.statValue}>0</Text>
              <Text style={styles.statLabel}>Exercises</Text>
            </View>
            <View style={styles.statCard}>
              <Text style={styles.statValue}>0%</Text>
              <Text style={styles.statLabel}>Form Score</Text>
            </View>
          </View>
        </View>

        {/* Recent Workouts */}
        <View style={styles.recentContainer}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Recent Workouts</Text>
            <TouchableOpacity onPress={handleViewHistory}>
              <Text style={styles.viewAllText}>View All</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.emptyState}>
            <Text style={styles.emptyStateText}>No workouts yet</Text>
            <Text style={styles.emptyStateSubtext}>
              Tap "Record Workout" to get started!
            </Text>
          </View>
        </View>

        {/* Available Exercises */}
        <View style={styles.exercisesContainer}>
          <Text style={styles.sectionTitle}>Available Exercises</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.exercisesScroll}
          >
            {['Squats', 'Push-ups', 'Lunges', 'Jumping Jacks', 'Plank'].map((exercise, index) => (
              <View key={index} style={styles.exerciseCard}>
                <View style={styles.exerciseIcon} />
                <Text style={styles.exerciseName}>{exercise}</Text>
              </View>
            ))}
          </ScrollView>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: UI_COLORS.LIGHT,
  },
  scrollContent: {
    paddingBottom: 30,
  },
  header: {
    backgroundColor: UI_COLORS.PRIMARY,
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 40,
    borderBottomLeftRadius: 30,
    borderBottomRightRadius: 30,
  },
  title: {
    fontSize: 32,
    fontWeight: 'bold',
    color: 'white',
    marginBottom: 5,
  },
  subtitle: {
    fontSize: 16,
    color: 'rgba(255, 255, 255, 0.9)',
  },
  recordButton: {
    marginHorizontal: 20,
    marginTop: -30,
    backgroundColor: 'white',
    borderRadius: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 8,
  },
  recordButtonInner: {
    padding: 25,
    alignItems: 'center',
  },
  recordIcon: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: UI_COLORS.DANGER,
    marginBottom: 15,
  },
  recordButtonText: {
    fontSize: 24,
    fontWeight: 'bold',
    color: UI_COLORS.DARK,
    marginBottom: 5,
  },
  recordButtonSubtext: {
    fontSize: 14,
    color: '#666',
  },
  statsContainer: {
    marginTop: 30,
    paddingHorizontal: 20,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: UI_COLORS.DARK,
    marginBottom: 15,
  },
  statsGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  statCard: {
    backgroundColor: 'white',
    borderRadius: 15,
    padding: 15,
    width: (screenWidth - 60) / 4,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 3,
  },
  statValue: {
    fontSize: 22,
    fontWeight: 'bold',
    color: UI_COLORS.PRIMARY,
    marginBottom: 5,
  },
  statLabel: {
    fontSize: 11,
    color: '#666',
    textAlign: 'center',
  },
  recentContainer: {
    marginTop: 30,
    paddingHorizontal: 20,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 15,
  },
  viewAllText: {
    fontSize: 14,
    color: UI_COLORS.PRIMARY,
    fontWeight: '600',
  },
  emptyState: {
    backgroundColor: 'white',
    borderRadius: 15,
    padding: 30,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 3,
  },
  emptyStateText: {
    fontSize: 16,
    color: '#999',
    marginBottom: 5,
  },
  emptyStateSubtext: {
    fontSize: 14,
    color: '#bbb',
  },
  exercisesContainer: {
    marginTop: 30,
    paddingLeft: 20,
  },
  exercisesScroll: {
    paddingRight: 20,
  },
  exerciseCard: {
    backgroundColor: 'white',
    borderRadius: 15,
    padding: 15,
    marginRight: 12,
    width: 100,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 3,
  },
  exerciseIcon: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: UI_COLORS.SECONDARY,
    opacity: 0.2,
    marginBottom: 10,
  },
  exerciseName: {
    fontSize: 12,
    color: UI_COLORS.DARK,
    textAlign: 'center',
  },
});

export default HomeScreen;