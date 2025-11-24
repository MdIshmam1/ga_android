import { Landmark, PoseLandmarkType } from '../../types/pose';
import { BaseExerciseDetector, ExerciseDetectionResult, ExercisePhase } from './BaseExerciseDetector';
import { getJointAngle, calculateDistance, calculateAngle } from '../../utils/poseUtils';

/**
 * Jumping Jack-specific thresholds
 */
const JUMPING_JACK_THRESHOLDS = {
  // Starting position (standing, arms at sides)
  STARTING_SHOULDER_WRIST_DISTANCE_MAX: 0.15, // Arms close to body
  STARTING_ANKLE_DISTANCE_MAX: 0.10, // Feet close together
  
  // Jump position (arms up, legs spread)
  JUMP_SHOULDER_WRIST_DISTANCE_MIN: 0.30, // Arms raised
  JUMP_ANKLE_DISTANCE_MIN: 0.25, // Legs spread
  
  // Return to starting
  RETURN_SHOULDER_WRIST_DISTANCE_MAX: 0.15,
  RETURN_ANKLE_DISTANCE_MAX: 0.10,
  
  // Rep validation
  MIN_REP_DURATION_MS: 500, // Jumping jacks are fast
  MAX_REP_DURATION_MS: 3000,
  
  // Confidence thresholds
  MIN_CONFIDENCE_FOR_DETECTION: 0.7,
};

/**
 * Jumping Jack state machine states
 */
enum JumpingJackState {
  REST = 'REST',
  STANDING = 'STANDING',
  JUMPING = 'JUMPING',
  JUMP_TOP = 'JUMP_TOP',
  RETURNING = 'RETURNING',
  REP_COMPLETE = 'REP_COMPLETE',
}

/**
 * Jumping Jack exercise detector with state machine-based rep counting
 */
export class JumpingJackDetector extends BaseExerciseDetector {
  private currentState: JumpingJackState = JumpingJackState.REST;
  private repCount: number = 0;
  private repStartTime: number = 0;
  
  // History for smoothing
  private shoulderWristDistanceHistory: number[] = [];
  private ankleDistanceHistory: number[] = [];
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
    const leftWrist = landmarks[PoseLandmarkType.LEFT_WRIST];
    const rightWrist = landmarks[PoseLandmarkType.RIGHT_WRIST];
    const leftAnkle = landmarks[PoseLandmarkType.LEFT_ANKLE];
    const rightAnkle = landmarks[PoseLandmarkType.RIGHT_ANKLE];

    // Calculate distances
    // Average shoulder-wrist distance (arms)
    const leftShoulderWristDist = calculateDistance(leftShoulder, leftWrist);
    const rightShoulderWristDist = calculateDistance(rightShoulder, rightWrist);
    const avgShoulderWristDist = (leftShoulderWristDist + rightShoulderWristDist) / 2;

    // Ankle distance (legs)
    const ankleDistance = calculateDistance(leftAnkle, rightAnkle);

    // Smooth distances
    this.shoulderWristDistanceHistory.push(avgShoulderWristDist);
    this.ankleDistanceHistory.push(ankleDistance);
    if (this.shoulderWristDistanceHistory.length > this.historySize) {
      this.shoulderWristDistanceHistory.shift();
    }
    if (this.ankleDistanceHistory.length > this.historySize) {
      this.ankleDistanceHistory.shift();
    }

    const smoothedShoulderWristDist = this.shoulderWristDistanceHistory.reduce((a, b) => a + b, 0) / this.shoulderWristDistanceHistory.length;
    const smoothedAnkleDist = this.ankleDistanceHistory.reduce((a, b) => a + b, 0) / this.ankleDistanceHistory.length;

    // Check if in starting position (arms down, legs together)
    const isInStartingPosition = 
      smoothedShoulderWristDist <= JUMPING_JACK_THRESHOLDS.STARTING_SHOULDER_WRIST_DISTANCE_MAX &&
      smoothedAnkleDist <= JUMPING_JACK_THRESHOLDS.STARTING_ANKLE_DISTANCE_MAX;

