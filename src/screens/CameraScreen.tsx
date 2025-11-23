import React, { useEffect, useState, useRef } from 'react';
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
import { useNavigation } from '@react-navigation/native';
import NativeCameraView, { NativeCameraViewRef } from '../components/NativeCameraView';
import MediaPipeModule from '../native/MediaPipeModule';
import SVGPoseOverlay from '../components/SVGPoseOverlay';
import { UI_COLORS } from '../utils/constants';
import type { PoseLandmarks } from '../types/pose';

const { width: screenWidth, height: screenHeight } = Dimensions.get('window');

const CameraScreen: React.FC = () => {
  const navigation = useNavigation();
  const cameraRef = useRef<NativeCameraViewRef>(null);

  // State
  const [isRecording, setIsRecording] = useState(false);
  const [currentExercise, setCurrentExercise] = useState('None');
  const [repCount, setRepCount] = useState(0);
  const [formScore, setFormScore] = useState(100);
  const [poseLandmarks, setPoseLandmarks] = useState<PoseLandmarks | null>(null);

  useEffect(() => {
    // Start camera when component mounts
    cameraRef.current?.startCamera();

    return () => {
      // Stop camera when component unmounts
      cameraRef.current?.stopCamera();
    };
  }, []);

  const processLandmarks = (landmarks: PoseLandmarks) => {
    if (landmarks.hasPose) {
      // Update form score based on landmark confidence
      const avgConfidence = landmarks.landmarks.reduce((acc, l) =>
        acc + (l.visibility || 0), 0) / landmarks.landmarks.length;
      setFormScore(Math.round(avgConfidence * 100));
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

  const handleLandmarksDetected = (event: { nativeEvent: any }) => {
    const landmarks = event.nativeEvent as PoseLandmarks;
    setPoseLandmarks(landmarks);
    processLandmarks(landmarks);
  };

  const handleSelectExercise = () => {
    Alert.alert(
      'Select Exercise',
      'Choose an exercise to track',
      [
        { text: 'Squats', onPress: () => setCurrentExercise('Squats') },
        { text: 'Push-ups', onPress: () => setCurrentExercise('Push-ups') },
        { text: 'Lunges', onPress: () => setCurrentExercise('Lunges') },
        { text: 'Jumping Jacks', onPress: () => setCurrentExercise('Jumping Jacks') },
        { text: 'None', onPress: () => setCurrentExercise('None') },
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
          // Frame processed callback
          console.log('Frame processed:', event.nativeEvent.success);
        }}
        onLandmarksDetected={handleLandmarksDetected}
      />

      {/* Pose Overlay */}
      <SVGPoseOverlay landmarks={poseLandmarks} />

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
                <Text style={styles.statValue}>{currentExercise}</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.statItem}>
              <Text style={styles.statLabel}>Reps</Text>
              <Text style={styles.statValue}>{repCount}</Text>
            </View>
            <View style={styles.statItem}>
              <Text style={styles.statLabel}>Form</Text>
              <Text style={[styles.statValue, { color: formScore > 80 ? UI_COLORS.SUCCESS : UI_COLORS.WARNING }]}>
                {formScore}%
              </Text>
            </View>
          </View>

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
});

export default CameraScreen;