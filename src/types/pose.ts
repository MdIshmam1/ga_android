/**
 * Type definitions for MediaPipe Pose Detection
 */

export interface Landmark {
  x: number;
  y: number;
  z?: number;
  visibility?: number;
  presence?: number;
}

export interface PoseLandmarks {
  landmarks: Landmark[];
  worldLandmarks?: Landmark[];
  timestamp: number;
  hasPose: boolean;
  // Debug info from native coordinate transformation
  viewWidth?: number;
  viewHeight?: number;
  cameraWidth?: number;
  cameraHeight?: number;
}

export enum PoseLandmarkType {
  NOSE = 0,
  LEFT_EYE_INNER = 1,
  LEFT_EYE = 2,
  LEFT_EYE_OUTER = 3,
  RIGHT_EYE_INNER = 4,
  RIGHT_EYE = 5,
  RIGHT_EYE_OUTER = 6,
  LEFT_EAR = 7,
  RIGHT_EAR = 8,
  LEFT_MOUTH = 9,
  RIGHT_MOUTH = 10,
  LEFT_SHOULDER = 11,
  RIGHT_SHOULDER = 12,
  LEFT_ELBOW = 13,
  RIGHT_ELBOW = 14,
  LEFT_WRIST = 15,
  RIGHT_WRIST = 16,
  LEFT_PINKY = 17,
  RIGHT_PINKY = 18,
  LEFT_INDEX = 19,
  RIGHT_INDEX = 20,
  LEFT_THUMB = 21,
  RIGHT_THUMB = 22,
  LEFT_HIP = 23,
  RIGHT_HIP = 24,
  LEFT_KNEE = 25,
  RIGHT_KNEE = 26,
  LEFT_ANKLE = 27,
  RIGHT_ANKLE = 28,
  LEFT_HEEL = 29,
  RIGHT_HEEL = 30,
  LEFT_FOOT_INDEX = 31,
  RIGHT_FOOT_INDEX = 32,
}

export interface Exercise {
  id: string;
  name: string;
  category: 'strength' | 'cardio' | 'flexibility' | 'balance';
  targetMuscles: string[];
  keyPoints: PoseLandmarkType[];
}

export interface RepCount {
  exercise: string;
  count: number;
  startTime: number;
  lastRepTime: number;
  averageRepDuration: number;
}

export interface FormFeedback {
  isCorrect: boolean;
  score: number; // 0-100
  messages: string[];
  corrections: {
    landmark: PoseLandmarkType;
    message: string;
    severity: 'low' | 'medium' | 'high';
  }[];
}

export interface WorkoutSession {
  id: string;
  startTime: Date;
  endTime?: Date;
  exercises: {
    exercise: Exercise;
    reps: number;
    sets: number;
    formScore: number;
  }[];
  videoPath?: string;
}

export const POSE_CONNECTIONS: [PoseLandmarkType, PoseLandmarkType][] = [
  // Face
  [PoseLandmarkType.LEFT_EAR, PoseLandmarkType.LEFT_EYE_OUTER],
  [PoseLandmarkType.LEFT_EYE_OUTER, PoseLandmarkType.LEFT_EYE],
  [PoseLandmarkType.LEFT_EYE, PoseLandmarkType.LEFT_EYE_INNER],
  [PoseLandmarkType.LEFT_EYE_INNER, PoseLandmarkType.NOSE],
  [PoseLandmarkType.NOSE, PoseLandmarkType.RIGHT_EYE_INNER],
  [PoseLandmarkType.RIGHT_EYE_INNER, PoseLandmarkType.RIGHT_EYE],
  [PoseLandmarkType.RIGHT_EYE, PoseLandmarkType.RIGHT_EYE_OUTER],
  [PoseLandmarkType.RIGHT_EYE_OUTER, PoseLandmarkType.RIGHT_EAR],
  [PoseLandmarkType.LEFT_MOUTH, PoseLandmarkType.RIGHT_MOUTH],

  // Torso
  [PoseLandmarkType.LEFT_SHOULDER, PoseLandmarkType.RIGHT_SHOULDER],
  [PoseLandmarkType.LEFT_SHOULDER, PoseLandmarkType.LEFT_HIP],
  [PoseLandmarkType.RIGHT_SHOULDER, PoseLandmarkType.RIGHT_HIP],
  [PoseLandmarkType.LEFT_HIP, PoseLandmarkType.RIGHT_HIP],

  // Left arm
  [PoseLandmarkType.LEFT_SHOULDER, PoseLandmarkType.LEFT_ELBOW],
  [PoseLandmarkType.LEFT_ELBOW, PoseLandmarkType.LEFT_WRIST],
  [PoseLandmarkType.LEFT_WRIST, PoseLandmarkType.LEFT_PINKY],
  [PoseLandmarkType.LEFT_WRIST, PoseLandmarkType.LEFT_INDEX],
  [PoseLandmarkType.LEFT_WRIST, PoseLandmarkType.LEFT_THUMB],
  [PoseLandmarkType.LEFT_PINKY, PoseLandmarkType.LEFT_INDEX],

  // Right arm
  [PoseLandmarkType.RIGHT_SHOULDER, PoseLandmarkType.RIGHT_ELBOW],
  [PoseLandmarkType.RIGHT_ELBOW, PoseLandmarkType.RIGHT_WRIST],
  [PoseLandmarkType.RIGHT_WRIST, PoseLandmarkType.RIGHT_PINKY],
  [PoseLandmarkType.RIGHT_WRIST, PoseLandmarkType.RIGHT_INDEX],
  [PoseLandmarkType.RIGHT_WRIST, PoseLandmarkType.RIGHT_THUMB],
  [PoseLandmarkType.RIGHT_PINKY, PoseLandmarkType.RIGHT_INDEX],

  // Left leg
  [PoseLandmarkType.LEFT_HIP, PoseLandmarkType.LEFT_KNEE],
  [PoseLandmarkType.LEFT_KNEE, PoseLandmarkType.LEFT_ANKLE],
  [PoseLandmarkType.LEFT_ANKLE, PoseLandmarkType.LEFT_HEEL],
  [PoseLandmarkType.LEFT_ANKLE, PoseLandmarkType.LEFT_FOOT_INDEX],
  [PoseLandmarkType.LEFT_HEEL, PoseLandmarkType.LEFT_FOOT_INDEX],

  // Right leg
  [PoseLandmarkType.RIGHT_HIP, PoseLandmarkType.RIGHT_KNEE],
  [PoseLandmarkType.RIGHT_KNEE, PoseLandmarkType.RIGHT_ANKLE],
  [PoseLandmarkType.RIGHT_ANKLE, PoseLandmarkType.RIGHT_HEEL],
  [PoseLandmarkType.RIGHT_ANKLE, PoseLandmarkType.RIGHT_FOOT_INDEX],
  [PoseLandmarkType.RIGHT_HEEL, PoseLandmarkType.RIGHT_FOOT_INDEX],
];