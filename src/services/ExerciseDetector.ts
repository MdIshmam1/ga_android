import { Landmark, PoseLandmarkType, Exercise } from '../types/pose';
import { calculateAngle, isLandmarkVisible, getJointAngle } from '../utils/poseUtils';
import { EXERCISES, FORM_THRESHOLDS } from '../utils/constants';

export interface ExerciseState {
  currentExercise: Exercise | null;
  isInPosition: boolean;
  phase: 'rest' | 'down' | 'up' | 'transition';
  confidence: number;
}

/**
 * Service for detecting and classifying exercises based on pose landmarks
 */
export class ExerciseDetector {
  private currentExercise: Exercise | null = null;
  private exerciseHistory: ExerciseState[] = [];
  private historySize = 30; // Keep 1 second of history at 30fps

  /**
   * Detect which exercise is being performed
   */
  detectExercise(landmarks: Landmark[]): Exercise | null {
    if (!landmarks || landmarks.length === 0) {
      return null;
    }

    // Calculate confidence scores for each exercise
    const exerciseScores = EXERCISES.map(exercise => ({
      exercise,
      score: this.calculateExerciseConfidence(landmarks, exercise),
    }));

    // Find the exercise with the highest confidence
    const bestMatch = exerciseScores.reduce((prev, current) =>
      prev.score > current.score ? prev : current
    );

    // Only return if confidence is high enough
    if (bestMatch.score > 0.7) {
      this.currentExercise = bestMatch.exercise;
      return bestMatch.exercise;
    }

    return null;
  }

  /**
   * Calculate confidence score for a specific exercise
   */
  private calculateExerciseConfidence(
    landmarks: Landmark[],
    exercise: Exercise
  ): number {
    // Check if key landmarks are visible
    const visibleKeyPoints = exercise.keyPoints.filter(point =>
      landmarks[point] && isLandmarkVisible(landmarks[point])
    );

    if (visibleKeyPoints.length < exercise.keyPoints.length * 0.8) {
      return 0; // Not enough landmarks visible
    }

    let confidence = 0;

    switch (exercise.id) {
      case 'squat':
        confidence = this.detectSquatConfidence(landmarks);
        break;
      case 'pushup':
        confidence = this.detectPushupConfidence(landmarks);
        break;
      case 'lunge':
        confidence = this.detectLungeConfidence(landmarks);
        break;
      case 'jumping_jack':
        confidence = this.detectJumpingJackConfidence(landmarks);
        break;
      case 'plank':
        confidence = this.detectPlankConfidence(landmarks);
        break;
      default:
        confidence = 0;
    }

    return confidence;
  }

  /**
   * Detect squat confidence based on body position
   */
  private detectSquatConfidence(landmarks: Landmark[]): number {
    const leftHipAngle = getJointAngle(landmarks, 'hip', 'left');
    const rightHipAngle = getJointAngle(landmarks, 'hip', 'right');
    const leftKneeAngle = getJointAngle(landmarks, 'knee', 'left');
    const rightKneeAngle = getJointAngle(landmarks, 'knee', 'right');

    if (!leftHipAngle || !rightHipAngle || !leftKneeAngle || !rightKneeAngle) {
      return 0;
    }

    // Check if body is in squat-like position
    const hipAngle = (leftHipAngle + rightHipAngle) / 2;
    const kneeAngle = (leftKneeAngle + rightKneeAngle) / 2;

    let confidence = 0;

    // Hip should be bent (angle < 160 degrees)
    if (hipAngle < 160) {
      confidence += 0.3;
    }

    // Knees should be bent
    if (kneeAngle < 160) {
      confidence += 0.3;
    }

    // Check if feet are roughly shoulder-width apart
    const leftAnkle = landmarks[PoseLandmarkType.LEFT_ANKLE];
    const rightAnkle = landmarks[PoseLandmarkType.RIGHT_ANKLE];
    const leftShoulder = landmarks[PoseLandmarkType.LEFT_SHOULDER];
    const rightShoulder = landmarks[PoseLandmarkType.RIGHT_SHOULDER];

    if (leftAnkle && rightAnkle && leftShoulder && rightShoulder) {
      const ankleDistance = Math.abs(rightAnkle.x - leftAnkle.x);
      const shoulderDistance = Math.abs(rightShoulder.x - leftShoulder.x);
      const ratio = ankleDistance / shoulderDistance;

      if (ratio > 0.8 && ratio < 1.5) {
        confidence += 0.4;
      }
    }

    return confidence;
  }

