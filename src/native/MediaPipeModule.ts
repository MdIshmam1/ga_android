import { NativeModules, NativeEventEmitter, Platform } from 'react-native';
import type { PoseLandmarks } from '../types/pose';

interface MediaPipeNativeModule {
  processFrame(
    imageBuffer: any,
    width: number,
    height: number,
    orientation: number
  ): Promise<boolean>;
  setOnLandmarksDetected?(callback: (event: PoseLandmarks) => void): void;
}

const { RNMediaPipe } = NativeModules;

class MediaPipeModule {
  private eventEmitter: NativeEventEmitter | null = null;
  private landmarksListener: any = null;

  constructor() {
    if (Platform.OS === 'ios' && RNMediaPipe) {
      // iOS doesn't use EventEmitter for this module
    } else if (Platform.OS === 'android' && RNMediaPipe) {
      this.eventEmitter = new NativeEventEmitter(RNMediaPipe);
    }
  }

  /**
   * Process a camera frame for pose detection
   */
  async processFrame(
    imageBuffer: any,
    width: number,
    height: number,
    orientation: number = 0
  ): Promise<boolean> {
    if (!RNMediaPipe) {
      throw new Error('MediaPipe module is not available');
    }

    return RNMediaPipe.processFrame(imageBuffer, width, height, orientation);
  }

  /**
   * Subscribe to pose landmark detection results
   */
  onLandmarksDetected(callback: (landmarks: PoseLandmarks) => void) {
    if (!RNMediaPipe) {
      console.warn('MediaPipe module is not available');
      return () => {};
    }

    if (Platform.OS === 'ios') {
      // iOS uses a direct callback
      RNMediaPipe.setOnLandmarksDetected?.(callback);
      return () => {
        // Cleanup for iOS
      };
    } else if (Platform.OS === 'android' && this.eventEmitter) {
      // Android uses EventEmitter
      this.landmarksListener = this.eventEmitter.addListener(
        'onLandmarksDetected',
        callback
      );
      return () => {
        this.landmarksListener?.remove();
      };
    }

    return () => {};
  }

  /**
   * Clean up resources
   */
  dispose() {
    if (this.landmarksListener) {
      this.landmarksListener.remove();
      this.landmarksListener = null;
    }
  }
}

export default new MediaPipeModule();