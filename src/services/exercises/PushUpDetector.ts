import { Landmark, PoseLandmarkType } from '../../types/pose';
import { BaseExerciseDetector, ExerciseDetectionResult, ExercisePhase } from './BaseExerciseDetector';
import { isLandmarkVisible } from '../../utils/poseUtils';

/**
 * Push-Up detection using Y-coordinate tracking:
 * 
 * Setup: Side view camera (phone on ground against wall)
 * 
 * Primary Signal:
 * - Track dominant SHOULDER Y position (whichever has higher visibility)
 * - DOWN: Shoulder Y drops BELOW elbow Y (± tolerance)
 * - UP: Shoulder Y rises back toward baseline
 * 
 * Calibration:
 * - Silently capture "up" position when landmarks are stable
 * - Uses first N frames to establish baseline shoulder Y
 * 
 * Soft Validation:
 * - Wrists and ankles should be roughly aligned on X-axis (20% tolerance)
 * - This confirms user is in push-up position (plank)
 * - Does NOT block reps - just helps confirm push-up posture
 * 
 * Rep = UP -> DOWN -> UP
 * 
 * No stance detection, no skeleton color changes, no angle calculations.
 */

enum PushUpState {
  UP = 'UP',
  DOWN = 'DOWN',
}

enum CalibrationStatus {
  CALIBRATING = 'CALIBRATING',
  READY = 'READY',
}

export class PushUpDetector extends BaseExerciseDetector {
  private state: PushUpState = PushUpState.UP;
  private repCount: number = 0;
  
  // Dynamic baseline calibration
  private upPositionBaseline: number | null = null; // Shoulder Y in "up" position
  private calibrationYValues: number[] = [];
  private readonly CALIBRATION_FRAMES_NEEDED = 8; // Fast capture (~0.25 seconds)
  
  // Threshold tolerance for DOWN detection
  // Shoulder must drop BELOW elbow Y by this margin (normalized)
  private readonly DOWN_TOLERANCE = 0.02; // Small buffer below elbow
  
  // UP threshold - percentage of baseline to return to
  // Higher = stricter (must return closer to starting position)
  private readonly UP_RATIO = 0.85; // Must return to 85% of baseline distance from elbow
  
  // X-axis alignment tolerance for soft validation (20%)
  private readonly X_ALIGNMENT_TOLERANCE = 0.20;
  
  // Simple smoothing (last 3 frames)
  private yHistory: number[] = [];
  private readonly SMOOTHING_SIZE = 3;
  
  // Calibration status tracking
  private calibrationStatus: CalibrationStatus = CalibrationStatus.CALIBRATING;
  
  // Range of motion tracking (for validating real push-up movement)
  private minShoulderY: number | null = null;
  private maxShoulderY: number | null = null;
  
  // Anti-spam safeguards
  private lastRepTime: number = 0;
  private downStateStartTime: number = 0;
  private readonly MIN_REP_INTERVAL_MS = 400; // Max ~2.5 reps/second (allows fast push-ups)
  private readonly MIN_DOWN_DURATION_MS = 150; // Must stay down for at least 150ms
  private readonly MIN_CONFIDENCE_FOR_REP = 0.6; // Minimum landmark confidence to count rep
  private readonly MIN_RANGE_OF_MOTION = 0.02; // Minimum 2% screen height movement

