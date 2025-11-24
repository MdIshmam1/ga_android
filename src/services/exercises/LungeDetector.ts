import { Landmark, PoseLandmarkType } from '../../types/pose';
import { BaseExerciseDetector, ExerciseDetectionResult, ExercisePhase } from './BaseExerciseDetector';
import { getJointAngle, calculateDistance, calculateAngle } from '../../utils/poseUtils';

/**
 * Lunge-specific thresholds
 */
const LUNGE_THRESHOLDS = {
  // Baseline establishment (standing position)
  BASELINE_KNEE_MIN: 160, // Knees should be relatively straight when standing
  BASELINE_HIP_MIN: 160, // Hips should be relatively straight when standing
  
  // Lunge detection
  LUNGE_FRONT_KNEE_ANGLE_MIN: 70, // Front knee bent significantly
  LUNGE_FRONT_KNEE_ANGLE_MAX: 100,
  LUNGE_BACK_KNEE_ANGLE_MIN: 140, // Back knee relatively straight
  LUNGE_BACK_KNEE_ANGLE_MAX: 180,
  
  // Standing position (return)
  STANDING_KNEE_ANGLE_MIN: 160, // Back to standing
  STANDING_HIP_ANGLE_MIN: 160,
  
  // Rep validation
  MIN_REP_DURATION_MS: 800,
  MAX_REP_DURATION_MS: 10000,
  
  // Confidence thresholds
  MIN_CONFIDENCE_FOR_DETECTION: 0.7,
};

/**
 * Lunge state machine states
 */
enum LungeState {
  REST = 'REST',
  STANDING = 'STANDING',
  LUNGE_DOWN = 'LUNGE_DOWN',
  LUNGE_BOTTOM = 'LUNGE_BOTTOM',
  RETURNING = 'RETURNING',
  REP_COMPLETE = 'REP_COMPLETE',
}

/**
 * Lunge exercise detector with state machine-based rep counting
 */
export class LungeDetector extends BaseExerciseDetector {
  private currentState: LungeState = LungeState.REST;
  private repCount: number = 0;
  private repStartTime: number = 0;
  private previousKneeAngle: number | null = null;
  private lungeLeg: 'left' | 'right' | null = null; // Track which leg is forward
  
  // History for smoothing
  private kneeAngleHistory: number[] = [];
  private hipAngleHistory: number[] = [];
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
    const leftHip = landmarks[PoseLandmarkType.LEFT_HIP];
    const rightHip = landmarks[PoseLandmarkType.RIGHT_HIP];
    const leftKnee = landmarks[PoseLandmarkType.LEFT_KNEE];
    const rightKnee = landmarks[PoseLandmarkType.RIGHT_KNEE];
    const leftAnkle = landmarks[PoseLandmarkType.LEFT_ANKLE];
    const rightAnkle = landmarks[PoseLandmarkType.RIGHT_ANKLE];
    const leftShoulder = landmarks[PoseLandmarkType.LEFT_SHOULDER];
    const rightShoulder = landmarks[PoseLandmarkType.RIGHT_SHOULDER];

    // Validate all required landmarks exist
    if (!leftHip || !rightHip || !leftKnee || !rightKnee || !leftAnkle || !rightAnkle || !leftShoulder || !rightShoulder) {
      this.resetState();
      return {
        detected: false,
        confidence: 0,
        phase: 'rest',
      };
    }

    // Calculate knee angles using calculateAngle (hip-knee-ankle)
    const leftKneeAngle = calculateAngle(leftHip, leftKnee, leftAnkle);
    const rightKneeAngle = calculateAngle(rightHip, rightKnee, rightAnkle);

    // Calculate hip angles (shoulder-hip-knee) for standing detection
    const leftHipAngle = calculateAngle(leftShoulder, leftHip, leftKnee);
    const rightHipAngle = calculateAngle(rightShoulder, rightHip, rightKnee);
    const avgHipAngle = (leftHipAngle + rightHipAngle) / 2;
    const avgKneeAngle = (leftKneeAngle + rightKneeAngle) / 2;

    // Smooth angles
    this.kneeAngleHistory.push(avgKneeAngle);
    this.hipAngleHistory.push(avgHipAngle);
    if (this.kneeAngleHistory.length > this.historySize) {
      this.kneeAngleHistory.shift();
    }
    if (this.hipAngleHistory.length > this.historySize) {
      this.hipAngleHistory.shift();
    }

    const smoothedKneeAngle = this.kneeAngleHistory.reduce((a, b) => a + b, 0) / this.kneeAngleHistory.length;
    const smoothedHipAngle = this.hipAngleHistory.reduce((a, b) => a + b, 0) / this.hipAngleHistory.length;

    // Determine which leg is forward (lower knee angle = front leg)
    const isLeftLegForward = leftKneeAngle < rightKneeAngle;
    const frontKneeAngle = isLeftLegForward ? leftKneeAngle : rightKneeAngle;
    const backKneeAngle = isLeftLegForward ? rightKneeAngle : leftKneeAngle;

