import { Landmark, PoseLandmarkType } from '../../types/pose';
import { BaseExerciseDetector, ExerciseDetectionResult, ExercisePhase } from './BaseExerciseDetector';
import { getJointAngle, calculateDistance, calculateAngle } from '../../utils/poseUtils';

/**
 * Plank-specific thresholds
 */
const PLANK_THRESHOLDS = {
  // Starting position detection (plank position)
  STARTING_SHOULDER_ELBOW_ANGLE_MIN: 160, // Arms should be relatively straight (for plank)
  STARTING_SHOULDER_ELBOW_ANGLE_MAX: 180,
  STARTING_BODY_ALIGNMENT_TOLERANCE: 15, // Body should be relatively straight
  STARTING_HOLD_TIME_MS: 5000, // Must hold starting position for 5 seconds
  
  // Body alignment (shoulders, hips, ankles should be aligned)
  BODY_ALIGNMENT_ANGLE_MAX: 10, // Maximum deviation from straight line
  
  // Confidence thresholds
  MIN_CONFIDENCE_FOR_DETECTION: 0.7,
};

/**
 * Plank state machine states
 */
enum PlankState {
  REST = 'REST',
  ESTABLISHING_START = 'ESTABLISHING_START',
  HOLDING_START = 'HOLDING_START',
  COUNTING = 'COUNTING',
}

/**
 * Plank exercise detector - counts time held in plank position
 */
export class PlankDetector extends BaseExerciseDetector {
  private currentState: PlankState = PlankState.REST;
  private startPositionEstablished: boolean = false;
  private startPositionStartTime: number = 0;
  private countingStartTime: number = 0;
  private totalTimeMs: number = 0; // Total time including the 5 second hold
  
  // History for smoothing
  private shoulderElbowAngleHistory: number[] = [];
  private bodyAlignmentHistory: number[] = [];
  private readonly historySize = 5;

