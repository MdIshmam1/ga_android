import { Landmark, PoseLandmarkType } from '../../types/pose';
import { BaseExerciseDetector, ExerciseDetectionResult, ExercisePhase } from './BaseExerciseDetector';
import { isLandmarkVisible } from '../../utils/poseUtils';

/**
 * Squat detection using dynamic baseline calibration:
 * 
 * Problem: Different people (and animations) have wildly different body proportions.
 * Fixed thresholds don't work across all users.
 * 
 * Solution: Capture each person's standing ratio during the first few frames,
 * then calculate thresholds relative to THEIR baseline.
 * 
 * Metric: hipToKneeDistance / lowerLegLength
 * - Standing: ratio is HIGH (thigh is long relative to lower leg)
 * - Bottom of squat: ratio is LOW (hips close to knees)
 * 
 * Rep = UP -> DOWN -> UP
 * 
 * STANCE DETECTION (new):
 * - Uses foot orientation to determine if user is at proper angle
 * - Frontal stance = poor tracking, skeleton stays grey
 * - Angled stance (45° or profile) = good tracking, skeleton turns green
 * - Calibration only begins once proper stance is detected
 * 
 * Tuning notes:
 * - DOWN_RATIO: Lower = stricter (requires deeper squat to trigger DOWN)
 * - UP_RATIO: Lower = more lenient (easier to trigger UP, catches quick reps)
 * - STANCE_THRESHOLD: Lower = more lenient (allows more frontal positions)
 */

enum SquatState {
  UP = 'UP',
  DOWN = 'DOWN',
}

enum StanceStatus {
  WAITING_FOR_STANCE = 'WAITING_FOR_STANCE',
  CALIBRATING = 'CALIBRATING',
  READY = 'READY',
}

interface StanceInfo {
  isProperStance: boolean;
  stanceRatio: number;
  dominantFoot: 'left' | 'right';
}

export class SquatDetector extends BaseExerciseDetector {
  private state: SquatState = SquatState.UP;
  private repCount: number = 0;
  
  // Dynamic baseline calibration
  private standingBaseline: number | null = null;
  private calibrationRatios: number[] = [];
  private readonly CALIBRATION_FRAMES_NEEDED = 10; // ~0.3-0.5 seconds
  
  // Relative thresholds (percentage of standing baseline)
  // Tuned to catch quick "bouncy" squats where user doesn't fully stand between reps
  private readonly DOWN_RATIO = 0.52;  // DOWN when ratio < 52% of baseline (requires deep squat)
  private readonly UP_RATIO = 0.68;    // UP when ratio > 68% of baseline (catches partial stand-ups)
  
  // Stance detection thresholds
  // stanceRatio = footSpread / legLength
  // Higher ratio = more angled (better for tracking)
  private readonly STANCE_THRESHOLD = 0.03;  // Minimum ratio to consider "angled enough"
  
  // Minimum lower leg length (guard against invalid poses)
  private readonly MIN_LOWER_LEG_LENGTH = 0.02;
  
  // Simple smoothing (last 3 frames)
  private ratioHistory: number[] = [];
  private readonly SMOOTHING_SIZE = 3;
  
  // Stance status tracking
  private stanceStatus: StanceStatus = StanceStatus.WAITING_FOR_STANCE;

  // Rapid transition detection
  private downStateStartTime: number = 0;
  private lastRepTime: number = 0;
  private readonly MIN_DOWN_DURATION_MS = 100; // Minimum time in DOWN state before allowing UP transition
  private readonly MIN_REP_INTERVAL_MS = 300; // Minimum time between reps

