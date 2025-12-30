import React, { useEffect, useState, useRef, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  SafeAreaView,
  StatusBar,
  Dimensions,
  Alert,
  Platform,
} from 'react-native';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import Orientation from 'react-native-orientation-locker';
import NativeCameraView, { NativeCameraViewRef } from '../components/NativeCameraView';
import MediaPipeModule from '../native/MediaPipeModule';
import SVGPoseOverlay from '../components/SVGPoseOverlay';
import { UI_COLORS, EXERCISES } from '../utils/constants';
import type { PoseLandmarks } from '../types/pose';
import { PoseLandmarkType } from '../types/pose';
import { ExerciseManager } from '../services/ExerciseManager';
import { supabaseWorkoutService } from '../services/SupabaseWorkoutService';
import { transformLandmarksForOrientation } from '../utils/poseUtils';
import AchievementCelebrationModal from '../components/AchievementCelebrationModal';
import { achievementService, AchievementResult } from '../services/AchievementService';
import { voiceService } from '../services/VoiceService';
import { tutorialService } from '../services/TutorialService';
import Ionicons from 'react-native-vector-icons/Ionicons';

const { width: screenWidth, height: screenHeight } = Dimensions.get('window');

interface CameraScreenProps {
  tutorialMode?: boolean;
  onSquatRepsChange?: (count: number) => void;
  onPushupRepsChange?: (count: number) => void;
  autoStartRecording?: boolean;
  shouldStop?: boolean; // When true, stops recording and camera
}

