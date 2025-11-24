import { Landmark, PoseLandmarkType } from '../../types/pose';
import { BaseExerciseDetector, ExerciseDetectionResult, ExercisePhase } from './BaseExerciseDetector';
import { getJointAngle, calculateDistance, calculateAngle } from '../../utils/poseUtils';

/**
 * Squat-specific thresholds
 */
const SQUAT_THRESHOLDS = {
  // Angle thresholds (degrees) - using relative changes from baseline
  // These are minimums for establishing baseline (more lenient)
  BASELINE_HIP_MIN: 100, // Can establish baseline at 100°+
  BASELINE_KNEE_MIN: 100,
  
  // Relative angle changes from baseline (more reliable than absolute)
  DESCENDING_HIP_DROP: 10, // Hip must drop 10°+ from baseline to start descending
  BOTTOM_HIP_DROP_MIN: 30, // Hip must drop 30°+ from baseline to reach bottom
  BOTTOM_HIP_DROP_MAX: 60, // Maximum drop for bottom (prevents going too low)
  ASCENDING_HIP_INCREASE: 5, // Hip must increase 5°+ from previous to ascend
  REP_COMPLETE_HIP_RETURN: 5, // Hip must return within 5° of baseline to complete
  
  // Absolute angle thresholds (fallback)
  STANDING_HIP_MIN: 100, // Lowered from 170 to match real measurements
  STANDING_KNEE_MIN: 100,
  DESCENDING_HIP_MAX: 150, // More lenient
  BOTTOM_HIP_MIN: 70,
  BOTTOM_HIP_MAX: 110,
  ASCENDING_HIP_MIN: 110,
  REP_COMPLETE_HIP_MIN: 100, // Lowered to match real standing position
  REP_COMPLETE_KNEE_MIN: 100,
  
  // Distance thresholds
  // Note: When squatting, distance INCREASES (knees move down more than hips)
  DESCENDING_DISTANCE_INCREASE: 1.2, // 20% increase from baseline to start descending
  BOTTOM_DISTANCE_RATIO: 1.5, // 1.5x+ baseline when at bottom (knees moved down significantly)
  REP_COMPLETE_DISTANCE_MIN: 0.9, // 90% of baseline (back near standing)
  REP_COMPLETE_DISTANCE_MAX: 1.1, // 110% of baseline (allow small variation)
  
  // Side angle validation (for bottom position)
  SIDE_ANGLE_MIN: 160,
  SIDE_ANGLE_MAX: 180,
  
  // Timing
  BOTTOM_HOLD_TIME_MS: 100, // Must hold bottom for at least 100ms
  
  // Angle change for ascending detection
  ASCENDING_ANGLE_INCREASE: 5, // 5° increase from previous frame
  
  // Confidence thresholds
  MIN_CONFIDENCE_FOR_DETECTION: 0.7,
};

/**
 * Squat state machine states
 */
enum SquatState {
  STANDING = 'STANDING',
  DESCENDING = 'DESCENDING',
  BOTTOM = 'BOTTOM',
  ASCENDING = 'ASCENDING',
  REP_COMPLETE = 'REP_COMPLETE',
}

/**
 * Squat exercise detector with state machine-based rep counting
 */
export class SquatDetector extends BaseExerciseDetector {
  // State machine
  private currentState: SquatState = SquatState.STANDING;
  private previousState: SquatState = SquatState.STANDING;
  
  // Baseline tracking
  private baselineVerticalDistance: number | null = null;
  private baselineHipAngle: number | null = null;
  private baselineKneeAngle: number | null = null;
  private baselineEstablished: boolean = false;
  private baselineCandidateHistory: Array<{hip: number, knee: number, dist: number}> = [];
  private readonly baselineStabilityFrames = 10; // Need 10 stable frames before establishing
  
  // State tracking
  private previousHipAngle: number | null = null;
  private bottomStateStartTime: number = 0;
  private repCount: number = 0;
  
  // History for smoothing
  private hipAngleHistory: number[] = [];
  private distanceHistory: number[] = [];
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

