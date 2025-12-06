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
import NativeCameraView, { NativeCameraViewRef } from '../components/NativeCameraView';
import MediaPipeModule from '../native/MediaPipeModule';
import SVGPoseOverlay from '../components/SVGPoseOverlay';
import { UI_COLORS, EXERCISES } from '../utils/constants';
import type { PoseLandmarks } from '../types/pose';
import { PoseLandmarkType } from '../types/pose';
import { ExerciseManager } from '../services/ExerciseManager';
import { supabaseWorkoutService } from '../services/SupabaseWorkoutService';
import { transformLandmarksForOrientation } from '../utils/poseUtils';

const { width: screenWidth, height: screenHeight } = Dimensions.get('window');

const CameraScreen: React.FC = () => {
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

  useEffect(() => {
    // Start camera when component mounts
    cameraRef.current?.startCamera();
    // Initialize and reset workout session when camera starts
    supabaseWorkoutService.initialize().then(() => {
      supabaseWorkoutService.resetSession();
    });

    return () => {
      // Stop camera when component unmounts
      cameraRef.current?.stopCamera();
      // End workout session when leaving camera
      supabaseWorkoutService.endWorkoutSession();
    };
  }, []);

  // Allow orientation changes when camera screen is focused
  // Note: Info.plist already supports all orientations, so the app will rotate
  // Other screens will naturally stay in their preferred orientation
  useFocusEffect(
    React.useCallback(() => {
      // Camera screen is focused - allow all orientations
      // The native camera view will handle orientation changes
      return () => {
        // Camera screen is unfocused - orientation will be handled by other screens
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
      
      setIsProperStance(properStance);
      setStanceStatus(status);
      setStanceMessage(message);
      
      // Update detected exercise
      if (detectionResult.detectedExercise) {
        const exerciseId = detectionResult.detectedExercise.id;
        setDetectedExercise(detectionResult.detectedExercise.name);
        setExerciseConfidence(Math.round(detectionResult.confidence * 100));
        
        // Track exercise changes
        if (currentExerciseId !== exerciseId) {
          setCurrentExerciseId(exerciseId);
        }
      } else {
        setDetectedExercise('None');
        setExerciseConfidence(0);
        setCurrentExerciseId(null);
      }
      
      // Update rep count and record workouts
      const prevRepCount = repCount;
      setRepCount(detectionResult.repCount);
      setPreviousRepCount(prevRepCount);
      
      // Record workout when rep count increases (or time increases for plank)
      if (detectionResult.detectedExercise) {
        const exerciseId = detectionResult.detectedExercise.id;
        const exerciseName = detectionResult.detectedExercise.name;
        
        // Record rep increment when rep count increases
        if (detectionResult.repCount > prevRepCount) {
          supabaseWorkoutService.recordRep(
            exerciseId,
            exerciseName,
            detectionResult.repCount,
            prevRepCount,
            now
          );
          console.log(`🎉 [CameraScreen] Rep count updated: ${prevRepCount} → ${detectionResult.repCount}`);
        }
      }
      
      // Update phase for debugging
      setExercisePhase(detectionResult.phase);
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
    navigation.goBack();
  };

  const handleToggleRecording = async () => {
    if (isRecording) {
      // Stop recording
      console.log('[CameraScreen] 🛑 STOP RECORDING button pressed');
      const success = await cameraRef.current?.stopRecording();
      if (success) {
        setIsRecording(false);
        // End workout session when recording stops
        console.log('[CameraScreen] ✅ Recording stopped, ending workout session');
        await supabaseWorkoutService.endWorkoutSession();
        // Reset session state to ensure next recording creates a new session
        supabaseWorkoutService.resetSession();
        console.log('[CameraScreen] ✅ Session cleared, ready for next recording');
        Alert.alert('Recording Stopped', 'Your workout has been saved!');
      }
    } else {
      // Start recording
      console.log('[CameraScreen] ▶️ START RECORDING button pressed');
      const success = await cameraRef.current?.startRecording();
      if (success) {
        setIsRecording(true);
        // Start a new workout session when recording starts
        // This will automatically end any existing session first
        console.log('[CameraScreen] ✅ Recording started, creating NEW workout session');
        const newSession = await supabaseWorkoutService.startWorkoutSession();
        if (newSession) {
          console.log('[CameraScreen] ✅ New session created:', newSession.id);
        } else {
          console.error('[CameraScreen] ❌ Failed to create new session');
          Alert.alert('Error', 'Failed to create workout session');
        }
      } else {
        Alert.alert('Error', 'Failed to start recording');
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

          <View style={styles.statsContainer}>
            <View style={styles.statItem}>
              <Text style={styles.statLabel}>Exercise</Text>
              <TouchableOpacity onPress={handleSelectExercise}>
                <Text style={styles.statValue}>
                  {detectedExercise}
                </Text>
                {exerciseConfidence > 0 && (
                  <Text style={styles.confidenceText}>{exerciseConfidence}%</Text>
                )}
              </TouchableOpacity>
            </View>
            <View style={styles.statItem}>
              <Text style={styles.statLabel}>Reps</Text>
              <Text style={[styles.statValue, styles.repValue]}>{repCount}</Text>
            </View>
          </View>
          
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

          <TouchableOpacity
            style={styles.topButton}
            onPress={handleFlipCamera}
          >
            <Text style={styles.topButtonText}>🔄</Text>
          </TouchableOpacity>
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
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingHorizontal: 20,
    paddingTop: 10,
    flexWrap: 'wrap',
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
});

export default CameraScreen;