const CameraScreen: React.FC<CameraScreenProps> = ({
  tutorialMode = false,
  onSquatRepsChange,
  onPushupRepsChange,
  autoStartRecording = false,
  shouldStop = false,
}) => {
  const navigation = useNavigation();
  const cameraRef = useRef<NativeCameraViewRef>(null);

  // Initialize exercise manager (only once)
  const exerciseManager = useMemo(() => new ExerciseManager(), []);

  // State
  const [isRecording, setIsRecording] = useState(false);
  const [detectedExercise, setDetectedExercise] = useState<string>('None');
  const [repCount, setRepCount] = useState(0);
  const [previousRepCount, setPreviousRepCount] = useState(0);
  const [exerciseConfidence, setExerciseConfidence] = useState(0);
  const [exercisePhase, setExercisePhase] = useState<string>('rest');
  const [poseLandmarks, setPoseLandmarks] = useState<PoseLandmarks | null>(null);
  const [orientation, setOrientation] = useState<number>(0); // 0=portrait, 90=landscapeLeft, 180=upsideDown, 270=landscapeRight
  const [currentExerciseId, setCurrentExerciseId] = useState<string | null>(null);
  const [lastPoseDetectedTime, setLastPoseDetectedTime] = useState<number>(0);
  
  // Stance detection state (new)
  const [isProperStance, setIsProperStance] = useState(false);
  const [stanceStatus, setStanceStatus] = useState<string>('WAITING_FOR_STANCE');
  const [stanceMessage, setStanceMessage] = useState<string | null>(null);
  
  // Achievement celebration state
  const [showCelebration, setShowCelebration] = useState(false);
  const [currentAchievement, setCurrentAchievement] = useState<AchievementResult | null>(null);
  const [pendingAchievements, setPendingAchievements] = useState<AchievementResult[]>([]);
  
  // Session-wide rep counters (persist across exercise changes)
  const [sessionSquatReps, setSessionSquatReps] = useState<number>(0);
  const [sessionPushupReps, setSessionPushupReps] = useState<number>(0);
  
  // Refs for real-time rep tracking (no stale closures in processLandmarks)
  const sessionSquatRepsRef = useRef<number>(0);
  const sessionPushupRepsRef = useRef<number>(0);
  const isRecordingRef = useRef<boolean>(false);
  
  // Refs to track previous values for conditional state updates (reduce unnecessary renders)
  const prevStanceStatusRef = useRef<string>('WAITING_FOR_STANCE');
  const prevIsProperStanceRef = useRef<boolean>(false);
  const prevDetectedExerciseRef = useRef<string>('None');
  const prevExercisePhaseRef = useRef<string>('rest');
  
  // Voice toggle state
  const [voiceEnabled, setVoiceEnabled] = useState<boolean>(true);
  
  // Countdown state - track countdown phase and overlay visibility
  const [isCountdownActive, setIsCountdownActive] = useState(false);
  const [countdown, setCountdown] = useState(5);
  const [showReadyOverlay, setShowReadyOverlay] = useState(true); // Show when not recording
  const countdownIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    // Initialize voice service
    voiceService.initialize()
      .then(() => {
        console.log('[CameraScreen] Voice service initialized');
        // Load voice enabled state
        const isEnabled = voiceService.isVoiceEnabled();
        setVoiceEnabled(isEnabled);
        console.log('[CameraScreen] Voice enabled:', isEnabled);
      })
      .catch((error) => {
        console.error('[CameraScreen] Error initializing voice service:', error);
        // Still set voice enabled state even if initialization fails
        setVoiceEnabled(voiceService.isVoiceEnabled());
      });
    
    // Start camera when component mounts
    cameraRef.current?.startCamera();
    
    // In tutorial mode, switch to selfie camera and auto-select squat immediately
    if (tutorialMode) {
      // Remove delay - set exercise immediately to start calibration early
      cameraRef.current?.flipCamera();
      const squatExercise = EXERCISES.find(e => e.id === 'squat');
      if (squatExercise) {
        setCurrentExerciseId(squatExercise.id);
      }
    }
    
    // Initialize workout service if not already initialized
    // In tutorial mode, this will be initialized by FirstWorkoutTutorialScreen
    if (!tutorialMode) {
      supabaseWorkoutService.initialize().then(() => {
        supabaseWorkoutService.resetSession();
      }).catch((error) => {
        console.error('[CameraScreen] Error initializing workout service:', error);
      });
    }
    
    // Initialize session rep counters
    setSessionSquatReps(0);
    setSessionPushupReps(0);
    
    // Show dark overlay initially (unless in tutorial mode or auto-starting)
    if (!tutorialMode && !autoStartRecording) {
      setShowReadyOverlay(true);
      setIsCountdownActive(false);
    } else {
      // In tutorial mode or auto-start, skip the overlay
      setShowReadyOverlay(false);
      setIsCountdownActive(false);
    }

    return () => {
      // Clear countdown interval
      if (countdownIntervalRef.current) {
        clearInterval(countdownIntervalRef.current);
      }
      // Stop camera when component unmounts
      cameraRef.current?.stopCamera();
      // End workout session when leaving camera (only for authenticated users)
      if (!tutorialMode) {
        supabaseWorkoutService.endWorkoutSession();
      }
      // Reset session rep counters
      setSessionSquatReps(0);
      setSessionPushupReps(0);
      // Stop any ongoing speech
      voiceService.stop();
    };
  }, [tutorialMode, autoStartRecording]);
  
  // Extract recording start logic
  const actuallyStartRecording = async () => {
    console.log('[CameraScreen] ▶️ Actually starting recording after countdown');
    const success = await cameraRef.current?.startRecording();
    if (success) {
      setIsRecording(true);
      isRecordingRef.current = true;  // Update ref immediately for processLandmarks
      
      // Reset rep count when recording starts (calibration should be complete by now)
      // This ensures we start counting from 0 after calibration is done
      exerciseManager.resetRepCount();
      setRepCount(0);
      setPreviousRepCount(0);
      setSessionSquatReps(0);
      setSessionPushupReps(0);
      // Reset refs too
      sessionSquatRepsRef.current = 0;
      sessionPushupRepsRef.current = 0;
      console.log('[CameraScreen] ✅ Rep count reset - starting fresh after calibration');
      
      // Reset voice service for new recording
      voiceService.resetLastSpokenRep();
      
      // Only create Supabase session if NOT in tutorial mode
      if (!tutorialMode) {
        // Start a new workout session when recording starts
        // This will automatically end any existing session first
        console.log('[CameraScreen] ✅ Recording started, creating NEW workout session');
        const newSession = await supabaseWorkoutService.startWorkoutSession();
        if (newSession) {
          console.log('[CameraScreen] ✅ New session created:', newSession.id);
        } else {
          console.error('[CameraScreen] ❌ Failed to create new session');
          Alert.alert('Error', 'Failed to create workout session');
          // Stop recording if session creation failed
          await cameraRef.current?.stopRecording();
          setIsRecording(false);
          isRecordingRef.current = false;
          setShowReadyOverlay(true); // Show dark overlay again
          return;
        }
      } else {
        // In tutorial mode, just start recording - no Supabase calls
        console.log('[CameraScreen] ✅ Recording started (tutorial mode)');
      }
    } else {
      Alert.alert('Error', 'Failed to start recording');
      setShowReadyOverlay(true); // Show dark overlay again on error
    }
  };

  // Countdown timer function
  const startCountdown = () => {
    setIsCountdownActive(true);
    setShowReadyOverlay(false); // Remove dark overlay
    setCountdown(5);
    
    countdownIntervalRef.current = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          // Countdown finished - start recording
          if (countdownIntervalRef.current) {
            clearInterval(countdownIntervalRef.current);
          }
          setIsCountdownActive(false);
          actuallyStartRecording(); // Call recording start logic
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  // Allow orientation changes when camera screen is focused
  useFocusEffect(
    React.useCallback(() => {
      // Camera screen is focused - unlock orientation to allow landscape
      Orientation.unlockAllOrientations();
      
      return () => {
        // Camera screen is unfocused - lock back to portrait
        Orientation.lockToPortrait();
      };
    }, [])
  );

  const processLandmarks = (landmarks: PoseLandmarks) => {
    if (!landmarks) {
      console.log('[CameraScreen] No landmarks object received');
      return;
    }

    if (landmarks.hasPose && landmarks.landmarks && landmarks.landmarks.length > 0) {
      // Don't update activity time here - only update when reps are actually recorded
      // This allows 30-second breaks to be detected properly
      const now = Date.now();
      setLastPoseDetectedTime(now);

      // Note: MediaPipe coordinates are normalized (0-1) and relative to image buffer
      // For detection, we use raw coordinates (they're consistent regardless of screen orientation)
      // The detector uses absolute values and ratios, so it works in any orientation
      
      // Process exercise detection with raw landmarks
      const detectionResult = exerciseManager.processFrame(landmarks.landmarks);
      
      // ========== EXTRACT STATUS INFO (handles both detector types) ==========
      const metadata = detectionResult.metadata || {};
      
      // Detect which type of detector is returning results
      const hasStanceStatus = 'stanceStatus' in metadata;
      const hasCalibrationStatus = 'calibrationStatus' in metadata;
      
      let status: string;
      let properStance: boolean;
      let message: string | null = null;
      
      if (hasStanceStatus) {
        // SquatDetector path - uses stance detection
        status = metadata.stanceStatus;
        properStance = metadata.isProperStance ?? false;
        message = metadata.message ?? null;
      } else if (hasCalibrationStatus) {
        // PushUpDetector path - uses calibration only (no stance requirement)
        const calibrationStatus = metadata.calibrationStatus;
        if (calibrationStatus === 'CALIBRATING') {
          status = 'CALIBRATING';
          properStance = true; // No stance check for push-ups, always "proper"
          message = null;
        } else if (calibrationStatus === 'READY') {
          status = 'READY';
          properStance = true;
          message = null;
        } else {
          status = 'CALIBRATING';
          properStance = true;
          message = null;
        }
      } else {
        // No detector active yet
        status = 'WAITING_FOR_STANCE';
        properStance = false;
        message = null;
      }
      
      // Only update state if values actually changed (reduce unnecessary re-renders)
      if (prevIsProperStanceRef.current !== properStance) {
        prevIsProperStanceRef.current = properStance;
        setIsProperStance(properStance);
      }
      if (prevStanceStatusRef.current !== status) {
        prevStanceStatusRef.current = status;
        setStanceStatus(status);
      }
      // stanceMessage can always update since it's less frequent
      setStanceMessage(message);
      
      // Update detected exercise (only when changed)
      if (detectionResult.detectedExercise) {
        const exerciseId = detectionResult.detectedExercise.id;
        const exerciseName = detectionResult.detectedExercise.name;
        
        if (prevDetectedExerciseRef.current !== exerciseName) {
          prevDetectedExerciseRef.current = exerciseName;
          setDetectedExercise(exerciseName);
        }
        setExerciseConfidence(Math.round(detectionResult.confidence * 100));
        
        // Track exercise changes
        if (currentExerciseId !== exerciseId) {
          setCurrentExerciseId(exerciseId);
        }
      } else {
        if (prevDetectedExerciseRef.current !== 'None') {
          prevDetectedExerciseRef.current = 'None';
          setDetectedExercise('None');
        }
        setExerciseConfidence(0);
        if (currentExerciseId !== null) {
          setCurrentExerciseId(null);
        }
      }
      
      // Update rep count and record workouts
      // IMPORTANT: Only count reps when recording is active (allows calibration during countdown)
      // Use ref to avoid stale closure issues (isRecording state may be stale in this callback)
      const prevRepCount = repCount;
      if (isRecordingRef.current) {
        setRepCount(detectionResult.repCount);
        setPreviousRepCount(prevRepCount);
      } else {
        // During countdown/pre-recording: allow calibration but don't count reps yet
        // This ensures calibration is complete by the time recording starts
        setRepCount(0);
        setPreviousRepCount(0);
      }
      
      // Record workout when rep count increases (or time increases for plank)
      // Only process rep increments when recording is active (use ref to avoid stale closure)
      if (detectionResult.detectedExercise && isRecordingRef.current) {
        const exerciseId = detectionResult.detectedExercise.id;
        const exerciseName = detectionResult.detectedExercise.name;
        
        // Record rep increment when rep count increases
        if (detectionResult.repCount > prevRepCount) {
          // Only record to Supabase if NOT in tutorial mode (tutorial mode is demo only, no saving)
          if (!tutorialMode) {
            supabaseWorkoutService.recordRep(
              exerciseId,
              exerciseName,
              detectionResult.repCount,
              prevRepCount,
              now
            );
          }
          console.log(`🎉 [CameraScreen] Rep count updated: ${prevRepCount} → ${detectionResult.repCount}`);
          
          // Update session-wide counters (persist across exercise changes)
          // Use refs for immediate access, state for UI updates
          if (exerciseId === 'squat') {
            // Update ref immediately (no stale closure issues)
            sessionSquatRepsRef.current += 1;
            const newCount = sessionSquatRepsRef.current;
            
            // Update state for UI
            setSessionSquatReps(newCount);
            
            // Defer parent callback to avoid setState during render warning
            if (tutorialMode && onSquatRepsChange) {
              setTimeout(() => onSquatRepsChange(newCount), 0);
            }
            
            // TTS is fire-and-forget (non-blocking), no need for requestAnimationFrame
            voiceService.speakRepCount(newCount, 'squat');
          } else if (exerciseId === 'pushup') {
            // Update ref immediately (no stale closure issues)
            sessionPushupRepsRef.current += 1;
            const newCount = sessionPushupRepsRef.current;
            
            // Update state for UI
            setSessionPushupReps(newCount);
            
            // Defer parent callback to avoid setState during render warning
            if (tutorialMode && onPushupRepsChange) {
              setTimeout(() => onPushupRepsChange(newCount), 0);
            }
            
            // TTS is fire-and-forget (non-blocking), no need for requestAnimationFrame
            voiceService.speakRepCount(newCount, 'pushup');
          }
        }
      }
      
      // Update phase for debugging (only when changed)
      if (prevExercisePhaseRef.current !== detectionResult.phase) {
        prevExercisePhaseRef.current = detectionResult.phase;
        setExercisePhase(detectionResult.phase);
      }
    } else {
      // No pose detected
      if (landmarks.hasPose === false) {
        // Only log occasionally to avoid spam
        if (Math.random() < 0.01) { // 1% of the time
          console.log('[CameraScreen] No pose detected in frame');
        }
      } else {
        console.log('[CameraScreen] Landmarks array empty or invalid');
      }
      setDetectedExercise('None');
      setExerciseConfidence(0);
      setExercisePhase('rest');
      setIsProperStance(false);
      setStanceStatus('WAITING_FOR_STANCE');
    }
  };

  const handleGoBack = () => {
    // If in tutorial mode, show confirmation dialog
    if (tutorialMode) {
      Alert.alert(
        'Complete Onboarding',
        "You're almost done! Just 5 reps away from completing onboarding. Continue?",
        [
          {
            text: 'Finish Later',
            style: 'cancel',
            onPress: () => {
              // Save tutorial progress
              tutorialService.saveProgress('first_workout');
              // Navigate back to Onboarding screen at the ReadySlide (index 6)
              // Slides: 0-welcome, 1-how-it-works, 2-pushups, 3-squats, 4-orientation, 5-camera, 6-ready
              navigation.navigate('Onboarding', { initialSlideIndex: 6 });
            },
          },
          {
            text: 'Continue',
            style: 'default',
            onPress: () => {
              // Do nothing - stay on camera screen
            },
          },
        ],
        { cancelable: true }
      );
    } else {
      navigation.goBack();
    }
  };

  const handleCelebrationDismiss = () => {
    // Move to next achievement if there are more
    const remaining = pendingAchievements.slice(1);
    if (remaining.length > 0) {
      setPendingAchievements(remaining);
      setCurrentAchievement(remaining[0]);
    } else {
      setShowCelebration(false);
      setCurrentAchievement(null);
      setPendingAchievements([]);
      Alert.alert('Workout Complete!', 'Your workout and achievements have been saved!');
    }
  };

  // Auto-start recording in tutorial mode - start immediately when countdown ends
  useEffect(() => {
    if (tutorialMode && autoStartRecording && !isRecording) {
      // Start recording immediately (no delay) to begin calibration and rep counting as soon as possible
      handleToggleRecording();
    }
  }, [tutorialMode, autoStartRecording, isRecording]);

  // Stop recording and camera when shouldStop is true (for tutorial completion)
  useEffect(() => {
    if (shouldStop) {
      const stopEverything = async () => {
        console.log('[CameraScreen] Stopping recording and camera due to workout completion');
        
        // Stop recording if currently recording
        if (isRecordingRef.current) {
          try {
            await cameraRef.current?.stopRecording();
            setIsRecording(false);
            isRecordingRef.current = false;  // Update ref immediately
            console.log('[CameraScreen] Recording stopped');
          } catch (error) {
            console.error('[CameraScreen] Error stopping recording:', error);
          }
        }
        
        // Stop camera completely
        try {
          cameraRef.current?.stopCamera();
          console.log('[CameraScreen] Camera stopped');
        } catch (error) {
          console.error('[CameraScreen] Error stopping camera:', error);
        }
      };
      
      stopEverything();
    }
  }, [shouldStop]);

  const handleToggleRecording = async () => {
    if (isRecording) {
      // Stop recording
      console.log('[CameraScreen] 🛑 STOP RECORDING button pressed');
      const success = await cameraRef.current?.stopRecording();
      if (success) {
        setIsRecording(false);
        isRecordingRef.current = false;  // Update ref immediately
        setIsCountdownActive(false); // Reset countdown state
        setShowReadyOverlay(true); // Show dark overlay again
        
        // Only use Supabase if NOT in tutorial mode
        if (!tutorialMode) {
          // End workout session when recording stops
          console.log('[CameraScreen] ✅ Recording stopped, ending workout session');
          await supabaseWorkoutService.endWorkoutSession();
          // Reset session state to ensure next recording creates a new session
          supabaseWorkoutService.resetSession();
          console.log('[CameraScreen] ✅ Session cleared, ready for next recording');
          
          // Check for achievements
          const achievements = achievementService.getPendingAchievements();
          if (achievements.length > 0) {
            console.log('[CameraScreen] 🏆 Found achievements:', achievements.length);
            setPendingAchievements(achievements);
            setCurrentAchievement(achievements[0]);
            setShowCelebration(true);
            achievementService.clearPendingAchievements();
          } else {
            Alert.alert('Recording Stopped', 'Your workout has been saved!');
          }
        } else {
          // In tutorial mode, just stop recording - no Supabase calls
          console.log('[CameraScreen] ✅ Recording stopped (tutorial mode)');
        }
      }
    } else {
      // Start recording
      if (isCountdownActive) {
        // Cancel countdown if already active
        console.log('[CameraScreen] ⏹️ CANCEL COUNTDOWN button pressed');
        if (countdownIntervalRef.current) {
          clearInterval(countdownIntervalRef.current);
        }
        setIsCountdownActive(false);
        setShowReadyOverlay(true); // Show dark overlay again
        setCountdown(5); // Reset countdown
      } else {
        // Start countdown
        console.log('[CameraScreen] ▶️ START RECORDING button pressed - starting countdown');
        startCountdown();
      }
    }
  };

  const handleFlipCamera = () => {
    cameraRef.current?.flipCamera();
  };

  // Simplify phase to only show UP or DOWN
  const getSimplifiedPhase = (phase: string): string => {
    if (phase === 'down') {
      return 'DOWN';
    }
    // 'up', 'transition', 'rest' all show as 'UP'
    return 'UP';
  };

  const getPhaseColor = (phase: string) => {
    // Use simplified phase for color
    const simplified = getSimplifiedPhase(phase);
    switch (simplified) {
      case 'UP':
        return { color: UI_COLORS.SUCCESS };
      case 'DOWN':
        return { color: UI_COLORS.WARNING };
      default:
        return { color: 'rgba(255, 255, 255, 0.5)' };
    }
  };

  const handleLandmarksDetected = (event: { nativeEvent: any }) => {
    const landmarks = event.nativeEvent as PoseLandmarks;
    console.log('[CameraScreen] Landmarks received:', {
      hasPose: landmarks.hasPose,
      landmarkCount: landmarks.landmarks?.length || 0,
      timestamp: landmarks.timestamp,
    });
    setPoseLandmarks(landmarks);
    processLandmarks(landmarks);
  };

  const handleSelectExercise = () => {
    Alert.alert(
      'Exercise Detection',
      'Exercise detection is automatic. The app will detect squats and other exercises as you perform them.',
      [
        { text: 'Reset Rep Count', onPress: () => {
          exerciseManager.resetRepCount();
          setRepCount(0);
        }},
        { text: 'OK', style: 'cancel' },
      ]
    );
  };

  // Get stance indicator info
  const getStanceIndicator = () => {
    if (stanceStatus === 'WAITING_FOR_STANCE') {
      return {
        color: '#FFA500', // Orange for warning
        text: 'Adjust Position',
        showMessage: true,
      };
    } else if (stanceStatus === 'CALIBRATING') {
      return {
        color: '#00E676', // Green
        text: 'Calibrating...',
        showMessage: false,
      };
    } else if (stanceStatus === 'READY') {
      return {
        color: '#00E676', // Green
        text: 'Ready',
        showMessage: false,
      };
    }
    return {
      color: 'rgba(255, 255, 255, 0.5)',
      text: '',
      showMessage: false,
    };
  };

  const stanceIndicator = getStanceIndicator();

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="black" />

      {/* Native Camera View */}
      <NativeCameraView
        ref={cameraRef}
        style={styles.cameraView}
        onFrameProcessed={(event) => {
          // Frame processed callback - only log occasionally to reduce spam
          if (Math.random() < 0.01) { // 1% of the time
            console.log('[CameraScreen] Frame processed:', event.nativeEvent.success);
          }
        }}
        onLandmarksDetected={handleLandmarksDetected}
        onOrientationChanged={(event) => {
          setOrientation(event.nativeEvent.orientation);
        }}
      />

      {/* Dark Overlay - shows when not recording and countdown not active */}
      {showReadyOverlay && !isCountdownActive && (
        <View style={styles.readyOverlay} pointerEvents="box-none">
          <View style={styles.readyMessageContainer} pointerEvents="auto">
            <Ionicons name="videocam" size={48} color="white" />
            <Text style={styles.readyTitle}>Press Record to Start</Text>
            <Ionicons name="arrow-down" size={24} color="white" style={styles.readyArrow} />
          </View>
        </View>
      )}

      {/* Countdown Overlay - shows during countdown */}
      {isCountdownActive && (
        <View style={styles.countdownOverlay} pointerEvents="box-none">
          <Text style={styles.countdownText}>{countdown}</Text>
        </View>
      )}

      {/* Pose Overlay - now with stance-aware coloring */}
      <SVGPoseOverlay 
        landmarks={poseLandmarks} 
        orientation={orientation}
        isProperStance={isProperStance}
      />

      {/* Stance Guidance Message - shows when user needs to adjust position */}
      {stanceIndicator.showMessage && stanceMessage && (
        <View style={styles.stanceMessageContainer}>
          <View style={styles.stanceMessageBox}>
            <Text style={styles.stanceMessageIcon}>↻</Text>
            <Text style={styles.stanceMessageText}>{stanceMessage}</Text>
          </View>
        </View>
      )}

      {/* Session Rep Counters - Middle Left */}
      <View style={styles.sessionCountersContainer}>
        {/* Exercise Box */}
        <TouchableOpacity 
          style={styles.sessionCounterBox}
          onPress={handleSelectExercise}
          activeOpacity={0.7}
        >
          <View style={styles.sessionCounterHeader}>
            <Text style={styles.sessionCounterLabel}>Exercise</Text>
          </View>
          <Text style={[styles.sessionCounterValue, styles.exerciseNameValue]}>{detectedExercise}</Text>
          {exerciseConfidence > 0 && (
            <Text style={styles.confidenceText}>{exerciseConfidence}%</Text>
          )}
        </TouchableOpacity>
        
        {/* Squat Counter */}
        <View style={styles.sessionCounterBox}>
          <View style={styles.sessionCounterHeader}>
            <Text style={styles.sessionCounterLabel}>Squats</Text>
          </View>
          <Text style={styles.sessionCounterValue}>{sessionSquatReps}</Text>
        </View>
        
        {/* Push-up Counter */}
        <View style={styles.sessionCounterBox}>
          <View style={styles.sessionCounterHeader}>
            <Text style={styles.sessionCounterLabel}>Push-ups</Text>
          </View>
          <Text style={styles.sessionCounterValue}>{sessionPushupReps}</Text>
        </View>
      </View>

      {/* UI Overlay */}
      <SafeAreaView style={styles.uiContainer}>
        {/* Top Bar */}
        <View style={styles.topBar}>
          <TouchableOpacity
            style={styles.topButton}
            onPress={handleGoBack}
          >
            <Text style={styles.topButtonText}>✕</Text>
          </TouchableOpacity>
          
          {/* Stance Status Indicator */}
          {stanceStatus && (
            <View style={[styles.stanceIndicator, { borderColor: stanceIndicator.color }]}>
              <View style={[styles.stanceStatusDot, { backgroundColor: stanceIndicator.color }]} />
              <Text style={[styles.stanceStatusText, { color: stanceIndicator.color }]}>
                {stanceIndicator.text}
              </Text>
            </View>
          )}
          
          {/* Phase indicator - only show when exercise is detected and ready */}
          {detectedExercise !== 'None' && stanceStatus === 'READY' && (
            <View style={styles.phaseIndicator}>
              <Text style={styles.phaseLabel}>Phase:</Text>
              <Text style={[styles.phaseValue, getPhaseColor(exercisePhase)]}>
                {getSimplifiedPhase(exercisePhase)}
              </Text>
            </View>
          )}

          <View style={styles.topRightButtons}>
            <TouchableOpacity
              style={styles.topButton}
              onPress={() => {
                const newState = !voiceEnabled;
                setVoiceEnabled(newState);
                voiceService.setVoiceEnabled(newState);
              }}
            >
              <Ionicons 
                name={voiceEnabled ? "volume-high" : "volume-mute"} 
                size={24} 
                color="white" 
              />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.topButton}
              onPress={handleFlipCamera}
            >
              <Text style={styles.topButtonText}>🔄</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Bottom Controls */}
        <View style={styles.bottomControls}>
          <View style={styles.controlsRow}>
            <TouchableOpacity
              style={[styles.recordButton, isRecording && styles.recordButtonActive]}
              onPress={handleToggleRecording}
            >
              <View style={[styles.recordButtonInner, isRecording && styles.recordButtonInnerActive]} />
            </TouchableOpacity>
          </View>

          {!isRecording && (
            <View style={styles.recordingTip}>
              <Text style={styles.recordingTipText}>
                💡 Tap to start recording • Place phone against wall or on tripod for best results
              </Text>
            </View>
          )}

          {isRecording && (
            <View style={styles.recordingIndicator}>
              <View style={styles.recordingDot} />
              <Text style={styles.recordingText}>Recording...</Text>
            </View>
          )}
        </View>
      </SafeAreaView>

      {/* Achievement Celebration Modal */}
      <AchievementCelebrationModal
        visible={showCelebration}
        achievement={currentAchievement}
        onDismiss={handleCelebrationDismiss}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'black',
  },
  cameraView: {
    ...StyleSheet.absoluteFillObject,
  },
  uiContainer: {
    flex: 1,
    justifyContent: 'space-between',
    zIndex: 150,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingHorizontal: 20,
    paddingTop: 10,
    flexWrap: 'wrap',
  },
  topRightButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  topButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  topButtonText: {
    color: 'white',
    fontSize: 20,
  },
  statsContainer: {
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    borderRadius: 20,
    paddingHorizontal: 20,
    paddingVertical: 10,
    flexDirection: 'row',
    gap: 20,
    marginBottom: 10,
  },
  stanceIndicator: {
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    borderRadius: 15,
    paddingHorizontal: 12,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    gap: 6,
  },
  stanceStatusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  stanceStatusText: {
    fontSize: 12,
    fontWeight: '600',
  },
  phaseIndicator: {
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    borderRadius: 15,
    paddingHorizontal: 15,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    gap: 8,
  },
  phaseLabel: {
    color: 'rgba(255, 255, 255, 0.7)',
    fontSize: 12,
  },
  statItem: {
    alignItems: 'center',
  },
  statLabel: {
    color: 'rgba(255, 255, 255, 0.7)',
    fontSize: 12,
    marginBottom: 2,
  },
  statValue: {
    color: 'white',
    fontSize: 18,
    fontWeight: 'bold',
  },
  bottomControls: {
    alignItems: 'center',
    paddingBottom: 30,
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  recordButton: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 4,
    borderColor: 'white',
  },
  recordButtonActive: {
    borderColor: UI_COLORS.DANGER,
  },
  recordButtonInner: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: UI_COLORS.DANGER,
  },
  recordButtonInnerActive: {
    borderRadius: 8,
    width: 30,
    height: 30,
  },
  recordingIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 10,
    backgroundColor: 'rgba(255, 0, 0, 0.2)',
    paddingHorizontal: 15,
    paddingVertical: 5,
    borderRadius: 15,
  },
  recordingDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: UI_COLORS.DANGER,
    marginRight: 8,
  },
  recordingText: {
    color: 'white',
    fontSize: 14,
  },
  recordingTip: {
    marginTop: 15,
    paddingHorizontal: 20,
    paddingVertical: 10,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    borderRadius: 15,
    maxWidth: '90%',
  },
  recordingTipText: {
    color: 'rgba(255, 255, 255, 0.9)',
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 18,
  },
  confidenceText: {
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.7)',
  },
  phaseValue: {
    fontSize: 14,
    fontWeight: 'bold',
  },
  repValue: {
    fontSize: 24,
    fontWeight: 'bold',
    color: UI_COLORS.SUCCESS,
    textShadowColor: UI_COLORS.SUCCESS + '80',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 4,
  },
  // Stance guidance message styles
  stanceMessageContainer: {
    position: 'absolute',
    top: '40%',
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 100,
  },
  stanceMessageBox: {
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    borderRadius: 20,
    paddingHorizontal: 24,
    paddingVertical: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: '#FFA500',
  },
  stanceMessageIcon: {
    fontSize: 24,
    color: '#FFA500',
  },
  stanceMessageText: {
    color: 'white',
    fontSize: 16,
    fontWeight: '500',
  },
  // Session rep counters styles
  sessionCountersContainer: {
    position: 'absolute',
    left: 20,
    top: '50%',
    transform: [{ translateY: -80 }], // Center vertically (adjust based on container height)
    zIndex: 50,
    gap: 12,
  },
  sessionCounterBox: {
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    borderRadius: 12,
    padding: 12,
    minWidth: 100,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  sessionCounterHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  sessionCounterLabel: {
    color: 'rgba(255, 255, 255, 0.8)',
    fontSize: 12,
    fontWeight: '600',
    textTransform: 'uppercase',
  },
  sessionCounterValue: {
    color: UI_COLORS.SUCCESS,
    fontSize: 28,
    fontWeight: 'bold',
    textAlign: 'center',
    textShadowColor: UI_COLORS.SUCCESS + '80',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 4,
  },
  exerciseNameValue: {
    fontSize: 18, // Slightly smaller for text vs numbers
  },
  // Ready overlay styles
  readyOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 100,
  },
  readyMessageContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 40,
  },
  readyTitle: {
    color: 'white',
    fontSize: 20,
    fontWeight: '600',
    marginTop: 16,
    marginBottom: 24,
    textAlign: 'center',
  },
  readyCountdown: {
    color: 'white',
    fontSize: 64,
    fontWeight: 'bold',
    marginBottom: 16,
  },
  readyArrow: {
    marginTop: 8,
  },
  // Countdown overlay styles
  countdownOverlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 100,
    pointerEvents: 'box-none',
  },
  countdownText: {
    color: 'white',
    fontSize: 120,
    fontWeight: 'bold',
  },
});

export default CameraScreen;