    // Get joint angles
    const leftKneeAngle = getJointAngle(landmarks, 'knee', 'left');
    const rightKneeAngle = getJointAngle(landmarks, 'knee', 'right');
    const leftHipAngle = getJointAngle(landmarks, 'hip', 'left');
    const rightHipAngle = getJointAngle(landmarks, 'hip', 'right');

    // Get landmarks for distance calculation
    const leftHip = landmarks[PoseLandmarkType.LEFT_HIP];
    const rightHip = landmarks[PoseLandmarkType.RIGHT_HIP];
    const leftKnee = landmarks[PoseLandmarkType.LEFT_KNEE];
    const rightKnee = landmarks[PoseLandmarkType.RIGHT_KNEE];

    // If we can't get the angles, return no detection
    if (
      leftKneeAngle === null ||
      rightKneeAngle === null ||
      leftHipAngle === null ||
      rightHipAngle === null ||
      !leftHip ||
      !rightHip ||
      !leftKnee ||
      !rightKnee
    ) {
      this.resetState();
      return {
        detected: false,
        confidence: 0,
        phase: 'rest',
      };
    }

    // Calculate average angles
    const avgKneeAngle = (leftKneeAngle + rightKneeAngle) / 2;
    const avgHipAngle = (leftHipAngle + rightHipAngle) / 2;

    // Calculate vertical distance between hip and knee midpoints
    const hipMidpointY = (leftHip.y + rightHip.y) / 2;
    const kneeMidpointY = (leftKnee.y + rightKnee.y) / 2;
    const verticalDistance = Math.abs(hipMidpointY - kneeMidpointY);

    // Calculate side angle for bottom validation
    const sideAngle = this.calculateSideAngle(landmarks, leftKnee, rightKnee, leftHip, rightHip);

    // Smooth angles and distance
    this.hipAngleHistory.push(avgHipAngle);
    this.distanceHistory.push(verticalDistance);
    if (this.hipAngleHistory.length > this.historySize) {
      this.hipAngleHistory.shift();
    }
    if (this.distanceHistory.length > this.historySize) {
      this.distanceHistory.shift();
    }

    const smoothedHipAngle = this.hipAngleHistory.reduce((a, b) => a + b, 0) / this.hipAngleHistory.length;
    const smoothedDistance = this.distanceHistory.reduce((a, b) => a + b, 0) / this.distanceHistory.length;

    // Calculate confidence
    const confidence = this.calculateConfidence(
      avgKneeAngle,
      avgHipAngle,
      landmarks
    );

    // Establish baseline with stability check (need stable upright position)
    if (!this.baselineEstablished) {
      const isUpright = smoothedHipAngle >= SQUAT_THRESHOLDS.BASELINE_HIP_MIN && avgKneeAngle >= SQUAT_THRESHOLDS.BASELINE_KNEE_MIN;
      const isReasonableDistance = smoothedDistance > 0.05; // Distance should be at least 0.05 when standing
      
      if (isUpright && isReasonableDistance) {
        // Add to candidate history
        this.baselineCandidateHistory.push({
          hip: smoothedHipAngle,
          knee: avgKneeAngle,
          dist: smoothedDistance
        });
        
        // Keep only recent candidates
        if (this.baselineCandidateHistory.length > this.baselineStabilityFrames) {
          this.baselineCandidateHistory.shift();
        }
        
        // If we have enough stable frames, establish baseline
        if (this.baselineCandidateHistory.length >= this.baselineStabilityFrames) {
          // Check if all candidates are similar (stable)
          const hipVariance = this.calculateVariance(this.baselineCandidateHistory.map(c => c.hip));
          const kneeVariance = this.calculateVariance(this.baselineCandidateHistory.map(c => c.knee));
          const distVariance = this.calculateVariance(this.baselineCandidateHistory.map(c => c.dist));
          
          // If variance is low (stable), establish baseline
          if (hipVariance < 5 && kneeVariance < 5 && distVariance < 0.001) {
            // Use average of stable frames
            const avgHip = this.baselineCandidateHistory.reduce((sum, c) => sum + c.hip, 0) / this.baselineCandidateHistory.length;
            const avgKnee = this.baselineCandidateHistory.reduce((sum, c) => sum + c.knee, 0) / this.baselineCandidateHistory.length;
            const avgDist = this.baselineCandidateHistory.reduce((sum, c) => sum + c.dist, 0) / this.baselineCandidateHistory.length;
            
            this.baselineVerticalDistance = avgDist;
            this.baselineHipAngle = avgHip;
            this.baselineKneeAngle = avgKnee;
            this.baselineEstablished = true;
            this.baselineCandidateHistory = [];
            console.log(`[SquatDetector] ✅ Baseline established: Dist=${avgDist.toFixed(3)}, Hip=${avgHip.toFixed(1)}°, Knee=${avgKnee.toFixed(1)}° (stable over ${this.baselineStabilityFrames} frames)`);
          }
        }
      } else {
        // Reset candidate history if conditions not met
        this.baselineCandidateHistory = [];
      }
    }