  /**
   * Calculate foot orientation to determine if user is at a trackable angle
   * 
   * Uses the x-spread between heel and foot index (toe) to determine orientation:
   * - Small spread = feet pointing at camera (frontal) = BAD for tracking
   * - Large spread = feet pointing sideways (angled) = GOOD for tracking
   * 
   * We use the MORE angled foot (larger spread) as the signal,
   * since one foot turned out is enough to indicate they're angled.
   */
  private calculateFootOrientation(landmarks: Landmark[]): StanceInfo | null {
    const leftHeel = landmarks[PoseLandmarkType.LEFT_HEEL];
    const rightHeel = landmarks[PoseLandmarkType.RIGHT_HEEL];
    const leftFootIndex = landmarks[PoseLandmarkType.LEFT_FOOT_INDEX];
    const rightFootIndex = landmarks[PoseLandmarkType.RIGHT_FOOT_INDEX];
    const leftHip = landmarks[PoseLandmarkType.LEFT_HIP];
    const rightHip = landmarks[PoseLandmarkType.RIGHT_HIP];
    const leftAnkle = landmarks[PoseLandmarkType.LEFT_ANKLE];
    const rightAnkle = landmarks[PoseLandmarkType.RIGHT_ANKLE];
    
    // Check if foot landmarks are visible
    const leftFootVisible = isLandmarkVisible(leftHeel) && isLandmarkVisible(leftFootIndex);
    const rightFootVisible = isLandmarkVisible(rightHeel) && isLandmarkVisible(rightFootIndex);
    
    if (!leftFootVisible && !rightFootVisible) {
      // Can't determine stance without foot landmarks
      return null;
    }
    
    // Calculate leg length for normalization (use average hip to ankle)
    const hipY = (leftHip.y + rightHip.y) / 2;
    const ankleY = (leftAnkle.y + rightAnkle.y) / 2;
    const legLength = Math.abs(ankleY - hipY);
    
    if (legLength < 0.1) {
      // Guard against invalid leg length
      return null;
    }
    
    // Calculate foot spread for each foot (x-distance between heel and toe)
    let leftFootSpread = 0;
    let rightFootSpread = 0;
    
    if (leftFootVisible) {
      leftFootSpread = Math.abs(leftFootIndex.x - leftHeel.x);
    }
    
    if (rightFootVisible) {
      rightFootSpread = Math.abs(rightFootIndex.x - rightHeel.x);
    }
    
    // Use the MORE angled foot (larger spread = more turned out)
    const dominantSpread = Math.max(leftFootSpread, rightFootSpread);
    const dominantFoot = leftFootSpread >= rightFootSpread ? 'left' : 'right';
    
    // Normalize against leg length for consistency across distances from camera
    const stanceRatio = dominantSpread / legLength;
    
    // Determine if this is a proper stance for tracking
    const isProperStance = stanceRatio >= this.STANCE_THRESHOLD;
    
    return {
      isProperStance,
      stanceRatio,
      dominantFoot,
    };
  }