  /**
   * Get the dominant shoulder (higher visibility/confidence)
   * Returns the shoulder landmark and which side it is
   */
  private getDominantShoulder(landmarks: Landmark[]): { shoulder: Landmark; elbow: Landmark; side: 'left' | 'right' } | null {
    const leftShoulder = landmarks[PoseLandmarkType.LEFT_SHOULDER];
    const rightShoulder = landmarks[PoseLandmarkType.RIGHT_SHOULDER];
    const leftElbow = landmarks[PoseLandmarkType.LEFT_ELBOW];
    const rightElbow = landmarks[PoseLandmarkType.RIGHT_ELBOW];
    
    const leftVisible = isLandmarkVisible(leftShoulder) && isLandmarkVisible(leftElbow);
    const rightVisible = isLandmarkVisible(rightShoulder) && isLandmarkVisible(rightElbow);
    
    if (!leftVisible && !rightVisible) {
      return null;
    }
    
    // Use the shoulder with higher visibility
    const leftConfidence = (leftShoulder?.visibility ?? 0) + (leftElbow?.visibility ?? 0);
    const rightConfidence = (rightShoulder?.visibility ?? 0) + (rightElbow?.visibility ?? 0);
    
    if (leftConfidence >= rightConfidence && leftVisible) {
      return { shoulder: leftShoulder, elbow: leftElbow, side: 'left' };
    } else if (rightVisible) {
      return { shoulder: rightShoulder, elbow: rightElbow, side: 'right' };
    }
    
    return null;
  }

  /**
   * Soft validation: Check if wrists and ankles are roughly aligned on X-axis
   * This indicates user is in a plank/push-up position
   * 
   * Returns true if aligned within tolerance, but does NOT block rep counting
   */
  private checkPushUpPosition(landmarks: Landmark[]): { isAligned: boolean; alignmentRatio: number } {
    const leftWrist = landmarks[PoseLandmarkType.LEFT_WRIST];
    const rightWrist = landmarks[PoseLandmarkType.RIGHT_WRIST];
    const leftAnkle = landmarks[PoseLandmarkType.LEFT_ANKLE];
    const rightAnkle = landmarks[PoseLandmarkType.RIGHT_ANKLE];
    
    // Check visibility
    const wristVisible = isLandmarkVisible(leftWrist) || isLandmarkVisible(rightWrist);
    const ankleVisible = isLandmarkVisible(leftAnkle) || isLandmarkVisible(rightAnkle);
    
    if (!wristVisible || !ankleVisible) {
      return { isAligned: false, alignmentRatio: 0 };
    }
    
    // Get average X positions
    let wristX = 0;
    let wristCount = 0;
    if (isLandmarkVisible(leftWrist)) {
      wristX += leftWrist.x;
      wristCount++;
    }
    if (isLandmarkVisible(rightWrist)) {
      wristX += rightWrist.x;
      wristCount++;
    }
    wristX = wristX / wristCount;
    
    let ankleX = 0;
    let ankleCount = 0;
    if (isLandmarkVisible(leftAnkle)) {
      ankleX += leftAnkle.x;
      ankleCount++;
    }
    if (isLandmarkVisible(rightAnkle)) {
      ankleX += rightAnkle.x;
      ankleCount++;
    }
    ankleX = ankleX / ankleCount;
    
    // Calculate the X difference
    const xDifference = Math.abs(wristX - ankleX);
    
    // Body length approximation (for normalization)
    // Use wrist to ankle distance as reference
    const bodyLength = Math.abs(wristX - ankleX) + 0.3; // Add buffer to avoid division issues
    
    // Alignment ratio: 0 = perfectly aligned, higher = more misaligned
    const alignmentRatio = xDifference / bodyLength;
    
    // Check if within tolerance
    const isAligned = alignmentRatio <= this.X_ALIGNMENT_TOLERANCE;
    
    return { isAligned, alignmentRatio };
  }