    // Process state machine
    const phase = this.processStateMachine(
      smoothedHipAngle,
      avgKneeAngle,
      smoothedDistance,
      sideAngle
    );

    // Update previous hip angle
    this.previousHipAngle = smoothedHipAngle;

    // Debug logging (every 10 frames)
    if (this.phaseHistory.length % 10 === 0 && confidence >= SQUAT_THRESHOLDS.MIN_CONFIDENCE_FOR_DETECTION) {
      const distanceRatio = this.baselineVerticalDistance ? (smoothedDistance / this.baselineVerticalDistance).toFixed(2) : 'N/A';
      const baselineStr = this.baselineEstablished ? `(baseline: ${this.baselineVerticalDistance?.toFixed(3)})` : '(no baseline)';
      console.log(`[SquatDetector] State: ${this.currentState} | Hip: ${smoothedHipAngle.toFixed(1)}° | Knee: ${avgKneeAngle.toFixed(1)}° | Dist: ${smoothedDistance.toFixed(3)} | Ratio: ${distanceRatio} ${baselineStr} | Reps: ${this.repCount}`);
    }

    return {
      detected: confidence >= SQUAT_THRESHOLDS.MIN_CONFIDENCE_FOR_DETECTION,
      confidence,
      phase: phase,
      metadata: {
        state: this.currentState,
        kneeAngle: avgKneeAngle,
        hipAngle: smoothedHipAngle,
        verticalDistance: smoothedDistance,
        distanceRatio: this.baselineVerticalDistance ? smoothedDistance / this.baselineVerticalDistance : null,
        repCount: this.repCount,
      },
    };
  }

  /**
   * Process the state machine
   */
  private processStateMachine(
    hipAngle: number,
    kneeAngle: number,
    verticalDistance: number,
    sideAngle: number | null
  ): ExercisePhase {
    this.previousState = this.currentState;

    switch (this.currentState) {
      case SquatState.STANDING:
        return this.handleStandingState(hipAngle, kneeAngle, verticalDistance);
      
      case SquatState.DESCENDING:
        return this.handleDescendingState(hipAngle, verticalDistance);
      
      case SquatState.BOTTOM:
        return this.handleBottomState(hipAngle, verticalDistance, sideAngle);
      
      case SquatState.ASCENDING:
        return this.handleAscendingState(hipAngle, kneeAngle, verticalDistance);
      
      case SquatState.REP_COMPLETE:
        return this.handleRepCompleteState(hipAngle, kneeAngle, verticalDistance);
      
      default:
        this.currentState = SquatState.STANDING;
        return 'rest';
    }
  }

  /**
   * State 1: STANDING - Starting position
   */
  private handleStandingState(
    hipAngle: number,
    kneeAngle: number,
    verticalDistance: number
  ): ExercisePhase {
    if (!this.baselineEstablished) {
      // Can't transition until baseline is established
      return 'up';
    }

    // Calculate relative changes from baseline
    const hipDropFromBaseline = this.baselineHipAngle ? this.baselineHipAngle - hipAngle : 0;
    const distanceRatio = this.baselineVerticalDistance ? verticalDistance / this.baselineVerticalDistance : 1;

    // Check if we're back to standing (within 5° of baseline and distance back to 80-100%)
    const isBackToStanding = 
      this.baselineHipAngle !== null &&
      Math.abs(hipAngle - this.baselineHipAngle) <= SQUAT_THRESHOLDS.REP_COMPLETE_HIP_RETURN &&
      distanceRatio >= SQUAT_THRESHOLDS.REP_COMPLETE_DISTANCE_MIN &&
      distanceRatio <= SQUAT_THRESHOLDS.REP_COMPLETE_DISTANCE_MAX;

    // Transition to descending if hip drops significantly from baseline
    if (hipDropFromBaseline >= SQUAT_THRESHOLDS.DESCENDING_HIP_DROP || hipAngle < SQUAT_THRESHOLDS.DESCENDING_HIP_MAX) {
      this.currentState = SquatState.DESCENDING;
      console.log(`[SquatDetector] 🔽 Transition: STANDING → DESCENDING (Hip drop: ${hipDropFromBaseline.toFixed(1)}°)`);
      return 'transition';
    }

    return 'up';
  }

  /**
   * State 2: DESCENDING - Going down
   */
  private handleDescendingState(
    hipAngle: number,
    verticalDistance: number
  ): ExercisePhase {
    if (!this.baselineEstablished || !this.baselineVerticalDistance || !this.baselineHipAngle) {
      this.currentState = SquatState.STANDING;
      return 'rest';
    }

    const distanceRatio = verticalDistance / this.baselineVerticalDistance;
    const distanceIncrease = distanceRatio - 1; // Positive when distance increases
    const hipDropFromBaseline = this.baselineHipAngle - hipAngle;

    // Check if we've reached bottom position
    // When squatting, distance INCREASES (knees move down more than hips)
    // So we check if distance is significantly larger than baseline
    const isAtBottom = 
      hipDropFromBaseline >= SQUAT_THRESHOLDS.BOTTOM_HIP_DROP_MIN &&
      hipDropFromBaseline <= SQUAT_THRESHOLDS.BOTTOM_HIP_DROP_MAX &&
      distanceRatio > 1.5 && // Distance should be 1.5x+ baseline when at bottom (knees moved down)
      hipAngle >= SQUAT_THRESHOLDS.BOTTOM_HIP_MIN &&
      hipAngle <= SQUAT_THRESHOLDS.BOTTOM_HIP_MAX;

    if (isAtBottom) {
      this.currentState = SquatState.BOTTOM;
      this.bottomStateStartTime = Date.now();
      console.log(`[SquatDetector] ⬇️ Transition: DESCENDING → BOTTOM (Hip drop: ${hipDropFromBaseline.toFixed(1)}°, Dist ratio: ${distanceRatio.toFixed(2)})`);
      return 'down';
    }

    // If we're going back up (hip angle increasing), transition to ascending
    if (this.previousHipAngle !== null && hipAngle > this.previousHipAngle + SQUAT_THRESHOLDS.ASCENDING_ANGLE_INCREASE) {
      this.currentState = SquatState.ASCENDING;
      console.log(`[SquatDetector] 🔼 Transition: DESCENDING → ASCENDING (Hip increasing)`);
      return 'transition';
    }

    // If we're back near baseline (distance decreased back to near baseline), return to standing
    if (hipDropFromBaseline < SQUAT_THRESHOLDS.DESCENDING_HIP_DROP && distanceRatio <= SQUAT_THRESHOLDS.REP_COMPLETE_DISTANCE_MAX) {
      this.currentState = SquatState.STANDING;
      return 'up';
    }

    return 'down';
  }

  /**
   * State 3: BOTTOM - At the bottom of squat
   */
  private handleBottomState(
    hipAngle: number,
    verticalDistance: number,
    sideAngle: number | null
  ): ExercisePhase {
    if (!this.baselineVerticalDistance) {
      this.currentState = SquatState.STANDING;
      return 'rest';
    }

    const distanceRatio = verticalDistance / this.baselineVerticalDistance;
    const holdDuration = Date.now() - this.bottomStateStartTime;

    // Validate bottom position
    // When squatting, distance INCREASES (knees move down more than hips)
    const isInBottomPosition =
      hipAngle >= SQUAT_THRESHOLDS.BOTTOM_HIP_MIN &&
      hipAngle <= SQUAT_THRESHOLDS.BOTTOM_HIP_MAX &&
      distanceRatio >= SQUAT_THRESHOLDS.BOTTOM_DISTANCE_RATIO; // Distance should be 1.5x+ baseline

    // Side angle validation (optional but helps confirm position)
    const sideAngleValid = sideAngle === null || (
      sideAngle >= SQUAT_THRESHOLDS.SIDE_ANGLE_MIN &&
      sideAngle <= SQUAT_THRESHOLDS.SIDE_ANGLE_MAX
    );

    // Must hold for minimum time
    if (isInBottomPosition && sideAngleValid && holdDuration >= SQUAT_THRESHOLDS.BOTTOM_HOLD_TIME_MS) {
      // Check if starting to ascend
      if (this.previousHipAngle !== null) {
        const angleIncrease = hipAngle - this.previousHipAngle;
        if (angleIncrease >= SQUAT_THRESHOLDS.ASCENDING_ANGLE_INCREASE && hipAngle > SQUAT_THRESHOLDS.ASCENDING_HIP_MIN) {
          this.currentState = SquatState.ASCENDING;
          console.log(`[SquatDetector] 🔼 Transition: BOTTOM → ASCENDING`);
          return 'transition';
        }
      }
      return 'down';
    }

    // If we're no longer in bottom position, transition
    if (!isInBottomPosition) {
      if (hipAngle > SQUAT_THRESHOLDS.ASCENDING_HIP_MIN) {
        this.currentState = SquatState.ASCENDING;
        console.log(`[SquatDetector] 🔼 Transition: BOTTOM → ASCENDING`);
        return 'transition';
      } else {
        this.currentState = SquatState.DESCENDING;
        return 'down';
      }
    }

    return 'down';
  }

  /**
   * State 4: ASCENDING - Coming back up
   */
  private handleAscendingState(
    hipAngle: number,
    kneeAngle: number,
    verticalDistance: number
  ): ExercisePhase {
    if (!this.baselineEstablished || !this.baselineVerticalDistance || !this.baselineHipAngle) {
      this.currentState = SquatState.STANDING;
      return 'rest';
    }

    const distanceRatio = verticalDistance / this.baselineVerticalDistance;
    const hipReturnToBaseline = Math.abs(hipAngle - this.baselineHipAngle);

    // Check if we've reached standing position (rep complete)
    // Use relative return to baseline
    const isBackToStanding = 
      hipReturnToBaseline <= SQUAT_THRESHOLDS.REP_COMPLETE_HIP_RETURN &&
      distanceRatio >= SQUAT_THRESHOLDS.REP_COMPLETE_DISTANCE_MIN &&
      distanceRatio <= SQUAT_THRESHOLDS.REP_COMPLETE_DISTANCE_MAX &&
      hipAngle >= SQUAT_THRESHOLDS.REP_COMPLETE_HIP_MIN &&
      kneeAngle >= SQUAT_THRESHOLDS.REP_COMPLETE_KNEE_MIN;

    if (isBackToStanding) {
      this.currentState = SquatState.REP_COMPLETE;
      return 'up';
    }

    // If we're going back down, return to descending
    if (this.previousHipAngle !== null && hipAngle < this.previousHipAngle - 5) {
      this.currentState = SquatState.DESCENDING;
      console.log(`[SquatDetector] 🔽 Transition: ASCENDING → DESCENDING (Hip decreasing)`);
      return 'down';
    }

    return 'transition';
  }

  /**
   * State 5: REP_COMPLETE - Rep finished, reset to standing
   */
  private handleRepCompleteState(
    hipAngle: number,
    kneeAngle: number,
    verticalDistance: number
  ): ExercisePhase {
    // Increment rep count
    this.repCount++;
    console.log(`[SquatDetector] ✅ REP COMPLETE! Total reps: ${this.repCount}`);

    // Reset to standing
    this.currentState = SquatState.STANDING;
    this.bottomStateStartTime = 0;
    
    // Update baseline (in case it shifted slightly)
    this.baselineVerticalDistance = verticalDistance;

    return 'up';
  }

  /**
   * Calculate side angle for bottom position validation
   * angle(leftKnee, leftHip, rightHip) or angle(rightKnee, rightHip, leftHip)
   */
  private calculateSideAngle(
    landmarks: Landmark[],
    leftKnee: Landmark,
    rightKnee: Landmark,
    leftHip: Landmark,
    rightHip: Landmark
  ): number | null {
    // Calculate angle(leftKnee, leftHip, rightHip)
    const leftSideAngle = calculateAngle(leftKnee, leftHip, rightHip);
    if (leftSideAngle >= SQUAT_THRESHOLDS.SIDE_ANGLE_MIN && leftSideAngle <= SQUAT_THRESHOLDS.SIDE_ANGLE_MAX) {
      return leftSideAngle;
    }

    // Calculate angle(rightKnee, rightHip, leftHip)
    const rightSideAngle = calculateAngle(rightKnee, rightHip, leftHip);
    if (rightSideAngle >= SQUAT_THRESHOLDS.SIDE_ANGLE_MIN && rightSideAngle <= SQUAT_THRESHOLDS.SIDE_ANGLE_MAX) {
      return rightSideAngle;
    }

    return null;
  }


  /**
   * Calculate variance of an array of numbers
   */
  private calculateVariance(values: number[]): number {
    if (values.length === 0) return 0;
    const mean = values.reduce((sum, val) => sum + val, 0) / values.length;
    const squaredDiffs = values.map(val => Math.pow(val - mean, 2));
    return squaredDiffs.reduce((sum, val) => sum + val, 0) / values.length;
  }

  /**
   * Calculate confidence that a squat is being performed
   */
  private calculateConfidence(
    kneeAngle: number,
    hipAngle: number,
    landmarks: Landmark[]
  ): number {
    let confidence = 0;

    // Check if body is in squat-like position
    if (kneeAngle < 160) {
      confidence += 0.3;
    }

    if (hipAngle < 160) {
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
      const ratio = ankleDistance / (shoulderDistance || 0.001);

      if (ratio >= 0.8 && ratio <= 1.8) {
        confidence += 0.2;
      }
    }

    // Check if person is standing (ankles below hips)
    const leftHip = landmarks[PoseLandmarkType.LEFT_HIP];
    const rightHip = landmarks[PoseLandmarkType.RIGHT_HIP];
    const avgHipY = leftHip && rightHip ? (leftHip.y + rightHip.y) / 2 : null;
    const avgAnkleY = leftAnkle && rightAnkle ? (leftAnkle.y + rightAnkle.y) / 2 : null;

    if (avgHipY !== null && avgAnkleY !== null && avgAnkleY > avgHipY) {
      confidence += 0.2;
    }

    return Math.min(confidence, 1.0);
  }

  /**
   * Reset state machine
   */
  private resetState(): void {
    if (this.currentState !== SquatState.STANDING) {
      this.currentState = SquatState.STANDING;
      this.baselineEstablished = false;
      this.baselineVerticalDistance = null;
      this.baselineHipAngle = null;
      this.baselineKneeAngle = null;
      this.bottomStateStartTime = 0;
      this.previousHipAngle = null;
    }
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
    this.currentState = SquatState.STANDING;
    this.baselineEstablished = false;
    this.baselineVerticalDistance = null;
    this.baselineHipAngle = null;
    this.baselineKneeAngle = null;
  }

  reset(): void {
    super.reset();
    this.resetState();
    this.repCount = 0;
    this.hipAngleHistory = [];
    this.distanceHistory = [];
  }
}