    // Check if in standing position
    const isStanding = 
      smoothedKneeAngle >= LUNGE_THRESHOLDS.STANDING_KNEE_ANGLE_MIN &&
      smoothedHipAngle >= LUNGE_THRESHOLDS.STANDING_HIP_ANGLE_MIN;

    // Check if in lunge position
    const isInLungePosition = 
      frontKneeAngle >= LUNGE_THRESHOLDS.LUNGE_FRONT_KNEE_ANGLE_MIN &&
      frontKneeAngle <= LUNGE_THRESHOLDS.LUNGE_FRONT_KNEE_ANGLE_MAX &&
      backKneeAngle >= LUNGE_THRESHOLDS.LUNGE_BACK_KNEE_ANGLE_MIN &&
      backKneeAngle <= LUNGE_THRESHOLDS.LUNGE_BACK_KNEE_ANGLE_MAX;

    // Process state machine
    let phase: ExercisePhase = 'rest';
    let confidence = 0;

    switch (this.currentState) {
      case LungeState.REST:
        if (isStanding) {
          this.currentState = LungeState.STANDING;
          phase = 'up';
          confidence = 0.7;
        } else {
          phase = 'rest';
          confidence = 0;
        }
        break;

      case LungeState.STANDING:
        if (isInLungePosition) {
          this.currentState = LungeState.LUNGE_DOWN;
          this.lungeLeg = isLeftLegForward ? 'left' : 'right';
          this.repStartTime = Date.now();
          phase = 'transition';
          confidence = 0.8;
          console.log(`[LungeDetector] 🔽 Transition: STANDING → LUNGE_DOWN (${this.lungeLeg} leg forward)`);
        } else {
          phase = 'up';
          confidence = 0.7;
        }
        break;

      case LungeState.LUNGE_DOWN:
        if (isInLungePosition) {
          this.currentState = LungeState.LUNGE_BOTTOM;
          phase = 'down';
          confidence = 0.9;
          console.log(`[LungeDetector] ⬇️ Transition: LUNGE_DOWN → LUNGE_BOTTOM`);
        } else if (this.previousKneeAngle !== null && frontKneeAngle > this.previousKneeAngle + 5) {
          // Front knee straightening - returning
          this.currentState = LungeState.RETURNING;
          phase = 'transition';
          confidence = 0.8;
          console.log(`[LungeDetector] 🔼 Transition: LUNGE_DOWN → RETURNING`);
        } else {
          phase = 'down';
          confidence = 0.8;
        }
        break;

      case LungeState.LUNGE_BOTTOM:
        if (this.previousKneeAngle !== null && frontKneeAngle > this.previousKneeAngle + 5) {
          // Front knee straightening - returning
          this.currentState = LungeState.RETURNING;
          phase = 'transition';
          confidence = 0.8;
          console.log(`[LungeDetector] 🔼 Transition: LUNGE_BOTTOM → RETURNING`);
        } else {
          phase = 'down';
          confidence = 0.9;
        }
        break;

      case LungeState.RETURNING:
        if (isStanding) {
          // Back to standing - rep complete
          const repDuration = Date.now() - this.repStartTime;
          if (repDuration >= LUNGE_THRESHOLDS.MIN_REP_DURATION_MS &&
              repDuration <= LUNGE_THRESHOLDS.MAX_REP_DURATION_MS) {
            this.repCount++;
            this.currentState = LungeState.STANDING;
            this.lungeLeg = null;
            phase = 'up';
            confidence = 0.95;
            console.log(`[LungeDetector] ✅ Rep complete! Total: ${this.repCount}`);
          } else {
            // Invalid rep duration, reset to standing
            this.currentState = LungeState.STANDING;
            phase = 'up';
            confidence = 0.8;
          }
        } else {
          phase = 'transition';
          confidence = 0.8;
        }
        break;
    }

    this.previousKneeAngle = frontKneeAngle;

    // Calculate confidence based on position quality
    let positionConfidence = 0.5;
    if (isStanding) {
      positionConfidence = 0.8;
    } else if (isInLungePosition) {
      positionConfidence = 0.9;
    }

    const finalConfidence = Math.min(confidence, positionConfidence);

    return {
      detected: finalConfidence >= LUNGE_THRESHOLDS.MIN_CONFIDENCE_FOR_DETECTION,
      confidence: finalConfidence,
      phase: phase,
      metadata: {
        state: this.currentState,
        repCount: this.repCount,
        lungeLeg: this.lungeLeg,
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
    this.currentState = LungeState.REST;
    this.repCount = 0;
    this.repStartTime = 0;
    this.previousKneeAngle = null;
    this.lungeLeg = null;
    this.kneeAngleHistory = [];
    this.hipAngleHistory = [];
  }

  /**
   * Reset (public method)
   */
  reset(): void {
    super.reset();
    this.resetState();
  }
}

