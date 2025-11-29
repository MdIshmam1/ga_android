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
  Image,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../App';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { UI_COLORS, EXERCISES } from '../utils/constants';
import { supabaseWorkoutService } from '../services/SupabaseWorkoutService';
import GradientBackground from '../components/GradientBackground';
import SwipeableScreen from '../components/SwipeableScreen';
import { useAuth } from '../contexts/AuthContext';

type HomeScreenNavigationProp = NativeStackNavigationProp<RootStackParamList>;

const { width: screenWidth } = Dimensions.get('window');
// Calculate width: screen width - (left padding 20 + right padding 20 + gaps between 5 cards: 4 gaps * 12)
const EXERCISE_CARD_WIDTH = (screenWidth - 20 - 20 - (4 * 12)) / 5;

const HomeScreen: React.FC = () => {
  const navigation = useNavigation<HomeScreenNavigationProp>();
  const { user } = useAuth();
  const [dailyStreak, setDailyStreak] = useState<number>(0);
  const [profileImageUri, setProfileImageUri] = useState<string | null>(null);

  const username = user?.username || user?.email?.split('@')[0] || 'User';
  
  // Remove verbose debug logging - user state is already logged in AuthProvider if needed

  useEffect(() => {
    loadProfileData();
  }, [user, user?.avatarUrl]);

  const loadProfileData = async () => {
    try {
      await supabaseWorkoutService.initialize();
      const streak = await supabaseWorkoutService.getDailyStreak();
      setDailyStreak(streak);
      
      // Use avatarUrl from user context (already loaded by AuthProvider)
      // Also check if user context updates
      if (user?.avatarUrl) {
        setProfileImageUri(user.avatarUrl);
      } else {
        // If not in context, try to load directly
        if (user?.id) {
          const { supabase } = await import('../services/supabase');
          const { data } = await supabase
            .from('users')
            .select('avatar_url')
            .eq('id', user.id)
            .single();
          
          if (data?.avatar_url) {
            setProfileImageUri(data.avatar_url);
          } else {
            setProfileImageUri(null);
          }
        } else {
          setProfileImageUri(null);
        }
      }
    } catch (error) {
      console.error('[HomeScreen] Error loading profile data:', error);
    }
  };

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

        {/* Profile Section */}
        <View style={styles.profileSection}>
          <View style={styles.profileContainer}>
            {/* Profile Picture */}
            <View style={styles.profilePicture}>
              {profileImageUri ? (
                <Image source={{ uri: profileImageUri }} style={styles.profilePictureImage} />
              ) : (
                <Ionicons name="person" size={70} color={UI_COLORS.PRIMARY} />
              )}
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
                navigation.navigate('DailyChallenge');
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
                navigation.navigate('ChallengeMode');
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

        {/* Available Exercises Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Available Exercises</Text>
          
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.exercisesContainer}
          >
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
          </ScrollView>
          
          <Text style={styles.moreExercisesNote}>More exercises coming soon</Text>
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
    overflow: 'hidden',
  },
  profilePictureImage: {
    width: '100%',
    height: '100%',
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
    marginBottom: 0,
  },
  buttonSpacing: {
    height: 30,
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
    marginRight: 12,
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
});

export default HomeScreen;