  detect(landmarks: Landmark[]): ExerciseDetectionResult {
    // Check if required landmarks are visible
    if (!this.areRequiredLandmarksVisible(landmarks)) {
      return {
        detected: false,
        confidence: 0,
        phase: 'rest',
        metadata: {
          stanceStatus: this.stanceStatus,
          isProperStance: false,
        },
      };
    }

    // Get landmarks
    const leftHip = landmarks[PoseLandmarkType.LEFT_HIP];
    const rightHip = landmarks[PoseLandmarkType.RIGHT_HIP];
    const leftKnee = landmarks[PoseLandmarkType.LEFT_KNEE];
    const rightKnee = landmarks[PoseLandmarkType.RIGHT_KNEE];
    const leftAnkle = landmarks[PoseLandmarkType.LEFT_ANKLE];
    const rightAnkle = landmarks[PoseLandmarkType.RIGHT_ANKLE];

    // Validate landmarks exist
    if (!leftHip || !rightHip || !leftKnee || !rightKnee || !leftAnkle || !rightAnkle) {
      return {
        detected: false,
        confidence: 0,
        phase: 'rest',
        metadata: {
          stanceStatus: this.stanceStatus,
          isProperStance: false,
        },
      };
    }

    // ========== STANCE DETECTION ==========
    const stanceInfo = this.calculateFootOrientation(landmarks);
    const isProperStance = stanceInfo?.isProperStance ?? false;
    const stanceRatio = stanceInfo?.stanceRatio ?? 0;
    
    // Log stance info occasionally during waiting phase
    if (this.stanceStatus === StanceStatus.WAITING_FOR_STANCE && Math.random() < 0.1) {
      console.log(`[SquatDetector] 👣 Stance check - ratio: ${stanceRatio.toFixed(3)}, threshold: ${this.STANCE_THRESHOLD}, proper: ${isProperStance}`);
    }
    
    // If not in proper stance and not yet calibrated, wait
    if (!isProperStance && this.standingBaseline === null) {
      this.stanceStatus = StanceStatus.WAITING_FOR_STANCE;
      console.log(`[SquatDetector] ⏳ Waiting for proper stance (ratio: ${stanceRatio.toFixed(3)} < ${this.STANCE_THRESHOLD})`);
      return {
        detected: true,
        confidence: 0.5,
        phase: 'rest',
        metadata: {
          stanceStatus: StanceStatus.WAITING_FOR_STANCE,
          isProperStance: false,
          stanceRatio,
          repCount: this.repCount,
          message: 'Turn slightly to your left or right',
        },
      };
    }

    // ========== SQUAT DETECTION (existing logic) ==========
    
    // Calculate average Y positions
    const hipY = (leftHip.y + rightHip.y) / 2;
    const kneeY = (leftKnee.y + rightKnee.y) / 2;
    const ankleY = (leftAnkle.y + rightAnkle.y) / 2;
    
    // Lower leg length (stable reference)
    const lowerLegLength = ankleY - kneeY;
    
    // Hip to knee distance
    const hipToKneeDistance = kneeY - hipY;
    
    // Guard: lower leg must be positive and meaningful
    if (lowerLegLength < this.MIN_LOWER_LEG_LENGTH) {
      return {
        detected: false,
        confidence: 0.3,
        phase: this.state === SquatState.UP ? 'up' : 'down',
        metadata: {
          stanceStatus: this.stanceStatus,
          isProperStance,
          stanceRatio,
        },
      };
    }
    
    // Calculate ratio
    const ratio = hipToKneeDistance / lowerLegLength;
    
    // Guard: reject negative or wildly invalid ratios (pose glitch)
    if (ratio < 0) {
      console.log(`[SquatDetector] ⚠️ Invalid ratio ${ratio.toFixed(3)} - skipping frame`);
      return {
        detected: true,
        confidence: 0.3,
        phase: this.state === SquatState.UP ? 'up' : 'down',
        metadata: {
          state: this.state,
          ratio,
          repCount: this.repCount,
          skipped: true,
          stanceStatus: this.stanceStatus,
          isProperStance,
          stanceRatio,
        },
      };
    }

    // Smooth the ratio
    this.ratioHistory.push(ratio);
    if (this.ratioHistory.length > this.SMOOTHING_SIZE) {
      this.ratioHistory.shift();
    }
    const smoothedRatio = this.ratioHistory.reduce((a, b) => a + b, 0) / this.ratioHistory.length;

    // Dynamic baseline calibration
    if (this.standingBaseline === null) {
      this.stanceStatus = StanceStatus.CALIBRATING;
      
      // Still calibrating - collect samples
      this.calibrationRatios.push(smoothedRatio);
      
      if (this.calibrationRatios.length >= this.CALIBRATION_FRAMES_NEEDED) {
        // Use the maximum ratio as standing baseline (highest = most upright)
        this.standingBaseline = Math.max(...this.calibrationRatios);
        this.stanceStatus = StanceStatus.READY;
        console.log(`[SquatDetector] ✅ Calibration complete! Standing baseline: ${this.standingBaseline.toFixed(3)}`);
        console.log(`[SquatDetector] Dynamic thresholds - DOWN: <${(this.standingBaseline * this.DOWN_RATIO).toFixed(3)}, UP: >${(this.standingBaseline * this.UP_RATIO).toFixed(3)}`);
      } else {
        // Still calibrating
        console.log(`[SquatDetector] Calibrating... (${this.calibrationRatios.length}/${this.CALIBRATION_FRAMES_NEEDED}) ratio: ${smoothedRatio.toFixed(3)}`);
        return {
          detected: true,
          confidence: 0.5,
          phase: 'rest',
          metadata: {
            stanceStatus: StanceStatus.CALIBRATING,
            isProperStance,
            stanceRatio,
            state: 'CALIBRATING',
            ratio: smoothedRatio,
            repCount: this.repCount,
            calibrationProgress: this.calibrationRatios.length / this.CALIBRATION_FRAMES_NEEDED,
          },
        };
      }
    }

    // Calculate dynamic thresholds based on this person's baseline
    const downThreshold = this.standingBaseline * this.DOWN_RATIO;
    const upThreshold = this.standingBaseline * this.UP_RATIO;

    // Debug logging
    console.log(`[SquatDetector] ratio: ${smoothedRatio.toFixed(3)}, baseline: ${this.standingBaseline.toFixed(3)}, DOWN: <${downThreshold.toFixed(3)}, UP: >${upThreshold.toFixed(3)}, state: ${this.state}`);

    // State machine
    if (this.state === SquatState.UP && smoothedRatio < downThreshold) {
      this.state = SquatState.DOWN;
      this.downStateStartTime = Date.now(); // Track when entering DOWN state
      console.log(`[SquatDetector] ⬇️ DOWN (ratio: ${smoothedRatio.toFixed(3)} < ${downThreshold.toFixed(3)})`);
    }
    
    if (this.state === SquatState.DOWN && smoothedRatio > upThreshold) {
      const now = Date.now();
      const timeSinceLastRep = now - this.lastRepTime;
      const timeInDownState = now - this.downStateStartTime;
      
      // Rapid transition detection: require minimum durations before counting rep
      const hasMinRepInterval = timeSinceLastRep >= this.MIN_REP_INTERVAL_MS;
      const hasMinDownDuration = timeInDownState >= this.MIN_DOWN_DURATION_MS;
      
      if (hasMinRepInterval && hasMinDownDuration) {
        this.state = SquatState.UP;
        this.repCount++;
        this.lastRepTime = now;
        console.log(`[SquatDetector] ✅ REP ${this.repCount} (ratio: ${smoothedRatio.toFixed(3)} > ${upThreshold.toFixed(3)})`);
      } else {
        // Transition to UP state to prevent getting stuck, but don't count rep
        this.state = SquatState.UP;
        // Log rejection occasionally for debugging
        if (Math.random() < 0.2) {
          const reasons = [];
          if (!hasMinRepInterval) reasons.push(`repInterval:${timeSinceLastRep}ms<${this.MIN_REP_INTERVAL_MS}ms`);
          if (!hasMinDownDuration) reasons.push(`downTime:${timeInDownState}ms<${this.MIN_DOWN_DURATION_MS}ms`);
          console.log(`[SquatDetector] ⚠️ Rep rejected (too rapid): ${reasons.join(', ')}`);
        }
      }
    }

    // Confidence based on landmark visibility
    const confidence = this.calculateConfidence(landmarks);

    return {
      detected: confidence >= 0.6,
      confidence,
      phase: this.state === SquatState.UP ? 'up' : 'down',
      metadata: {
        stanceStatus: StanceStatus.READY,
        isProperStance,
        stanceRatio,
        state: this.state,
        ratio: smoothedRatio,
        standingBaseline: this.standingBaseline,
        downThreshold,
        upThreshold,
        repCount: this.repCount,
      },
    };
  }

