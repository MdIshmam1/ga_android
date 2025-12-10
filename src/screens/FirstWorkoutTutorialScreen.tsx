import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  Dimensions,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import CameraScreen from './CameraScreen';
import WorkoutCompleteSplash from '../components/WorkoutCompleteSplash';
import TutorialOverlay from '../components/TutorialOverlay';
import { tutorialService } from '../services/TutorialService';
import { soundService } from '../services/SoundService';
import { voiceService } from '../services/VoiceService';
import { UI_COLORS } from '../utils/constants';

const { width, height } = Dimensions.get('window');

const FirstWorkoutTutorialScreen: React.FC = () => {
  const navigation = useNavigation();
  const [countdown, setCountdown] = useState(5);
  const [showCountdown, setShowCountdown] = useState(false);
  const [showInstructions, setShowInstructions] = useState(true);
  const [showWorkoutComplete, setShowWorkoutComplete] = useState(false);
  const [squatReps, setSquatReps] = useState(0);
  const [pushupReps, setPushupReps] = useState(0);
  const [completedExercise, setCompletedExercise] = useState<'squat' | 'pushup' | null>(null);
  const countdownInterval = useRef<ReturnType<typeof setInterval> | null>(null);
  const countdownAnimation = useRef(new Animated.Value(1)).current;
  const hasPlayedCelebrationRef = useRef(false);

  useEffect(() => {
    // Start tutorial
    tutorialService.startTutorial();
    console.log('[FirstWorkoutTutorial] Tutorial started');

    // Initialize sound service for victory sound
    console.log('[FirstWorkoutTutorial] Initializing sound service...');
    soundService.initialize()
      .then(() => console.log('[FirstWorkoutTutorial] Sound service initialized'))
      .catch((error) => {
        console.error('[FirstWorkoutTutorial] Error initializing sound service:', error);
      });

    // Initialize voice service early to pre-warm TTS audio system
    // This establishes the audio server connection before the first rep is counted
    console.log('[FirstWorkoutTutorial] Initializing voice service (pre-warming TTS)...');
    voiceService.initialize()
      .then(() => console.log('[FirstWorkoutTutorial] Voice service initialized and TTS pre-warmed'))
      .catch((error) => {
        console.error('[FirstWorkoutTutorial] Error initializing voice service:', error);
      });

    return () => {
      if (countdownInterval.current) {
        clearInterval(countdownInterval.current);
      }
    };
  }, []);

  const handleInstructionsOk = () => {
    setShowInstructions(false);
    setShowCountdown(true);
    setCountdown(5);
    startCountdown();
  };

  const startCountdown = () => {
    countdownInterval.current = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          if (countdownInterval.current) {
            clearInterval(countdownInterval.current);
          }
          setShowCountdown(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    Animated.loop(
      Animated.sequence([
        Animated.timing(countdownAnimation, {
          toValue: 1.2,
          duration: 500,
          useNativeDriver: true,
        }),
        Animated.timing(countdownAnimation, {
          toValue: 1,
          duration: 500,
          useNativeDriver: true,
        }),
      ])
    ).start();
  };

  const handleWorkoutComplete = (exercise: 'squat' | 'pushup', finalRepCount: number) => {
    if (hasPlayedCelebrationRef.current) {
      return;
    }
    hasPlayedCelebrationRef.current = true;
    
    console.log('[FirstWorkoutTutorial] handleWorkoutComplete called:', exercise, finalRepCount);
    
    // Play sound and show splash simultaneously (non-blocking)
    // Don't await - let sound play while splash shows
    soundService.playVictorySound()
      .then(() => console.log('[FirstWorkoutTutorial] Victory sound play initiated'))
      .catch((error) => console.error('[FirstWorkoutTutorial] Error playing victory sound:', error));
    
    // Show splash immediately (don't wait for sound)
    setShowWorkoutComplete(true);
    
    console.log('[FirstWorkoutTutorial] Demo workout completed:', finalRepCount, exercise, 'reps');
  };

  const handleSquatRepsChange = (count: number) => {
    console.log(`[FirstWorkoutTutorial] Squat reps changed: ${count}`);
    setSquatReps(count);
  };

  const handlePushupRepsChange = (count: number) => {
    console.log(`[FirstWorkoutTutorial] Pushup reps changed: ${count}`);
    setPushupReps(count);
  };

  useEffect(() => {
    if (showWorkoutComplete || hasPlayedCelebrationRef.current) return;
    
    if (squatReps >= 5) {
      setCompletedExercise('squat');
      handleWorkoutComplete('squat', squatReps);
    } else if (pushupReps >= 5) {
      setCompletedExercise('pushup');
      handleWorkoutComplete('pushup', pushupReps);
    }
  }, [squatReps, pushupReps, showWorkoutComplete]);

  const handleContinue = () => {
    setShowWorkoutComplete(false);
    tutorialService.completeTutorial();
    navigation.navigate('SignUp' as never);
  };

  return (
    <SafeAreaView style={styles.container} edges={[]}>
      <View style={styles.cameraContainer}>
        <CameraScreen
          tutorialMode={true}
          onSquatRepsChange={handleSquatRepsChange}
          onPushupRepsChange={handlePushupRepsChange}
          autoStartRecording={!showCountdown && !showInstructions && !showWorkoutComplete}
          shouldStop={showWorkoutComplete}
        />
        {/* Black overlay when workout is complete */}
        {showWorkoutComplete && (
          <View style={styles.blackOverlay} />
        )}
      </View>

      {/* Countdown Overlay */}
      {showCountdown && (
        <View style={styles.countdownOverlay}>
          <Animated.Text
            style={[
              styles.countdownText,
              { transform: [{ scale: countdownAnimation }] },
            ]}
          >
            {countdown}
          </Animated.Text>
        </View>
      )}

      {/* Instructions Modal */}
      {showInstructions && (
        <TutorialOverlay
          visible={showInstructions}
          message="Perform 5 squats or 5 Push-ups. Place your phone on the floor against a wall - upright for squats, and sideways for pushups"
          onContinue={handleInstructionsOk}
          continueButtonText="Start Workout"
          position="center"
        />
      )}

      {/* Workout Complete Splash */}
      {showWorkoutComplete && (
        <WorkoutCompleteSplash
          visible={showWorkoutComplete}
          onContinue={handleContinue}
        />
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000',
  },
  cameraContainer: {
    flex: 1,
    position: 'relative',
  },
  blackOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#000',
    zIndex: 10,
  },
  countdownOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    zIndex: 20,
  },
  countdownText: {
    fontSize: 120,
    fontWeight: 'bold',
    color: UI_COLORS.PRIMARY,
    textAlign: 'center',
  },
});

export default FirstWorkoutTutorialScreen;