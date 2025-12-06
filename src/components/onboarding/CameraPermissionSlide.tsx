import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Linking,
  Alert,
  PermissionsAndroid,
  Platform,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { UI_COLORS } from '../../utils/constants';

// Helper function to add opacity to hex color
const addOpacity = (hex: string, opacity: string): string => {
  return `${hex}${opacity}`;
};

// Pre-compute color values to avoid issues with StyleSheet evaluation
const PRIMARY_OPACITY_15 = addOpacity(UI_COLORS.PRIMARY, '15');
const PRIMARY_OPACITY_10 = addOpacity(UI_COLORS.PRIMARY, '10');
const SUCCESS_OPACITY_15 = addOpacity(UI_COLORS.SUCCESS, '15');
const DANGER_OPACITY_15 = addOpacity(UI_COLORS.DANGER, '15');

// Try to import react-native-vision-camera if available
let Camera: any = null;
try {
  const visionCamera = require('react-native-vision-camera');
  Camera = visionCamera.Camera;
} catch (e) {
  // react-native-vision-camera not installed, will use alternative permission methods
  console.log('[CameraPermission] react-native-vision-camera not available, using alternative methods');
}

const checkCameraPermission = async (): Promise<'undetermined' | 'granted' | 'denied'> => {
  if (Camera) {
    try {
      const status = await Camera.getCameraPermissionStatus();
      return status;
    } catch (error) {
      console.error('[CameraPermission] Error checking with vision camera:', error);
    }
  }
  
  // Fallback: Use react-native-permissions if available, or return undetermined
  if (Platform.OS === 'android') {
    try {
      const granted = await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.CAMERA);
      return granted ? 'granted' : 'denied';
    } catch (error) {
      console.error('[CameraPermission] Error checking Android permission:', error);
    }
  }
  
  // Default to undetermined if we can't check
  return 'undetermined';
};

const requestCameraPermission = async (): Promise<'granted' | 'denied'> => {
  if (Camera) {
    try {
      const status = await Camera.requestCameraPermission();
      return status;
    } catch (error) {
      console.error('[CameraPermission] Error requesting with vision camera:', error);
    }
  }
  
  // Fallback: Use react-native-permissions for Android
  if (Platform.OS === 'android') {
    try {
      const granted = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.CAMERA);
      return granted === PermissionsAndroid.RESULTS.GRANTED ? 'granted' : 'denied';
    } catch (error) {
      console.error('[CameraPermission] Error requesting Android permission:', error);
      Alert.alert('Error', 'Failed to request camera permission');
    }
  } else {
    // iOS: Camera permission is typically requested automatically when accessing camera
    // For now, show an alert directing user to settings
    Alert.alert(
      'Camera Permission',
      'Please enable camera access in Settings > Privacy & Security > Camera',
      [{ text: 'OK' }]
    );
  }
  
  return 'denied';
};