  /**
   * Detect push-up confidence based on body position
   */
  private detectPushupConfidence(landmarks: Landmark[]): number {
    const leftElbowAngle = getJointAngle(landmarks, 'elbow', 'left');
    const rightElbowAngle = getJointAngle(landmarks, 'elbow', 'right');

    if (!leftElbowAngle || !rightElbowAngle) {
      return 0;
    }

    let confidence = 0;

    // Check if person is horizontal (using shoulders and hips)
    const leftShoulder = landmarks[PoseLandmarkType.LEFT_SHOULDER];
    const rightShoulder = landmarks[PoseLandmarkType.RIGHT_SHOULDER];
    const leftHip = landmarks[PoseLandmarkType.LEFT_HIP];
    const rightHip = landmarks[PoseLandmarkType.RIGHT_HIP];

    if (leftShoulder && rightShoulder && leftHip && rightHip) {
      const shoulderY = (leftShoulder.y + rightShoulder.y) / 2;
      const hipY = (leftHip.y + rightHip.y) / 2;

      // Check if body is roughly horizontal
      if (Math.abs(shoulderY - hipY) < 0.2) {
        confidence += 0.5;
      }

      // Check arm position
      const elbowAngle = (leftElbowAngle + rightElbowAngle) / 2;
      if (elbowAngle < 170) {
        confidence += 0.5;
      }
    }

    return confidence;
  }

  /**
   * Detect lunge confidence based on body position
   */
  private detectLungeConfidence(landmarks: Landmark[]): number {
    const leftKneeAngle = getJointAngle(landmarks, 'knee', 'left');
    const rightKneeAngle = getJointAngle(landmarks, 'knee', 'right');

    if (!leftKneeAngle || !rightKneeAngle) {
      return 0;
    }

    let confidence = 0;

    // One knee should be bent significantly more than the other
    const angleDifference = Math.abs(leftKneeAngle - rightKneeAngle);

    if (angleDifference > 30) {
      confidence += 0.4;
    }

    // One knee should be around 90 degrees
    if ((Math.abs(leftKneeAngle - 90) < 20) || (Math.abs(rightKneeAngle - 90) < 20)) {
      confidence += 0.6;
    }

    return confidence;
  }

  /**
   * Detect jumping jack confidence based on body position
   */
  private detectJumpingJackConfidence(landmarks: Landmark[]): number {
    const leftWrist = landmarks[PoseLandmarkType.LEFT_WRIST];
    const rightWrist = landmarks[PoseLandmarkType.RIGHT_WRIST];
    const leftAnkle = landmarks[PoseLandmarkType.LEFT_ANKLE];
    const rightAnkle = landmarks[PoseLandmarkType.RIGHT_ANKLE];
    const leftHip = landmarks[PoseLandmarkType.LEFT_HIP];
    const rightHip = landmarks[PoseLandmarkType.RIGHT_HIP];

    if (!leftWrist || !rightWrist || !leftAnkle || !rightAnkle || !leftHip || !rightHip) {
      return 0;
    }

    let confidence = 0;

    // Check if arms are raised
    const avgWristY = (leftWrist.y + rightWrist.y) / 2;
    const avgHipY = (leftHip.y + rightHip.y) / 2;

    if (avgWristY < avgHipY) {
      confidence += 0.5;
    }

    // Check if legs are apart
    const ankleDistance = Math.abs(rightAnkle.x - leftAnkle.x);
    const hipDistance = Math.abs(rightHip.x - leftHip.x);

    if (ankleDistance > hipDistance * 1.5) {
      confidence += 0.5;
    }

    return confidence;
  }

  /**
   * Detect plank confidence based on body position
   */
  private detectPlankConfidence(landmarks: Landmark[]): number {
    const leftShoulder = landmarks[PoseLandmarkType.LEFT_SHOULDER];
    const rightShoulder = landmarks[PoseLandmarkType.RIGHT_SHOULDER];
    const leftHip = landmarks[PoseLandmarkType.LEFT_HIP];
    const rightHip = landmarks[PoseLandmarkType.RIGHT_HIP];
    const leftAnkle = landmarks[PoseLandmarkType.LEFT_ANKLE];
    const rightAnkle = landmarks[PoseLandmarkType.RIGHT_ANKLE];

    if (!leftShoulder || !rightShoulder || !leftHip || !rightHip || !leftAnkle || !rightAnkle) {
      return 0;
    }

    let confidence = 0;

    // Calculate body alignment (should be straight)
    const shoulderCenter = {
      x: (leftShoulder.x + rightShoulder.x) / 2,
      y: (leftShoulder.y + rightShoulder.y) / 2,
    };
    const hipCenter = {
      x: (leftHip.x + rightHip.x) / 2,
      y: (leftHip.y + rightHip.y) / 2,
    };
    const ankleCenter = {
      x: (leftAnkle.x + rightAnkle.x) / 2,
      y: (leftAnkle.y + rightAnkle.y) / 2,
    };

    // Calculate angle of body line
    const bodyAngle = calculateAngle(
      shoulderCenter as Landmark,
      hipCenter as Landmark,
      ankleCenter as Landmark
    );

    // Body should be relatively straight (angle close to 180)
    if (Math.abs(bodyAngle - 180) < 30) {
      confidence += 0.7;
    }

    // Check if body is horizontal
    const heightDifference = Math.abs(shoulderCenter.y - ankleCenter.y);
    if (heightDifference < 0.3) {
      confidence += 0.3;
    }

    return confidence;
  }