  detect(landmarks: Landmark[]): ExerciseDetectionResult {
    // Check if required landmarks are visible
    if (!this.areRequiredLandmarksVisible(landmarks)) {
      return {
        detected: false,
        confidence: 0,
        phase: 'rest',
        metadata: {
          calibrationStatus: this.calibrationStatus,
        },
      };
    }

    // Get dominant shoulder and corresponding elbow
    const dominantArm = this.getDominantShoulder(landmarks);
    
    if (!dominantArm) {
      return {
        detected: false,
        confidence: 0,
        phase: 'rest',
        metadata: {
          calibrationStatus: this.calibrationStatus,
          error: 'Cannot detect shoulder/elbow',
        },
      };
    }

    const { shoulder, elbow, side } = dominantArm;
    
    // Get Y positions (remember: Y increases downward in most coordinate systems)
    const shoulderY = shoulder.y;
    const elbowY = elbow.y;
    
    // Soft validation - check push-up position (doesn't block reps)
    const positionCheck = this.checkPushUpPosition(landmarks);
    
    // Smooth the shoulder Y
    this.yHistory.push(shoulderY);
    if (this.yHistory.length > this.SMOOTHING_SIZE) {
      this.yHistory.shift();
    }
    const smoothedShoulderY = this.yHistory.reduce((a, b) => a + b, 0) / this.yHistory.length;

    // ========== CALIBRATION ==========
    if (this.upPositionBaseline === null) {
      this.calibrationStatus = CalibrationStatus.CALIBRATING;
      
      // Collect calibration samples
      this.calibrationYValues.push(smoothedShoulderY);
      
      if (this.calibrationYValues.length >= this.CALIBRATION_FRAMES_NEEDED) {
        // Use the MINIMUM Y value as baseline (highest position = smallest Y in screen coords)
        this.upPositionBaseline = Math.min(...this.calibrationYValues);
        this.calibrationStatus = CalibrationStatus.READY;
        console.log(`[PushUpDetector] ✅ Calibration complete! Up position baseline: ${this.upPositionBaseline.toFixed(3)}`);
        console.log(`[PushUpDetector] Dominant side: ${side}, Elbow Y: ${elbowY.toFixed(3)}`);
      } else {
        // Still calibrating
        console.log(`[PushUpDetector] Calibrating... (${this.calibrationYValues.length}/${this.CALIBRATION_FRAMES_NEEDED}) shoulderY: ${smoothedShoulderY.toFixed(3)}`);
        return {
          detected: true,
          confidence: 0.5,
          phase: 'rest',
          metadata: {
            calibrationStatus: CalibrationStatus.CALIBRATING,
            calibrationProgress: this.calibrationYValues.length / this.CALIBRATION_FRAMES_NEEDED,
            isAligned: positionCheck.isAligned,
            alignmentRatio: positionCheck.alignmentRatio,
          },
        };
      }
    }

    // ========== PUSH-UP DETECTION ==========
    // 
    // NEW APPROACH: Use real-time shoulder-to-elbow comparison
    // This is more robust than baseline-dependent thresholds which can get corrupted
    //
    // In screen coordinates (Y increases downward):
    // - Shoulder ABOVE elbow = shoulderY < elbowY (arms extended, UP position)
    // - Shoulder BELOW elbow = shoulderY > elbowY (chest near ground, DOWN position)
    //
    // We also track the vertical range of motion to ensure real push-up movement
    
    // Track min/max shoulder Y to detect sufficient range of motion
    if (this.minShoulderY === null || smoothedShoulderY < this.minShoulderY) {
      this.minShoulderY = smoothedShoulderY;
    }
    if (this.maxShoulderY === null || smoothedShoulderY > this.maxShoulderY) {
      this.maxShoulderY = smoothedShoulderY;
    }
    
    // Calculate range of motion (for debugging)
    const rangeOfMotion = (this.maxShoulderY ?? 0) - (this.minShoulderY ?? 0);
    
    // Thresholds based on shoulder-elbow relationship
    // DOWN: Shoulder drops to elbow level or below
    const downThreshold = elbowY - 0.01; // Shoulder at or just above elbow level counts as down
    // UP: Shoulder rises well above elbow
    const upThreshold = elbowY - 0.04; // Shoulder must be at least 4% above elbow
    
    // Get current time for timing checks
    const now = Date.now();
    
    // Calculate confidence for this frame
    const confidence = this.calculateConfidence(landmarks);

    // Debug logging (less frequent to reduce spam)
    if (Math.random() < 0.1) { // Log 10% of frames
      console.log(`[PushUpDetector] shoulderY: ${smoothedShoulderY.toFixed(3)}, elbowY: ${elbowY.toFixed(3)}, DOWN: >${downThreshold.toFixed(3)}, UP: <${upThreshold.toFixed(3)}, range: ${rangeOfMotion.toFixed(3)}, state: ${this.state}, conf: ${confidence.toFixed(2)}, side: ${side}`);
    }

    // State machine with anti-spam safeguards
    // DOWN: Shoulder drops close to or below elbow level
    if (this.state === PushUpState.UP && smoothedShoulderY > downThreshold) {
      this.state = PushUpState.DOWN;
      this.downStateStartTime = now; // Track when we entered DOWN state
      console.log(`[PushUpDetector] ⬇️ DOWN (shoulderY: ${smoothedShoulderY.toFixed(3)} > threshold: ${downThreshold.toFixed(3)})`);
    }
    
    // UP: Shoulder rises above elbow with good clearance
    // Apply multiple safeguards before counting a rep
    if (this.state === PushUpState.DOWN && smoothedShoulderY < upThreshold) {
      const timeSinceLastRep = now - this.lastRepTime;
      const timeInDownState = now - this.downStateStartTime;
      
      // Check all safeguards
      const hasMinRepInterval = timeSinceLastRep >= this.MIN_REP_INTERVAL_MS;
      const hasMinDownDuration = timeInDownState >= this.MIN_DOWN_DURATION_MS;
      const hasMinConfidence = confidence >= this.MIN_CONFIDENCE_FOR_REP;
      const hasMinRange = rangeOfMotion >= this.MIN_RANGE_OF_MOTION;
      
      if (hasMinRepInterval && hasMinDownDuration && hasMinConfidence && hasMinRange) {
        this.state = PushUpState.UP;
        this.repCount++;
        this.lastRepTime = now;
        // Reset range tracking for next rep
        this.minShoulderY = smoothedShoulderY;
        this.maxShoulderY = smoothedShoulderY;
        console.log(`[PushUpDetector] ✅ REP ${this.repCount} (shoulderY: ${smoothedShoulderY.toFixed(3)} < threshold: ${upThreshold.toFixed(3)}, downTime: ${timeInDownState}ms)`);
      } else {
        // Log why rep was rejected (occasionally)
        if (Math.random() < 0.2) {
          const reasons = [];
          if (!hasMinRepInterval) reasons.push(`repInterval:${timeSinceLastRep}ms<${this.MIN_REP_INTERVAL_MS}ms`);
          if (!hasMinDownDuration) reasons.push(`downTime:${timeInDownState}ms<${this.MIN_DOWN_DURATION_MS}ms`);
          if (!hasMinConfidence) reasons.push(`conf:${confidence.toFixed(2)}<${this.MIN_CONFIDENCE_FOR_REP}`);
          if (!hasMinRange) reasons.push(`range:${rangeOfMotion.toFixed(3)}<${this.MIN_RANGE_OF_MOTION}`);
          console.log(`[PushUpDetector] ⚠️ Rep rejected: ${reasons.join(', ')}`);
        }
        // Still transition to UP state to prevent getting stuck
        this.state = PushUpState.UP;
      }
    }

    // Use already-calculated confidence for return value
    return {
      detected: confidence >= 0.6,
      confidence,
      phase: this.state === PushUpState.UP ? 'up' : 'down',
      metadata: {
        calibrationStatus: CalibrationStatus.READY,
        state: this.state,
        shoulderY: smoothedShoulderY,
        elbowY,
        upPositionBaseline: this.upPositionBaseline,
        downThreshold,
        upThreshold,
        dominantSide: side,
        repCount: this.repCount,
        isAligned: positionCheck.isAligned,
        alignmentRatio: positionCheck.alignmentRatio,
      },
    };
  }