  private calculateConfidence(landmarks: Landmark[]): number {
    // Average visibility of key landmarks
    const keyLandmarks = [
      landmarks[PoseLandmarkType.LEFT_HIP],
      landmarks[PoseLandmarkType.RIGHT_HIP],
      landmarks[PoseLandmarkType.LEFT_KNEE],
      landmarks[PoseLandmarkType.RIGHT_KNEE],
      landmarks[PoseLandmarkType.LEFT_ANKLE],
      landmarks[PoseLandmarkType.RIGHT_ANKLE],
    ];
    
    const avgVisibility = keyLandmarks.reduce((sum, lm) => {
      return sum + (lm?.visibility ?? 0);
    }, 0) / keyLandmarks.length;
    
    return Math.min(avgVisibility + 0.3, 1.0);
  }

  getRepCount(): number {
    return this.repCount;
  }

  getStanceStatus(): StanceStatus {
    return this.stanceStatus;
  }

  resetRepCount(): void {
    this.repCount = 0;
    this.state = SquatState.UP;
    this.ratioHistory = [];
    this.lastRepTime = 0;
    this.downStateStartTime = 0;
    // Keep calibration - don't reset baseline unless full reset
  }

  /**
   * Full reset including calibration
   * Call this when switching users or starting fresh
   */
  resetCalibration(): void {
    this.standingBaseline = null;
    this.calibrationRatios = [];
    this.stanceStatus = StanceStatus.WAITING_FOR_STANCE;
    console.log('[SquatDetector] Calibration reset');
  }

  reset(): void {
    super.reset();
    this.repCount = 0;
    this.state = SquatState.UP;
    this.ratioHistory = [];
    this.standingBaseline = null;
    this.calibrationRatios = [];
    this.stanceStatus = StanceStatus.WAITING_FOR_STANCE;
    this.lastRepTime = 0;
    this.downStateStartTime = 0;
  }

  protected areRequiredLandmarksVisible(landmarks: Landmark[]): boolean {
    return (
      isLandmarkVisible(landmarks[PoseLandmarkType.LEFT_HIP]) &&
      isLandmarkVisible(landmarks[PoseLandmarkType.RIGHT_HIP]) &&
      isLandmarkVisible(landmarks[PoseLandmarkType.LEFT_KNEE]) &&
      isLandmarkVisible(landmarks[PoseLandmarkType.RIGHT_KNEE]) &&
      isLandmarkVisible(landmarks[PoseLandmarkType.LEFT_ANKLE]) &&
      isLandmarkVisible(landmarks[PoseLandmarkType.RIGHT_ANKLE])
    );
  }

  getExercise() {
    return {
      id: 'squat',
      name: 'Squat',
      category: 'strength' as const,
      targetMuscles: ['quadriceps', 'glutes', 'hamstrings'],
      keyPoints: [
        PoseLandmarkType.LEFT_HIP,
        PoseLandmarkType.RIGHT_HIP,
        PoseLandmarkType.LEFT_KNEE,
        PoseLandmarkType.RIGHT_KNEE,
        PoseLandmarkType.LEFT_ANKLE,
        PoseLandmarkType.RIGHT_ANKLE,
      ],
    };
  }
}

// Export the enum for use in other files
export { StanceStatus };