  /**
   * Get the current exercise phase (for rep counting)
   */
  getExercisePhase(landmarks: Landmark[], exercise: Exercise): 'up' | 'down' | 'rest' {
    if (!exercise || !landmarks) {
      return 'rest';
    }

    switch (exercise.id) {
      case 'squat':
        return this.getSquatPhase(landmarks);
      case 'pushup':
        return this.getPushupPhase(landmarks);
      case 'lunge':
        return this.getLungePhase(landmarks);
      case 'jumping_jack':
        return this.getJumpingJackPhase(landmarks);
      default:
        return 'rest';
    }
  }

  private getSquatPhase(landmarks: Landmark[]): 'up' | 'down' | 'rest' {
    const leftKneeAngle = getJointAngle(landmarks, 'knee', 'left');
    const rightKneeAngle = getJointAngle(landmarks, 'knee', 'right');

    if (!leftKneeAngle || !rightKneeAngle) {
      return 'rest';
    }

    const avgKneeAngle = (leftKneeAngle + rightKneeAngle) / 2;

    if (avgKneeAngle < FORM_THRESHOLDS.SQUAT_MAX_KNEE_ANGLE) {
      return 'down';
    } else if (avgKneeAngle > 150) {
      return 'up';
    }

    return 'rest';
  }

  private getPushupPhase(landmarks: Landmark[]): 'up' | 'down' | 'rest' {
    const leftElbowAngle = getJointAngle(landmarks, 'elbow', 'left');
    const rightElbowAngle = getJointAngle(landmarks, 'elbow', 'right');

    if (!leftElbowAngle || !rightElbowAngle) {
      return 'rest';
    }

    const avgElbowAngle = (leftElbowAngle + rightElbowAngle) / 2;

    if (avgElbowAngle < FORM_THRESHOLDS.PUSHUP_MAX_ELBOW_ANGLE) {
      return 'down';
    } else if (avgElbowAngle > FORM_THRESHOLDS.PUSHUP_MAX_ELBOW_ANGLE) {
      return 'up';
    }

    return 'rest';
  }

  private getLungePhase(landmarks: Landmark[]): 'up' | 'down' | 'rest' {
    const leftKneeAngle = getJointAngle(landmarks, 'knee', 'left');
    const rightKneeAngle = getJointAngle(landmarks, 'knee', 'right');

    if (!leftKneeAngle || !rightKneeAngle) {
      return 'rest';
    }

    // Find the front knee (the one that's more bent)
    const frontKneeAngle = Math.min(leftKneeAngle, rightKneeAngle);

    if (Math.abs(frontKneeAngle - FORM_THRESHOLDS.LUNGE_FRONT_KNEE_ANGLE) < FORM_THRESHOLDS.LUNGE_ANGLE_TOLERANCE) {
      return 'down';
    } else if (frontKneeAngle > 150) {
      return 'up';
    }

    return 'rest';
  }

  private getJumpingJackPhase(landmarks: Landmark[]): 'up' | 'down' | 'rest' {
    const leftWrist = landmarks[PoseLandmarkType.LEFT_WRIST];
    const rightWrist = landmarks[PoseLandmarkType.RIGHT_WRIST];
    const leftHip = landmarks[PoseLandmarkType.LEFT_HIP];
    const rightHip = landmarks[PoseLandmarkType.RIGHT_HIP];

    if (!leftWrist || !rightWrist || !leftHip || !rightHip) {
      return 'rest';
    }

    const avgWristY = (leftWrist.y + rightWrist.y) / 2;
    const avgHipY = (leftHip.y + rightHip.y) / 2;

    if (avgWristY < avgHipY - 0.2) {
      return 'up';
    } else if (avgWristY > avgHipY) {
      return 'down';
    }

    return 'rest';
  }

  /**
   * Reset the detector state
   */
  reset() {
    this.currentExercise = null;
    this.exerciseHistory = [];
  }
}