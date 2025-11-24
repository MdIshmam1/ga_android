import { Landmark, PoseLandmarkType } from '../../types/pose';
import { BaseExerciseDetector, ExerciseDetectionResult, ExercisePhase } from './BaseExerciseDetector';
import { getJointAngle, calculateDistance, calculateAngle } from '../../utils/poseUtils';

/**
 * Push-up specific thresholds
 */
const PUSHUP_THRESHOLDS = {
  // Starting position detection (plank position) - same as plank
  STARTING_SHOULDER_ELBOW_ANGLE_MIN: 160, // Arms should be relatively straight
  STARTING_SHOULDER_ELBOW_ANGLE_MAX: 180,
  STARTING_BODY_ALIGNMENT_TOLERANCE: 15, // Body should be relatively straight
  
  // Down position (elbows bent)
  DOWN_ELBOW_ANGLE_MIN: 70, // Elbows bent significantly
  DOWN_ELBOW_ANGLE_MAX: 100,
  
  // Up position (back to starting)
  UP_ELBOW_ANGLE_MIN: 160, // Arms extended
  UP_ELBOW_ANGLE_MAX: 180,
  
  // Body alignment
  BODY_ALIGNMENT_ANGLE_MAX: 15, // Maximum deviation from straight line
  
  // Rep validation
  MIN_REP_DURATION_MS: 800, // Minimum time for a valid rep
  MAX_REP_DURATION_MS: 10000, // Maximum time for a valid rep
  
  // Confidence thresholds
  MIN_CONFIDENCE_FOR_DETECTION: 0.7,
};

/**
 * Push-up state machine states
 */
enum PushUpState {
  REST = 'REST',
  UP = 'UP',
  DESCENDING = 'DESCENDING',
  DOWN = 'DOWN',
  ASCENDING = 'ASCENDING',
  REP_COMPLETE = 'REP_COMPLETE',
}

/**
 * Push-up exercise detector with state machine-based rep counting
 */
export class PushUpDetector extends BaseExerciseDetector {
  private currentState: PushUpState = PushUpState.REST;
  private repCount: number = 0;
  private repStartTime: number = 0;
  private previousElbowAngle: number | null = null;
  
  // History for smoothing
  private elbowAngleHistory: number[] = [];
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

    // Calculate elbow angles
    const leftElbowAngle = calculateAngle(leftShoulder, leftElbow, leftWrist);
    const rightElbowAngle = calculateAngle(rightShoulder, rightElbow, rightWrist);
    const avgElbowAngle = (leftElbowAngle + rightElbowAngle) / 2;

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
    this.elbowAngleHistory.push(avgElbowAngle);
    this.bodyAlignmentHistory.push(bodyAlignmentAngle);
    if (this.elbowAngleHistory.length > this.historySize) {
      this.elbowAngleHistory.shift();
    }
    if (this.bodyAlignmentHistory.length > this.historySize) {
      this.bodyAlignmentHistory.shift();
    }

    const smoothedElbowAngle = this.elbowAngleHistory.reduce((a, b) => a + b, 0) / this.elbowAngleHistory.length;
    const smoothedBodyAlignment = this.bodyAlignmentHistory.reduce((a, b) => a + b, 0) / this.bodyAlignmentHistory.length;

    // Check if in starting position (plank position with arms extended)
    const isInStartingPosition = 
      smoothedElbowAngle >= PUSHUP_THRESHOLDS.STARTING_SHOULDER_ELBOW_ANGLE_MIN &&
      smoothedElbowAngle <= PUSHUP_THRESHOLDS.STARTING_SHOULDER_ELBOW_ANGLE_MAX &&
      smoothedBodyAlignment >= (180 - PUSHUP_THRESHOLDS.BODY_ALIGNMENT_ANGLE_MAX) &&
      smoothedBodyAlignment <= (180 + PUSHUP_THRESHOLDS.BODY_ALIGNMENT_ANGLE_MAX);

    // Process state machine
    let phase: ExercisePhase = 'rest';
    let confidence = 0;