const CameraPermissionSlide: React.FC = () => {
  const [permissionStatus, setPermissionStatus] = useState<'undetermined' | 'granted' | 'denied'>('undetermined');
  const [isRequesting, setIsRequesting] = useState(false);

  useEffect(() => {
    checkPermission();
  }, []);

  const checkPermission = async () => {
    try {
      const status = await checkCameraPermission();
      setPermissionStatus(status);
    } catch (error) {
      console.error('[CameraPermission] Error checking status:', error);
    }
  };

  const handleRequestPermission = async () => {
    setIsRequesting(true);
    try {
      const status = await requestCameraPermission();
      setPermissionStatus(status);
    } catch (error) {
      console.error('[CameraPermission] Error requesting:', error);
      Alert.alert('Error', 'Failed to request camera permission');
    } finally {
      setIsRequesting(false);
    }
  };

  const openSettings = () => {
    Linking.openSettings();
  };

  return (
    <View style={styles.container}>
      <View style={styles.illustrationContainer}>
        <View style={[
          styles.iconCircle,
          permissionStatus === 'granted' && styles.iconCircleGranted,
          permissionStatus === 'denied' && styles.iconCircleDenied,
        ]}>
          {permissionStatus === 'granted' ? (
            <Ionicons name="checkmark-circle" size={80} color={UI_COLORS.SUCCESS} />
          ) : permissionStatus === 'denied' ? (
            <Ionicons name="close-circle" size={80} color={UI_COLORS.DANGER} />
          ) : (
            <Ionicons name="camera" size={80} color={UI_COLORS.PRIMARY} />
          )}
        </View>
      </View>
      <View style={styles.content}>
        <Text style={styles.title}>
          {permissionStatus === 'granted' 
            ? 'Camera Access Granted!' 
            : permissionStatus === 'denied'
            ? 'Camera Access Denied'
            : 'Camera Access Needed'
          }
        </Text>
        
        <Text style={styles.subtitle}>
          {permissionStatus === 'granted' 
            ? "You're all set! We can now track your exercises and count your reps automatically."
            : permissionStatus === 'denied'
            ? "We need camera access to track your exercises. Please enable it in your device settings."
            : "To track your exercises and count reps, we need access to your camera. Your privacy is important - video is processed on-device and never uploaded."
          }
        </Text>

        {permissionStatus !== 'granted' && (
          <View style={styles.privacyNote}>
            <Ionicons name="shield-checkmark-outline" size={20} color={UI_COLORS.PRIMARY} />
            <Text style={styles.privacyText}>
              Video is processed locally on your device. We never store or upload your footage.
            </Text>
          </View>
        )}

        {permissionStatus === 'undetermined' && (
          <TouchableOpacity 
            style={styles.permissionButton}
            onPress={handleRequestPermission}
            disabled={isRequesting}
          >
            <Ionicons name="camera-outline" size={24} color="white" />
            <Text style={styles.permissionButtonText}>
              {isRequesting ? 'Requesting...' : 'Enable Camera Access'}
            </Text>
          </TouchableOpacity>
        )}

        {permissionStatus === 'denied' && (
          <TouchableOpacity 
            style={[styles.permissionButton, styles.settingsButton]}
            onPress={openSettings}
          >
            <Ionicons name="settings-outline" size={24} color="white" />
            <Text style={styles.permissionButtonText}>Open Settings</Text>
          </TouchableOpacity>
        )}

        {permissionStatus === 'granted' && (
          <View style={styles.successContainer}>
            <View style={styles.successBadge}>
              <Ionicons name="checkmark" size={20} color={UI_COLORS.SUCCESS} />
              <Text style={styles.successText}>Ready to track your workouts!</Text>
            </View>
          </View>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 60,
  },
  illustrationContainer: {
    height: 220,
    justifyContent: 'center',
    alignItems: 'center',
  },
  iconCircle: {
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: PRIMARY_OPACITY_15,
    justifyContent: 'center',
    alignItems: 'center',
  },
  iconCircleGranted: {
    backgroundColor: SUCCESS_OPACITY_15,
  },
  iconCircleDenied: {
    backgroundColor: DANGER_OPACITY_15,
  },
  content: {
    flex: 1,
    paddingTop: 20,
  },
  title: {
    fontSize: 32,
    fontWeight: 'bold',
    color: UI_COLORS.DARK,
    marginBottom: 16,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 17,
    color: UI_COLORS.DARK,
    opacity: 0.7,
    lineHeight: 26,
    textAlign: 'center',
    marginBottom: 24,
  },
  privacyNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: PRIMARY_OPACITY_10,
    padding: 16,
    borderRadius: 12,
    marginBottom: 32,
    gap: 12,
  },
  privacyText: {
    flex: 1,
    fontSize: 14,
    color: UI_COLORS.DARK,
    opacity: 0.8,
    lineHeight: 20,
  },
  permissionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: UI_COLORS.PRIMARY,
    paddingVertical: 16,
    paddingHorizontal: 32,
    borderRadius: 30,
    gap: 10,
    alignSelf: 'center',
  },
  settingsButton: {
    backgroundColor: '#666',
  },
  permissionButtonText: {
    fontSize: 17,
    fontWeight: '600',
    color: 'white',
  },
  successContainer: {
    alignItems: 'center',
    marginTop: 20,
  },
  successBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: SUCCESS_OPACITY_15,
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 25,
    gap: 8,
  },
  successText: {
    fontSize: 16,
    fontWeight: '500',
    color: UI_COLORS.SUCCESS,
  },
});

export default CameraPermissionSlide;

