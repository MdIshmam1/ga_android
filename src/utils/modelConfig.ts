/**
 * MediaPipe Model Configuration
 *
 * Models are stored in:
 * - iOS: ios/Models/
 * - Android: android/app/src/main/assets/models/
 */

export enum ModelType {
  LITE = 'pose_landmarker_lite',
  FULL = 'pose_landmarker_full',
  HEAVY = 'pose_landmarker_heavy',
}

export interface ModelConfig {
  name: string;
  filename: string;
  description: string;
  fps: string;
  accuracy: string;
  size: string;
}

export const AVAILABLE_MODELS: Record<ModelType, ModelConfig> = {
  [ModelType.LITE]: {
    name: 'Lite',
    filename: 'pose_landmarker_lite.task',
    description: 'Fastest model, good for real-time tracking',
    fps: '30+ fps',
    accuracy: 'Good',
    size: '5.5 MB',
  },
  [ModelType.FULL]: {
    name: 'Full',
    filename: 'pose_landmarker_full.task',
    description: 'Balanced performance and accuracy',
    fps: '20-30 fps',
    accuracy: 'Very Good',
    size: '9.2 MB',
  },
  [ModelType.HEAVY]: {
    name: 'Heavy',
    filename: 'pose_landmarker_heavy.task',
    description: 'Most accurate, for detailed analysis',
    fps: '10-20 fps',
    accuracy: 'Excellent',
    size: '~25 MB',
  },
};

// Default model to use
export const DEFAULT_MODEL = ModelType.FULL;

/**
 * Get the model path for the current platform
 */
export function getModelPath(modelType: ModelType = DEFAULT_MODEL): string {
  const config = AVAILABLE_MODELS[modelType];
  return config.filename;
}

/**
 * Model installation status
 * Note: Both LITE and FULL models have been installed
 */
export const INSTALLED_MODELS = [
  ModelType.LITE,
  ModelType.FULL,
];