    switch (this.currentState) {
      case PushUpState.REST:
        if (isInStartingPosition) {
          // Immediately transition to UP state - no hold required
          this.currentState = PushUpState.UP;
          phase = 'up';
          confidence = 0.9;
          console.log(`[PushUpDetector] ✅ Starting position detected (ready for reps)`);
        } else {
          phase = 'rest';
          confidence = 0;
        }
        break;

      case PushUpState.UP:
        if (!isInStartingPosition) {
          // Elbows starting to bend - descending
          if (smoothedElbowAngle < PUSHUP_THRESHOLDS.UP_ELBOW_ANGLE_MIN) {
            this.currentState = PushUpState.DESCENDING;
            this.repStartTime = Date.now();
            phase = 'transition';
            confidence = 0.8;
            console.log(`[PushUpDetector] 🔽 Transition: UP → DESCENDING`);
          }
        } else {
          phase = 'up';
          confidence = 0.9;
        }
        break;

      case PushUpState.DESCENDING:
        if (smoothedElbowAngle >= PUSHUP_THRESHOLDS.DOWN_ELBOW_ANGLE_MIN &&
            smoothedElbowAngle <= PUSHUP_THRESHOLDS.DOWN_ELBOW_ANGLE_MAX) {
          this.currentState = PushUpState.DOWN;
          phase = 'down';
          confidence = 0.9;
          console.log(`[PushUpDetector] ⬇️ Transition: DESCENDING → DOWN`);
        } else if (this.previousElbowAngle !== null && smoothedElbowAngle > this.previousElbowAngle + 5) {
          // Elbow angle increasing - ascending
          this.currentState = PushUpState.ASCENDING;
          phase = 'transition';
          confidence = 0.8;
          console.log(`[PushUpDetector] 🔼 Transition: DESCENDING → ASCENDING`);
        } else {
          phase = 'down';
          confidence = 0.8;
        }
        break;

      case PushUpState.DOWN:
        if (this.previousElbowAngle !== null && smoothedElbowAngle > this.previousElbowAngle + 5) {
          // Elbow angle increasing - ascending
          this.currentState = PushUpState.ASCENDING;
          phase = 'transition';
          confidence = 0.8;
          console.log(`[PushUpDetector] 🔼 Transition: DOWN → ASCENDING`);
        } else {
          phase = 'down';
          confidence = 0.9;
        }
        break;

      case PushUpState.ASCENDING:
        if (isInStartingPosition) {
          // Back to starting position - rep complete
          const repDuration = Date.now() - this.repStartTime;
          if (repDuration >= PUSHUP_THRESHOLDS.MIN_REP_DURATION_MS &&
              repDuration <= PUSHUP_THRESHOLDS.MAX_REP_DURATION_MS) {
            this.repCount++;
            this.currentState = PushUpState.UP;
            phase = 'up';
            confidence = 0.95;
            console.log(`[PushUpDetector] ✅ Rep complete! Total: ${this.repCount}`);
          } else {
            // Invalid rep duration, reset to UP
            this.currentState = PushUpState.UP;
            phase = 'up';
            confidence = 0.8;
          }
        } else {
          phase = 'transition';
          confidence = 0.8;
        }
        break;
    }

    this.previousElbowAngle = smoothedElbowAngle;

    return {
      detected: confidence >= PUSHUP_THRESHOLDS.MIN_CONFIDENCE_FOR_DETECTION,
      confidence: confidence,
      phase: phase,
      metadata: {
        state: this.currentState,
        repCount: this.repCount,
      },
    };
  }

  /**
   * Get current rep count
   */
  getRepCount(): number {
    return this.repCount;
  }

  /**
   * Reset rep count
   */
  resetRepCount(): void {
    this.repCount = 0;
  }

  /**
   * Reset detector state
   */
  private resetState(): void {
    this.currentState = PushUpState.REST;
    this.repStartTime = 0;
    this.repCount = 0; // Reset rep count when state resets
    this.previousElbowAngle = null;
    this.elbowAngleHistory = [];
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