    // Check if in jump position (arms up, legs spread)
    const isInJumpPosition = 
      smoothedShoulderWristDist >= JUMPING_JACK_THRESHOLDS.JUMP_SHOULDER_WRIST_DISTANCE_MIN &&
      smoothedAnkleDist >= JUMPING_JACK_THRESHOLDS.JUMP_ANKLE_DISTANCE_MIN;

    // Process state machine
    let phase: ExercisePhase = 'rest';
    let confidence = 0;

    switch (this.currentState) {
      case JumpingJackState.REST:
        if (isInStartingPosition) {
          this.currentState = JumpingJackState.STANDING;
          phase = 'up';
          confidence = 0.7;
        } else {
          phase = 'rest';
          confidence = 0;
        }
        break;

      case JumpingJackState.STANDING:
        if (isInJumpPosition) {
          this.currentState = JumpingJackState.JUMPING;
          this.repStartTime = Date.now();
          phase = 'transition';
          confidence = 0.8;
          console.log(`[JumpingJackDetector] 🔼 Transition: STANDING → JUMPING`);
        } else {
          phase = 'up';
          confidence = 0.7;
        }
        break;

      case JumpingJackState.JUMPING:
        if (isInJumpPosition) {
          this.currentState = JumpingJackState.JUMP_TOP;
          phase = 'up';
          confidence = 0.9;
          console.log(`[JumpingJackDetector] ⬆️ Transition: JUMPING → JUMP_TOP`);
        } else if (smoothedShoulderWristDist < JUMPING_JACK_THRESHOLDS.RETURN_SHOULDER_WRIST_DISTANCE_MAX &&
                   smoothedAnkleDist < JUMPING_JACK_THRESHOLDS.RETURN_ANKLE_DISTANCE_MAX) {
          // Already returning
          this.currentState = JumpingJackState.RETURNING;
          phase = 'transition';
          confidence = 0.8;
        } else {
          phase = 'transition';
          confidence = 0.8;
        }
        break;

      case JumpingJackState.JUMP_TOP:
        if (smoothedShoulderWristDist < JUMPING_JACK_THRESHOLDS.RETURN_SHOULDER_WRIST_DISTANCE_MAX &&
            smoothedAnkleDist < JUMPING_JACK_THRESHOLDS.RETURN_ANKLE_DISTANCE_MAX) {
          // Returning to starting position
          this.currentState = JumpingJackState.RETURNING;
          phase = 'transition';
          confidence = 0.8;
          console.log(`[JumpingJackDetector] 🔽 Transition: JUMP_TOP → RETURNING`);
        } else {
          phase = 'up';
          confidence = 0.9;
        }
        break;

      case JumpingJackState.RETURNING:
        if (isInStartingPosition) {
          // Back to starting - rep complete
          const repDuration = Date.now() - this.repStartTime;
          if (repDuration >= JUMPING_JACK_THRESHOLDS.MIN_REP_DURATION_MS &&
              repDuration <= JUMPING_JACK_THRESHOLDS.MAX_REP_DURATION_MS) {
            this.repCount++;
            this.currentState = JumpingJackState.STANDING;
            phase = 'up';
            confidence = 0.95;
            console.log(`[JumpingJackDetector] ✅ Rep complete! Total: ${this.repCount}`);
          } else {
            // Invalid rep duration, reset to standing
            this.currentState = JumpingJackState.STANDING;
            phase = 'up';
            confidence = 0.8;
          }
        } else {
          phase = 'transition';
          confidence = 0.8;
        }
        break;
    }

    // Calculate confidence based on position quality
    let positionConfidence = 0.5;
    if (isInStartingPosition) {
      positionConfidence = 0.8;
    } else if (isInJumpPosition) {
      positionConfidence = 0.9;
    }

    const finalConfidence = Math.min(confidence, positionConfidence);

    return {
      detected: finalConfidence >= JUMPING_JACK_THRESHOLDS.MIN_CONFIDENCE_FOR_DETECTION,
      confidence: finalConfidence,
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
    this.currentState = JumpingJackState.REST;
    this.repCount = 0;
    this.repStartTime = 0;
    this.shoulderWristDistanceHistory = [];
    this.ankleDistanceHistory = [];
  }

  /**
   * Reset (public method)
   */
  reset(): void {
    super.reset();
    this.resetState();
  }
}

