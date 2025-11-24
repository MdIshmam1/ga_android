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
import { ExerciseManager } from '../services/ExerciseManager';
import { workoutTrackingService } from '../services/WorkoutTrackingService';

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
  const [formScore, setFormScore] = useState(100);
  const [poseLandmarks, setPoseLandmarks] = useState<PoseLandmarks | null>(null);
  const [orientation, setOrientation] = useState<number>(0); // 0=portrait, 90=landscapeLeft, 180=upsideDown, 270=landscapeRight
  const [currentExerciseId, setCurrentExerciseId] = useState<string | null>(null);
  const [lastPoseDetectedTime, setLastPoseDetectedTime] = useState<number>(0);

  useEffect(() => {
    // Start camera when component mounts
    cameraRef.current?.startCamera();
    // Reset workout session when camera starts
    workoutTrackingService.resetSession();

    return () => {
      // Stop camera when component unmounts
      cameraRef.current?.stopCamera();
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
      // Update activity time for workout tracking
      const now = Date.now();
      workoutTrackingService.updateActivity(now);
      setLastPoseDetectedTime(now);

      // Process exercise detection
      const detectionResult = exerciseManager.processFrame(landmarks.landmarks);
      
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
        
        // For plank, record time periodically (every second)
        if (exerciseId === 'plank') {
          const timeSeconds = detectionResult.repCount; // For plank, repCount is actually seconds
          // Record time every second
          if (timeSeconds > prevRepCount && Math.floor(timeSeconds) > Math.floor(prevRepCount)) {
            const timeIncrement = Math.floor(timeSeconds) - Math.floor(prevRepCount);
            workoutTrackingService.recordTime(exerciseId, exerciseName, timeIncrement, now);
            console.log(`⏱️ [CameraScreen] Plank time: ${timeSeconds}s`);
          }
        } else {
          // Record rep increment when rep count increases
          if (detectionResult.repCount > prevRepCount) {
            workoutTrackingService.recordRep(
              exerciseId,
              exerciseName,
              detectionResult.repCount,
              prevRepCount,
              now
            );
            console.log(`🎉 [CameraScreen] Rep count updated: ${prevRepCount} → ${detectionResult.repCount}`);
          }
        }
      }
      
      // Update phase for debugging
      setExercisePhase(detectionResult.phase);
      
      // Update form score based on landmark confidence
      const avgConfidence = landmarks.landmarks.reduce((acc, l) =>
        acc + (l.visibility || 0), 0) / landmarks.landmarks.length;
      setFormScore(Math.round(avgConfidence * 100));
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
    }
  };

  const handleGoBack = () => {
    navigation.goBack();
  };

  const handleToggleRecording = async () => {
    if (isRecording) {
      // Stop recording
      const success = await cameraRef.current?.stopRecording();
      if (success) {
        setIsRecording(false);
        Alert.alert('Recording Stopped', 'Your workout has been saved!');
      }
    } else {
      // Start recording
      const success = await cameraRef.current?.startRecording();
      if (success) {
        setIsRecording(true);
      } else {
        Alert.alert('Error', 'Failed to start recording');
      }
    }
  };

  const handleFlipCamera = () => {
    cameraRef.current?.flipCamera();
  };

  const getPhaseColor = (phase: string) => {
    switch (phase) {
      case 'up':
        return { color: UI_COLORS.SUCCESS };
      case 'down':
        return { color: UI_COLORS.WARNING };
      case 'transition':
        return { color: UI_COLORS.PRIMARY };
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

      {/* Pose Overlay */}
      <SVGPoseOverlay landmarks={poseLandmarks} orientation={orientation} />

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
            <View style={styles.statItem}>
              <Text style={styles.statLabel}>Form</Text>
              <Text style={[styles.statValue, { color: formScore > 80 ? UI_COLORS.SUCCESS : UI_COLORS.WARNING }]}>
                {formScore}%
              </Text>
            </View>
          </View>
          
          {/* Phase indicator - only show when exercise is detected */}
          {detectedExercise !== 'None' && (
            <View style={styles.phaseIndicator}>
              <Text style={styles.phaseLabel}>Phase:</Text>
              <Text style={[styles.phaseValue, getPhaseColor(exercisePhase)]}>
                {exercisePhase.toUpperCase()}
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
});

export default CameraScreen;