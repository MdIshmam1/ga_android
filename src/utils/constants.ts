import { Exercise, PoseLandmarkType } from '../types/pose';

export const MEDIAPIPE_MODEL_URLS = {
  POSE_LANDMARKER_LITE: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
  POSE_LANDMARKER_FULL: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task',
  POSE_LANDMARKER_HEAVY: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_heavy/float16/1/pose_landmarker_heavy.task',
};

export const EXERCISES: Exercise[] = [
  {
    id: 'squat',
    name: 'Squat',
    category: 'strength',
    targetMuscles: ['quadriceps', 'glutes', 'hamstrings'],
    keyPoints: [
      PoseLandmarkType.LEFT_HIP,
      PoseLandmarkType.RIGHT_HIP,
      PoseLandmarkType.LEFT_KNEE,
      PoseLandmarkType.RIGHT_KNEE,
      PoseLandmarkType.LEFT_ANKLE,
      PoseLandmarkType.RIGHT_ANKLE,
    ],
  },
  {
    id: 'pushup',
    name: 'Push-up',
    category: 'strength',
    targetMuscles: ['chest', 'triceps', 'shoulders'],
    keyPoints: [
      PoseLandmarkType.LEFT_SHOULDER,
      PoseLandmarkType.RIGHT_SHOULDER,
      PoseLandmarkType.LEFT_ELBOW,
      PoseLandmarkType.RIGHT_ELBOW,
      PoseLandmarkType.LEFT_WRIST,
      PoseLandmarkType.RIGHT_WRIST,
    ],
  },
  {
    id: 'lunge',
    name: 'Lunge',
    category: 'strength',
    targetMuscles: ['quadriceps', 'glutes', 'hamstrings'],
    keyPoints: [
      PoseLandmarkType.LEFT_HIP,
      PoseLandmarkType.RIGHT_HIP,
      PoseLandmarkType.LEFT_KNEE,
      PoseLandmarkType.RIGHT_KNEE,
      PoseLandmarkType.LEFT_ANKLE,
      PoseLandmarkType.RIGHT_ANKLE,
    ],
  },
  {
    id: 'jumping_jack',
    name: 'Jumping Jack',
    category: 'cardio',
    targetMuscles: ['full body'],
    keyPoints: [
      PoseLandmarkType.LEFT_WRIST,
      PoseLandmarkType.RIGHT_WRIST,
      PoseLandmarkType.LEFT_ANKLE,
      PoseLandmarkType.RIGHT_ANKLE,
    ],
  },
  {
    id: 'plank',
    name: 'Plank',
    category: 'strength',
    targetMuscles: ['core', 'shoulders'],
    keyPoints: [
      PoseLandmarkType.LEFT_SHOULDER,
      PoseLandmarkType.RIGHT_SHOULDER,
      PoseLandmarkType.LEFT_HIP,
      PoseLandmarkType.RIGHT_HIP,
      PoseLandmarkType.LEFT_ANKLE,
      PoseLandmarkType.RIGHT_ANKLE,
    ],
  },
];

export const FORM_THRESHOLDS = {
  // Squat thresholds
  SQUAT_MIN_KNEE_ANGLE: 70,
  SQUAT_MAX_KNEE_ANGLE: 100,
  SQUAT_KNEE_ALIGNMENT_TOLERANCE: 15, // degrees

  // Push-up thresholds
  PUSHUP_MIN_ELBOW_ANGLE: 70,
  PUSHUP_MAX_ELBOW_ANGLE: 160,
  PUSHUP_BODY_ALIGNMENT_TOLERANCE: 20, // degrees

  // Lunge thresholds
  LUNGE_FRONT_KNEE_ANGLE: 90,
  LUNGE_BACK_KNEE_ANGLE: 90,
  LUNGE_ANGLE_TOLERANCE: 15, // degrees

  // General thresholds
  MIN_VISIBILITY_THRESHOLD: 0.5,
  MIN_PRESENCE_THRESHOLD: 0.5,
  SMOOTHING_ALPHA: 0.7,
  SMOOTHING_HISTORY_SIZE: 5,
};

export const UI_COLORS = {
  // Skeleton colors
  SKELETON_COLOR: '#00FF00',
  SKELETON_COLOR_LOW_CONFIDENCE: '#FFFF00',
  SKELETON_COLOR_ERROR: '#FF0000',

  // UI colors
  PRIMARY: '#4A90E2',
  SECONDARY: '#7B68EE',
  SUCCESS: '#00C851',
  WARNING: '#FFBB33',
  DANGER: '#FF4444',
  DARK: '#212121',
  LIGHT: '#F5F5F5',
};

export const CAMERA_SETTINGS = {
  DEFAULT_FPS: 30,
  DEFAULT_RESOLUTION: {
    width: 1280,
    height: 720,
  },
  PROCESSING_RESOLUTION: {
    width: 640,
    height: 480,
  },
  MIN_DETECTION_CONFIDENCE: 0.5,
  MIN_TRACKING_CONFIDENCE: 0.5,
};

export const VIDEO_SETTINGS = {
  CODEC: 'h264',
  BITRATE: 10000000, // 10 Mbps
  FRAME_RATE: 30,
  QUALITY: 'high' as const,
  FILE_TYPE: 'mp4' as const,
};