  private calculateConfidence(landmarks: Landmark[]): number {
    // Average visibility of key landmarks for push-ups
    const keyLandmarks = [
      landmarks[PoseLandmarkType.LEFT_SHOULDER],
      landmarks[PoseLandmarkType.RIGHT_SHOULDER],
      landmarks[PoseLandmarkType.LEFT_ELBOW],
      landmarks[PoseLandmarkType.RIGHT_ELBOW],
      landmarks[PoseLandmarkType.LEFT_WRIST],
      landmarks[PoseLandmarkType.RIGHT_WRIST],
    ];
    
    const avgVisibility = keyLandmarks.reduce((sum, lm) => {
      return sum + (lm?.visibility ?? 0);
    }, 0) / keyLandmarks.length;
    
    return Math.min(avgVisibility + 0.3, 1.0);
  }

  getRepCount(): number {
    return this.repCount;
  }

  getCalibrationStatus(): CalibrationStatus {
    return this.calibrationStatus;
  }

  resetRepCount(): void {
    this.repCount = 0;
    this.state = PushUpState.UP;
    this.yHistory = [];
    this.minShoulderY = null;
    this.maxShoulderY = null;
    this.lastRepTime = 0;
    this.downStateStartTime = 0;
    // Keep calibration - don't reset baseline unless full reset
  }