  detect(landmarks: Landmark[]): ExerciseDetectionResult {
    // Check if required landmarks are visible
    if (!this.areRequiredLandmarksVisible(landmarks)) {
      this.resetState();
      return {
        detected: false,
        confidence: 0,
        phase: 'rest',
      };
    }

    // Get key landmarks
    const leftShoulder = landmarks[PoseLandmarkType.LEFT_SHOULDER];
    const rightShoulder = landmarks[PoseLandmarkType.RIGHT_SHOULDER];
    const leftElbow = landmarks[PoseLandmarkType.LEFT_ELBOW];
    const rightElbow = landmarks[PoseLandmarkType.RIGHT_ELBOW];
    const leftWrist = landmarks[PoseLandmarkType.LEFT_WRIST];
    const rightWrist = landmarks[PoseLandmarkType.RIGHT_WRIST];
    const leftHip = landmarks[PoseLandmarkType.LEFT_HIP];
    const rightHip = landmarks[PoseLandmarkType.RIGHT_HIP];
    const leftAnkle = landmarks[PoseLandmarkType.LEFT_ANKLE];
    const rightAnkle = landmarks[PoseLandmarkType.RIGHT_ANKLE];

    // Calculate angles
    const leftShoulderElbowAngle = calculateAngle(leftShoulder, leftElbow, leftWrist);
    const rightShoulderElbowAngle = calculateAngle(rightShoulder, rightElbow, rightWrist);
    const avgShoulderElbowAngle = (leftShoulderElbowAngle + rightShoulderElbowAngle) / 2;

    // Calculate body alignment (shoulders, hips, ankles should form a straight line)
    const shoulderMidpoint = {
      x: (leftShoulder.x + rightShoulder.x) / 2,
      y: (leftShoulder.y + rightShoulder.y) / 2,
    };
    const hipMidpoint = {
      x: (leftHip.x + rightHip.x) / 2,
      y: (leftHip.y + rightHip.y) / 2,
    };
    const ankleMidpoint = {
      x: (leftAnkle.x + rightAnkle.x) / 2,
      y: (leftAnkle.y + rightAnkle.y) / 2,
    };
    
    // Calculate angle between shoulder-hip-ankle line (should be close to 180° for straight body)
    const bodyAlignmentAngle = calculateAngle(
      { x: shoulderMidpoint.x, y: shoulderMidpoint.y },
      { x: hipMidpoint.x, y: hipMidpoint.y },
      { x: ankleMidpoint.x, y: ankleMidpoint.y }
    );

    // Smooth angles
    this.shoulderElbowAngleHistory.push(avgShoulderElbowAngle);
    this.bodyAlignmentHistory.push(bodyAlignmentAngle);
    if (this.shoulderElbowAngleHistory.length > this.historySize) {
      this.shoulderElbowAngleHistory.shift();
    }
    if (this.bodyAlignmentHistory.length > this.historySize) {
      this.bodyAlignmentHistory.shift();
    }

    const smoothedShoulderElbowAngle = this.shoulderElbowAngleHistory.reduce((a, b) => a + b, 0) / this.shoulderElbowAngleHistory.length;
    const smoothedBodyAlignment = this.bodyAlignmentHistory.reduce((a, b) => a + b, 0) / this.bodyAlignmentHistory.length;

    // Check if in starting position (plank position)
    const isInStartingPosition = 
      smoothedShoulderElbowAngle >= PLANK_THRESHOLDS.STARTING_SHOULDER_ELBOW_ANGLE_MIN &&
      smoothedShoulderElbowAngle <= PLANK_THRESHOLDS.STARTING_SHOULDER_ELBOW_ANGLE_MAX &&
      smoothedBodyAlignment >= (180 - PLANK_THRESHOLDS.BODY_ALIGNMENT_ANGLE_MAX) &&
      smoothedBodyAlignment <= (180 + PLANK_THRESHOLDS.BODY_ALIGNMENT_ANGLE_MAX);

    // Process state machine
    let phase: ExercisePhase = 'rest';
    let confidence = 0;

    switch (this.currentState) {
      case PlankState.REST:
        if (isInStartingPosition) {
          this.currentState = PlankState.ESTABLISHING_START;
          this.startPositionStartTime = Date.now();
          phase = 'transition';
          confidence = 0.5;
        } else {
          phase = 'rest';
          confidence = 0;
        }
        break;

      case PlankState.ESTABLISHING_START:
        if (isInStartingPosition) {
          const holdDuration = Date.now() - this.startPositionStartTime;
          if (holdDuration >= PLANK_THRESHOLDS.STARTING_HOLD_TIME_MS) {
            // Held for 5 seconds, start counting
            this.currentState = PlankState.COUNTING;
            this.countingStartTime = Date.now();
            this.totalTimeMs = PLANK_THRESHOLDS.STARTING_HOLD_TIME_MS; // Include the 5 seconds
            this.startPositionEstablished = true;
            phase = 'up';
            confidence = 0.9;
            console.log(`[PlankDetector] ✅ Starting position held for 5s, now counting time`);
          } else {
            // Still holding, waiting for 5 seconds
            phase = 'transition';
            confidence = 0.7;
          }
        } else {
          // Lost position, reset
          this.resetState();
          phase = 'rest';
          confidence = 0;
        }
        break;

      case PlankState.COUNTING:
        if (isInStartingPosition) {
          // Update total time
          const elapsedSinceCountingStart = Date.now() - this.countingStartTime;
          this.totalTimeMs = PLANK_THRESHOLDS.STARTING_HOLD_TIME_MS + elapsedSinceCountingStart;
          phase = 'up';
          confidence = 0.95;
        } else {
          // Lost position, but keep the time
          phase = 'rest';
          confidence = 0.5;
        }
        break;
    }

    return {
      detected: confidence >= PLANK_THRESHOLDS.MIN_CONFIDENCE_FOR_DETECTION,
      confidence: confidence,
      phase: phase,
      metadata: {
        state: this.currentState,
        timeMs: this.totalTimeMs,
        timeSeconds: Math.floor(this.totalTimeMs / 1000),
      },
    };
  }

  /**
   * Get current time held (in seconds)
   */
  getTimeSeconds(): number {
    return Math.floor(this.totalTimeMs / 1000);
  }

  /**
   * Get current time held (in milliseconds)
   */
  getTimeMs(): number {
    return this.totalTimeMs;
  }

  /**
   * Reset detector state
   */
  private resetState(): void {
    this.currentState = PlankState.REST;
    this.startPositionEstablished = false;
    this.startPositionStartTime = 0;
    this.countingStartTime = 0;
    this.totalTimeMs = 0;
    this.shoulderElbowAngleHistory = [];
    this.bodyAlignmentHistory = [];
  }

  /**
   * Reset (public method)
   */
  reset(): void {
    super.reset();
    this.resetState();
  }
}

