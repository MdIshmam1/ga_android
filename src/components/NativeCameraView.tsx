import React, { useRef, useImperativeHandle, forwardRef } from 'react';
import {
  requireNativeComponent,
  ViewStyle,
  NativeModules,
  findNodeHandle,
  UIManager,
  Platform,
} from 'react-native';

interface NativeCameraViewProps {
  style?: ViewStyle;
  onFrameProcessed?: (event: { nativeEvent: { success: boolean } }) => void;
  onLandmarksDetected?: (event: { nativeEvent: any }) => void;
  onOrientationChanged?: (event: { nativeEvent: { orientation: number } }) => void;
}

export interface NativeCameraViewRef {
  startCamera: () => void;
  stopCamera: () => void;
  flipCamera: () => void;
  startRecording: () => Promise<boolean>;
  stopRecording: () => Promise<boolean>;
}

const RNCameraView = requireNativeComponent<NativeCameraViewProps>('RNCameraView');

const NativeCameraView = forwardRef<NativeCameraViewRef, NativeCameraViewProps>(
  ({ style, onFrameProcessed, onLandmarksDetected, onOrientationChanged }, ref) => {
    const cameraRef = useRef(null);

    const sendCommand = (command: string, args: any[] = []) => {
      const handle = findNodeHandle(cameraRef.current);
      if (!handle) {
        console.warn('Camera view not found');
        return;
      }

      if (Platform.OS === 'ios') {
        const manager = NativeModules.RNCameraViewManager;
        if (manager && manager[command]) {
          manager[command](handle, ...args);
        }
      } else if (Platform.OS === 'android') {
        UIManager.dispatchViewManagerCommand(
          handle,
          UIManager.getViewManagerConfig('RNCameraView').Commands[command],
          args
        );
      }
    };

    useImperativeHandle(ref, () => ({
      startCamera: () => {
        sendCommand('startCamera');
      },
      stopCamera: () => {
        sendCommand('stopCamera');
      },
      flipCamera: () => {
        sendCommand('flipCamera');
      },
      startRecording: async () => {
        return new Promise((resolve) => {
          const manager = NativeModules.RNCameraViewManager;
          const handle = findNodeHandle(cameraRef.current);
          if (manager && handle) {
            manager.startRecording(handle)
              .then(() => resolve(true))
              .catch(() => resolve(false));
          } else {
            resolve(false);
          }
        });
      },
      stopRecording: async () => {
        return new Promise((resolve) => {
          const manager = NativeModules.RNCameraViewManager;
          const handle = findNodeHandle(cameraRef.current);
          if (manager && handle) {
            manager.stopRecording(handle)
              .then(() => resolve(true))
              .catch(() => resolve(false));
          } else {
            resolve(false);
          }
        });
      },
    }));

    return (
      <RNCameraView
        ref={cameraRef}
        style={style}
        onFrameProcessed={onFrameProcessed}
        onLandmarksDetected={onLandmarksDetected}
        onOrientationChanged={onOrientationChanged}
      />
    );
  }
);

NativeCameraView.displayName = 'NativeCameraView';

export default NativeCameraView;