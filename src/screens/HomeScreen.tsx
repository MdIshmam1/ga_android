import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  StatusBar,
  TouchableOpacity,
  Dimensions,
  ScrollView,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { UI_COLORS, EXERCISES } from '../utils/constants';
import { workoutTrackingService } from '../services/WorkoutTrackingService';
import GradientBackground from '../components/GradientBackground';
import SwipeableScreen from '../components/SwipeableScreen';

const { width: screenWidth } = Dimensions.get('window');
// Calculate width: screen width - (left padding 20 + right padding 20 + gaps between 5 cards: 4 gaps * 12)
const EXERCISE_CARD_WIDTH = (screenWidth - 20 - 20 - (4 * 12)) / 5;

const HomeScreen: React.FC = () => {
  const navigation = useNavigation();
  const [username, setUsername] = useState<string>('User'); // TODO: Load from user settings
  const [dailyStreak, setDailyStreak] = useState<number>(0);

  useEffect(() => {
    loadProfileData();
  }, []);

  const loadProfileData = async () => {
    try {
      const streak = await workoutTrackingService.getDailyStreak();
      setDailyStreak(streak);
      // TODO: Load username from user settings
    } catch (error) {
      console.error('[HomeScreen] Error loading profile data:', error);
    }
  };

  const handleExercisePress = (exerciseId: string) => {
    // Navigate to camera screen
    navigation.navigate('Camera' as never);
  };

  const getExerciseIcon = (exerciseId: string) => {
    // Minimal outline style icons for each exercise
    switch (exerciseId) {
      case 'squat':
        return 'body-outline'; // Body/person icon for squats
      case 'pushup':
        return 'fitness-outline'; // Fitness icon for push-ups
      case 'lunge':
        return 'walk-outline'; // Walk icon for lunges
      case 'jumping_jack':
        return 'flash-outline'; // Flash/energy for jumping jacks
      case 'plank':
        return 'remove-outline'; // Horizontal line for plank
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

        {/* Profile Section */}
        <View style={styles.profileSection}>
          <View style={styles.profileContainer}>
            {/* Profile Picture */}
            <View style={styles.profilePicture}>
              <Ionicons name="person" size={70} color={UI_COLORS.PRIMARY} />
            </View>

            {/* Streak Counter */}
            <View style={styles.streakContainer}>
              <Ionicons name="flame" size={24} color={UI_COLORS.DANGER} />
              <Text style={styles.streakText}>{dailyStreak} day streak</Text>
            </View>
          </View>
        </View>


        {/* Main Action Buttons */}
        <View style={styles.buttonsSection}>
          {/* Main Record Workout Button */}
          <TouchableOpacity
            style={styles.mainButton}
            onPress={() => handleExercisePress('')}
            activeOpacity={0.8}
          >
            <Ionicons name="videocam" size={32} color="white" />
            <Text style={styles.mainButtonText}>Record Workout</Text>
          </TouchableOpacity>


          {/* Secondary Buttons */}
          <View style={styles.secondaryButtonsContainer}>
            <TouchableOpacity
              style={styles.secondaryButton}
              onPress={() => {
                // TODO: Implement Daily Challenge
                console.log('Daily Challenge - to be implemented');
              }}
              activeOpacity={0.8}
            >
              <Ionicons name="trophy-outline" size={28} color={UI_COLORS.PRIMARY} />
              <View style={styles.secondaryButtonTextContainer}>
                <Text style={styles.secondaryButtonTextLine}>Daily</Text>
                <Text style={styles.secondaryButtonTextLine}>Challenge</Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.secondaryButton}
              onPress={() => {
                // TODO: Implement Challenge a Friend
                console.log('Challenge a Friend - to be implemented');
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


        {/* Quote Section */}
        <View style={styles.quoteSection}>
          <Text style={styles.quoteText}>
            Action is the fundamental key behind all success
          </Text>
        </View>

        {/* Available Exercises Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Available Exercises</Text>
          
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.exercisesContainer}
          >
            {EXERCISES.map((exercise) => (
              <View
                key={exercise.id}
                style={[styles.exerciseCard, { width: EXERCISE_CARD_WIDTH }]}
              >
                {/* Exercise Icon Bubble */}
                <View style={styles.iconBubble}>
                  <Ionicons
                    name={getExerciseIcon(exercise.id)}
                    size={24}
                    color={UI_COLORS.PRIMARY}
                  />
                </View>
                
                {/* Exercise Name */}
                <Text style={styles.exerciseName} numberOfLines={2}>
                  {exercise.name}
                </Text>
              </View>
            ))}
          </ScrollView>
        </View>
      </View>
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
  profileSection: {
    marginBottom: 16,
    alignItems: 'center',
  },
  profileContainer: {
    alignItems: 'center',
    gap: 10,
  },
  profilePicture: {
    width: 150,
    height: 150,
    borderRadius: 75,
    backgroundColor: UI_COLORS.LIGHT,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 5,
    borderColor: UI_COLORS.PRIMARY,
    shadowColor: UI_COLORS.PRIMARY,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 6,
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
  buttonsSection: {
    marginBottom: 12,
  },
  mainButton: {
    backgroundColor: '#FF6B35', // Orange color
    borderRadius: 20,
    padding: 16,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 10,
    marginBottom: 12,
    shadowColor: '#FF6B35',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 8,
    borderWidth: 2,
    borderColor: '#FF8C5A', // Lighter orange border
  },
  mainButtonText: {
    fontSize: 18,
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
  quoteSection: {
    marginBottom: 12,
    paddingHorizontal: 10,
  },
  quoteText: {
    fontSize: 14,
    fontStyle: 'italic',
    color: UI_COLORS.DARK,
    textAlign: 'center',
    lineHeight: 20,
    opacity: 0.9,
    fontWeight: '500',
  },
  section: {
    marginBottom: 0,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: UI_COLORS.DARK,
    marginBottom: 10,
  },
  exercisesContainer: {
    paddingRight: 0,
  },
  exerciseCard: {
    backgroundColor: 'white',
    borderRadius: 16,
    padding: 8,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 90,
    shadowColor: UI_COLORS.PRIMARY,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 3,
    marginRight: 12,
    borderWidth: 1,
    borderColor: UI_COLORS.LIGHT,
  },
  iconBubble: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: UI_COLORS.PRIMARY_LIGHT + '20',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 4,
    borderWidth: 2,
    borderColor: UI_COLORS.PRIMARY,
    shadowColor: UI_COLORS.PRIMARY,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 2,
  },
  exerciseName: {
    fontSize: 10,
    fontWeight: '600',
    color: UI_COLORS.DARK,
    textAlign: 'center',
    lineHeight: 12,
  },
});

export default HomeScreen;