  /**
   * Full reset including calibration
   * Call this when switching exercises or starting fresh
   */
  resetCalibration(): void {
    this.upPositionBaseline = null;
    this.calibrationYValues = [];
    this.calibrationStatus = CalibrationStatus.CALIBRATING;
    this.minShoulderY = null;
    this.maxShoulderY = null;
    this.lastRepTime = 0;
    this.downStateStartTime = 0;
    console.log('[PushUpDetector] Calibration reset');
  }

  reset(): void {
    super.reset();
    this.repCount = 0;
    this.state = PushUpState.UP;
    this.yHistory = [];
    this.upPositionBaseline = null;
    this.calibrationYValues = [];
    this.calibrationStatus = CalibrationStatus.CALIBRATING;
    this.minShoulderY = null;
    this.maxShoulderY = null;
    this.lastRepTime = 0;
    this.downStateStartTime = 0;
  }

  protected areRequiredLandmarksVisible(landmarks: Landmark[]): boolean {
    // Need at least one shoulder and one elbow visible
    const leftShoulderVisible = isLandmarkVisible(landmarks[PoseLandmarkType.LEFT_SHOULDER]);
    const rightShoulderVisible = isLandmarkVisible(landmarks[PoseLandmarkType.RIGHT_SHOULDER]);
    const leftElbowVisible = isLandmarkVisible(landmarks[PoseLandmarkType.LEFT_ELBOW]);
    const rightElbowVisible = isLandmarkVisible(landmarks[PoseLandmarkType.RIGHT_ELBOW]);
    
    // At least one complete arm (shoulder + elbow) must be visible
    const leftArmVisible = leftShoulderVisible && leftElbowVisible;
    const rightArmVisible = rightShoulderVisible && rightElbowVisible;
    
    return leftArmVisible || rightArmVisible;
  }

  getExercise() {
    return {
      id: 'pushup',
      name: 'Push-Up',
      category: 'strength' as const,
      targetMuscles: ['chest', 'triceps', 'shoulders', 'core'],
      keyPoints: [
        PoseLandmarkType.LEFT_SHOULDER,
        PoseLandmarkType.RIGHT_SHOULDER,
        PoseLandmarkType.LEFT_ELBOW,
        PoseLandmarkType.RIGHT_ELBOW,
        PoseLandmarkType.LEFT_WRIST,
        PoseLandmarkType.RIGHT_WRIST,
        PoseLandmarkType.LEFT_ANKLE,
        PoseLandmarkType.RIGHT_ANKLE,
      ],
    };
  }
}

// Export the enum for use in other files
export { CalibrationStatus };
