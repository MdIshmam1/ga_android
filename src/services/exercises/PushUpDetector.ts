import { Landmark, PoseLandmarkType } from '../../types/pose';
import { BaseExerciseDetector, ExerciseDetectionResult, ExercisePhase } from './BaseExerciseDetector';
import { isLandmarkVisible } from '../../utils/poseUtils';

/**
 * Push-up specific thresholds based on vertical position tracking
 */
const PUSHUP_THRESHOLDS = {
  // Vertical position thresholds (Y coordinates - higher Y = lower on screen)
  // Baseline establishment
  BASELINE_STABILITY_FRAMES: 10, // Need 10 stable frames before establishing baseline
  
  // Anchor stability (hands and feet should stay still)
  ANCHOR_MOVEMENT_MAX: 0.003, // Hands/feet can move max 0.3% of screen during movement
  
  // UP position (arms extended, body high)
  UP_SHOULDER_WRIST_DISTANCE_MIN: 0.12, // Shoulders must be at least 12% of screen height above wrists when up
  
  // Descending detection
  DESCENDING_BODY_DROP: 0.01, // Body points must drop at least 1% of screen height to start descending
  DESCENDING_ANCHOR_MOVEMENT_MAX: 0.003, // Anchors can move max 0.3% during descending
  
  // DOWN position (body at lowest point)
  DOWN_SHOULDER_WRIST_DISTANCE_MAX: 0.03, // Shoulders must be within 3% of screen height from wrists to be at down
  DOWN_HOLD_TIME_MS: 100, // Must hold down for at least 100ms
  
  // Ascending detection
  ASCENDING_BODY_RISE: 0.01, // Body points must rise at least 1% of screen height to ascend
  ASCENDING_ANCHOR_MOVEMENT_MAX: 0.003, // Anchors can move max 0.3% during ascending
  
  // Rep complete (back to UP position)
  REP_COMPLETE_SHOULDER_WRIST_DISTANCE_MIN: 0.10, // Shoulders must be at least 10% above wrists to complete rep
  REP_COMPLETE_POSITION_TOLERANCE: 0.02, // Allow 2% tolerance for returning to UP position
  
  // Body alignment (shoulders, hips, knees should be relatively in line)
  BODY_ALIGNMENT_TOLERANCE: 0.05, // Body points should be within 5% of screen height from each other
  
  // Movement tracking
  MOVEMENT_THRESHOLD: 0.005, // Minimum movement (0.5% of screen) to register as motion
  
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
 * Baseline vertical positions
 */
interface BaselinePositions {
  wristY: number; // Average of left/right wrists (anchors)
  ankleY: number; // Average of left/right ankles (anchors)
  shoulderY: number; // Average of left/right shoulders (body)
  hipY: number; // Average of left/right hips (body)
  kneeY: number; // Average of left/right knees (body)
  shoulderWristDistance: number; // Vertical distance between shoulders and wrists
}

/**
 * Push-up exercise detector using vertical position tracking
 */
export class PushUpDetector extends BaseExerciseDetector {
  // State machine
  private currentState: PushUpState = PushUpState.REST;
  private previousState: PushUpState = PushUpState.REST;
  
  // Baseline tracking
  private baseline: BaselinePositions | null = null;
  private baselineEstablished: boolean = false;
  private baselineCandidateHistory: Array<{
    wristY: number;
    ankleY: number;
    shoulderY: number;
    hipY: number;
    kneeY: number;
    shoulderWristDistance: number;
  }> = [];
  
  // Previous positions for movement detection
  private previousWristY: number | null = null;
  private previousAnkleY: number | null = null;
  private previousShoulderY: number | null = null;
  private previousHipY: number | null = null;
  private previousKneeY: number | null = null;
  
  // State tracking
  private downStateStartTime: number = 0;
  private repStartTime: number = 0;
  private repCount: number = 0;
  
  // History for smoothing
  private wristYHistory: number[] = [];
  private ankleYHistory: number[] = [];
  private shoulderYHistory: number[] = [];
  private hipYHistory: number[] = [];
  private kneeYHistory: number[] = [];
  private shoulderWristDistanceHistory: number[] = [];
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
    const leftWrist = landmarks[PoseLandmarkType.LEFT_WRIST];
    const rightWrist = landmarks[PoseLandmarkType.RIGHT_WRIST];
    const leftAnkle = landmarks[PoseLandmarkType.LEFT_ANKLE];
    const rightAnkle = landmarks[PoseLandmarkType.RIGHT_ANKLE];
    const leftShoulder = landmarks[PoseLandmarkType.LEFT_SHOULDER];
    const rightShoulder = landmarks[PoseLandmarkType.RIGHT_SHOULDER];
    const leftHip = landmarks[PoseLandmarkType.LEFT_HIP];
    const rightHip = landmarks[PoseLandmarkType.RIGHT_HIP];
    const leftKnee = landmarks[PoseLandmarkType.LEFT_KNEE];
    const rightKnee = landmarks[PoseLandmarkType.RIGHT_KNEE];

    // Validate all landmarks exist
    if (
      !leftWrist || !rightWrist ||
      !leftAnkle || !rightAnkle ||
      !leftShoulder || !rightShoulder ||
      !leftHip || !rightHip ||
      !leftKnee || !rightKnee
    ) {
      this.resetState();
      return {
        detected: false,
        confidence: 0,
        phase: 'rest',
      };
    }

    // Calculate average Y positions (higher Y = lower on screen)
    const wristY = (leftWrist.y + rightWrist.y) / 2; // Anchors
    const ankleY = (leftAnkle.y + rightAnkle.y) / 2; // Anchors
    const shoulderY = (leftShoulder.y + rightShoulder.y) / 2; // Body
    const hipY = (leftHip.y + rightHip.y) / 2; // Body
    const kneeY = (leftKnee.y + rightKnee.y) / 2; // Body
    
    // Calculate vertical distance between shoulders and wrists
    const shoulderWristDistance = Math.abs(shoulderY - wristY);

    // Smooth positions
    this.wristYHistory.push(wristY);
    this.ankleYHistory.push(ankleY);
    this.shoulderYHistory.push(shoulderY);
    this.hipYHistory.push(hipY);
    this.kneeYHistory.push(kneeY);
    this.shoulderWristDistanceHistory.push(shoulderWristDistance);
    
    if (this.wristYHistory.length > this.historySize) {
      this.wristYHistory.shift();
    }
    if (this.ankleYHistory.length > this.historySize) {
      this.ankleYHistory.shift();
    }
    if (this.shoulderYHistory.length > this.historySize) {
      this.shoulderYHistory.shift();
    }
    if (this.hipYHistory.length > this.historySize) {
      this.hipYHistory.shift();
    }
    if (this.kneeYHistory.length > this.historySize) {
      this.kneeYHistory.shift();
    }
    if (this.shoulderWristDistanceHistory.length > this.historySize) {
      this.shoulderWristDistanceHistory.shift();
    }

    const smoothedWristY = this.wristYHistory.reduce((a, b) => a + b, 0) / this.wristYHistory.length;
    const smoothedAnkleY = this.ankleYHistory.reduce((a, b) => a + b, 0) / this.ankleYHistory.length;
    const smoothedShoulderY = this.shoulderYHistory.reduce((a, b) => a + b, 0) / this.shoulderYHistory.length;
    const smoothedHipY = this.hipYHistory.reduce((a, b) => a + b, 0) / this.hipYHistory.length;
    const smoothedKneeY = this.kneeYHistory.reduce((a, b) => a + b, 0) / this.kneeYHistory.length;
    const smoothedShoulderWristDistance = this.shoulderWristDistanceHistory.reduce((a, b) => a + b, 0) / this.shoulderWristDistanceHistory.length;

    // Calculate confidence
    const confidence = this.calculateConfidence(
      landmarks,
      smoothedShoulderWristDistance,
      smoothedWristY,
      smoothedAnkleY,
      smoothedShoulderY,
      smoothedHipY,
      smoothedKneeY
    );

    // Establish baseline with stability check
    if (!this.baselineEstablished) {
      // Check if in UP position (shoulders far above wrists)
      const isUp = smoothedShoulderWristDistance >= PUSHUP_THRESHOLDS.UP_SHOULDER_WRIST_DISTANCE_MIN;
      
      // Check if anchors are stable (hands and feet not moving)
      const wristMovement = this.previousWristY !== null 
        ? Math.abs(wristY - this.previousWristY) 
        : 0;
      const ankleMovement = this.previousAnkleY !== null 
        ? Math.abs(ankleY - this.previousAnkleY) 
        : 0;
      
      if (isUp && wristMovement <= PUSHUP_THRESHOLDS.ANCHOR_MOVEMENT_MAX && ankleMovement <= PUSHUP_THRESHOLDS.ANCHOR_MOVEMENT_MAX) {
        // Add to candidate history
        this.baselineCandidateHistory.push({
          wristY: smoothedWristY,
          ankleY: smoothedAnkleY,
          shoulderY: smoothedShoulderY,
          hipY: smoothedHipY,
          kneeY: smoothedKneeY,
          shoulderWristDistance: smoothedShoulderWristDistance,
        });
        
        // Keep only recent candidates
        if (this.baselineCandidateHistory.length > PUSHUP_THRESHOLDS.BASELINE_STABILITY_FRAMES) {
          this.baselineCandidateHistory.shift();
        }
        
        // If we have enough stable frames, establish baseline
        if (this.baselineCandidateHistory.length >= PUSHUP_THRESHOLDS.BASELINE_STABILITY_FRAMES) {
          // Check if all candidates are similar (stable)
          const wristVariance = this.calculateVariance(this.baselineCandidateHistory.map(c => c.wristY));
          const ankleVariance = this.calculateVariance(this.baselineCandidateHistory.map(c => c.ankleY));
          const shoulderVariance = this.calculateVariance(this.baselineCandidateHistory.map(c => c.shoulderY));
          const distanceVariance = this.calculateVariance(this.baselineCandidateHistory.map(c => c.shoulderWristDistance));
          
          // If variance is low (stable), establish baseline
          if (wristVariance < 0.001 && ankleVariance < 0.001 && shoulderVariance < 0.001 && distanceVariance < 0.0001) {
            // Use average of stable frames
            const avgWristY = this.baselineCandidateHistory.reduce((sum, c) => sum + c.wristY, 0) / this.baselineCandidateHistory.length;
            const avgAnkleY = this.baselineCandidateHistory.reduce((sum, c) => sum + c.ankleY, 0) / this.baselineCandidateHistory.length;
            const avgShoulderY = this.baselineCandidateHistory.reduce((sum, c) => sum + c.shoulderY, 0) / this.baselineCandidateHistory.length;
            const avgHipY = this.baselineCandidateHistory.reduce((sum, c) => sum + c.hipY, 0) / this.baselineCandidateHistory.length;
            const avgKneeY = this.baselineCandidateHistory.reduce((sum, c) => sum + c.kneeY, 0) / this.baselineCandidateHistory.length;
            const avgDistance = this.baselineCandidateHistory.reduce((sum, c) => sum + c.shoulderWristDistance, 0) / this.baselineCandidateHistory.length;
            
            this.baseline = {
              wristY: avgWristY,
              ankleY: avgAnkleY,
              shoulderY: avgShoulderY,
              hipY: avgHipY,
              kneeY: avgKneeY,
              shoulderWristDistance: avgDistance,
            };
            this.baselineEstablished = true;
            this.baselineCandidateHistory = [];
            console.log(`[PushUpDetector] ✅ Baseline established: Shoulder-Wrist distance=${avgDistance.toFixed(3)} (stable over ${PUSHUP_THRESHOLDS.BASELINE_STABILITY_FRAMES} frames)`);
          }
        }
      } else {
        // Reset candidate history if not in UP position or anchors moving
        this.baselineCandidateHistory = [];
      }
    }

    // Process state machine
    const phase = this.processStateMachine(
      smoothedWristY,
      smoothedAnkleY,
      smoothedShoulderY,
      smoothedHipY,
      smoothedKneeY,
      smoothedShoulderWristDistance
    );

    // Update previous positions
    this.previousWristY = smoothedWristY;
    this.previousAnkleY = smoothedAnkleY;
    this.previousShoulderY = smoothedShoulderY;
    this.previousHipY = smoothedHipY;
    this.previousKneeY = smoothedKneeY;

    // Debug logging (every 10 frames)
    if (this.phaseHistory.length % 10 === 0 && confidence >= PUSHUP_THRESHOLDS.MIN_CONFIDENCE_FOR_DETECTION) {
      const baselineStr = this.baselineEstablished 
        ? `(baseline distance: ${this.baseline?.shoulderWristDistance.toFixed(3)})` 
        : '(no baseline)';
      console.log(`[PushUpDetector] State: ${this.currentState} | Shoulder-Wrist distance: ${smoothedShoulderWristDistance.toFixed(3)} ${baselineStr} | Reps: ${this.repCount}`);
    }

    return {
      detected: confidence >= PUSHUP_THRESHOLDS.MIN_CONFIDENCE_FOR_DETECTION,
      confidence,
      phase: phase,
      metadata: {
        state: this.currentState,
        shoulderWristDistance: smoothedShoulderWristDistance,
        repCount: this.repCount,
      },
    };
  }

  /**
   * Process the state machine based on vertical positions
   */
  private processStateMachine(
    wristY: number,
    ankleY: number,
    shoulderY: number,
    hipY: number,
    kneeY: number,
    shoulderWristDistance: number
  ): ExercisePhase {
    this.previousState = this.currentState;

    switch (this.currentState) {
      case PushUpState.REST:
        return this.handleRestState(shoulderWristDistance);
      
      case PushUpState.UP:
        return this.handleUpState(wristY, ankleY, shoulderY, hipY, kneeY, shoulderWristDistance);
      
      case PushUpState.DESCENDING:
        return this.handleDescendingState(wristY, ankleY, shoulderY, hipY, kneeY, shoulderWristDistance);
      
      case PushUpState.DOWN:
        return this.handleDownState(wristY, ankleY, shoulderY, hipY, kneeY, shoulderWristDistance);
      
      case PushUpState.ASCENDING:
        return this.handleAscendingState(wristY, ankleY, shoulderY, hipY, kneeY, shoulderWristDistance);
      
      case PushUpState.REP_COMPLETE:
        return this.handleRepCompleteState(shoulderWristDistance);
      
      default:
        this.currentState = PushUpState.REST;
        return 'rest';
    }
  }

  /**
   * State 0: REST - Waiting for starting position
   */
  private handleRestState(shoulderWristDistance: number): ExercisePhase {
    if (!this.baselineEstablished || !this.baseline) {
      return 'rest';
    }

    // Check if in UP position (shoulders far above wrists)
    if (shoulderWristDistance >= PUSHUP_THRESHOLDS.UP_SHOULDER_WRIST_DISTANCE_MIN) {
      this.currentState = PushUpState.UP;
      console.log(`[PushUpDetector] ✅ Starting position detected (ready for reps)`);
      return 'up';
    }

    return 'rest';
  }

  /**
   * State 1: UP - Starting position (arms extended, body high)
   */
  private handleUpState(
    wristY: number,
    ankleY: number,
    shoulderY: number,
    hipY: number,
    kneeY: number,
    shoulderWristDistance: number
  ): ExercisePhase {
    if (!this.baselineEstablished || !this.baseline) {
      return 'rest';
    }

    // Check if anchors are staying still
    const wristMovement = this.previousWristY !== null 
      ? Math.abs(wristY - this.previousWristY) 
      : 0;
    const ankleMovement = this.previousAnkleY !== null 
      ? Math.abs(ankleY - this.previousAnkleY) 
      : 0;

    // Check if body is moving down together
    const shoulderDrop = this.previousShoulderY !== null 
      ? shoulderY - this.previousShoulderY 
      : 0; // Positive = moving down
    const hipDrop = this.previousHipY !== null 
      ? hipY - this.previousHipY 
      : 0; // Positive = moving down
    const kneeDrop = this.previousKneeY !== null 
      ? kneeY - this.previousKneeY 
      : 0; // Positive = moving down

    // Transition to descending if:
    // 1. Body points are moving down together
    // 2. Anchors are staying still
    if (
      shoulderDrop >= PUSHUP_THRESHOLDS.DESCENDING_BODY_DROP &&
      hipDrop >= PUSHUP_THRESHOLDS.DESCENDING_BODY_DROP &&
      kneeDrop >= PUSHUP_THRESHOLDS.DESCENDING_BODY_DROP &&
      wristMovement <= PUSHUP_THRESHOLDS.DESCENDING_ANCHOR_MOVEMENT_MAX &&
      ankleMovement <= PUSHUP_THRESHOLDS.DESCENDING_ANCHOR_MOVEMENT_MAX
    ) {
      this.currentState = PushUpState.DESCENDING;
      this.repStartTime = Date.now();
      console.log(`[PushUpDetector] 🔽 Transition: UP → DESCENDING (Shoulder drop: ${shoulderDrop.toFixed(3)}, Anchor movement: wrist=${wristMovement.toFixed(3)}, ankle=${ankleMovement.toFixed(3)})`);
      return 'transition';
    }

    return 'up';
  }

  /**
   * State 2: DESCENDING - Going down
   * Body moving down together, anchors staying still
   */
  private handleDescendingState(
    wristY: number,
    ankleY: number,
    shoulderY: number,
    hipY: number,
    kneeY: number,
    shoulderWristDistance: number
  ): ExercisePhase {
    if (!this.baselineEstablished || !this.baseline) {
      this.currentState = PushUpState.REST;
      return 'rest';
    }

    // Check if anchors are moving too much (should stay still)
    const wristMovement = this.previousWristY !== null 
      ? Math.abs(wristY - this.previousWristY) 
      : 0;
    const ankleMovement = this.previousAnkleY !== null 
      ? Math.abs(ankleY - this.previousAnkleY) 
      : 0;

    // If anchors are moving too much, invalidate the movement (not a proper push-up)
    if (wristMovement > PUSHUP_THRESHOLDS.DESCENDING_ANCHOR_MOVEMENT_MAX || 
        ankleMovement > PUSHUP_THRESHOLDS.DESCENDING_ANCHOR_MOVEMENT_MAX) {
      this.currentState = PushUpState.REST;
      return 'rest';
    }

    // Check if we've reached DOWN position (shoulders close to wrists)
    const isAtDown = shoulderWristDistance <= PUSHUP_THRESHOLDS.DOWN_SHOULDER_WRIST_DISTANCE_MAX;

    if (isAtDown) {
      this.currentState = PushUpState.DOWN;
      this.downStateStartTime = Date.now();
      console.log(`[PushUpDetector] ⬇️ Transition: DESCENDING → DOWN (Shoulder-Wrist distance: ${shoulderWristDistance.toFixed(3)})`);
      return 'down';
    }

    // Check if we're going back up (body points rising)
    const shoulderRise = this.previousShoulderY !== null 
      ? this.previousShoulderY - shoulderY 
      : 0; // Positive = moving up
    const hipRise = this.previousHipY !== null 
      ? this.previousHipY - hipY 
      : 0; // Positive = moving up
    const kneeRise = this.previousKneeY !== null 
      ? this.previousKneeY - kneeY 
      : 0; // Positive = moving up

    if (
      shoulderRise >= PUSHUP_THRESHOLDS.ASCENDING_BODY_RISE &&
      hipRise >= PUSHUP_THRESHOLDS.ASCENDING_BODY_RISE &&
      kneeRise >= PUSHUP_THRESHOLDS.ASCENDING_BODY_RISE
    ) {
      this.currentState = PushUpState.ASCENDING;
      console.log(`[PushUpDetector] 🔼 Transition: DESCENDING → ASCENDING (Shoulder rise: ${shoulderRise.toFixed(3)})`);
      return 'transition';
    }

    // If we're back to UP position, return to UP
    if (shoulderWristDistance >= PUSHUP_THRESHOLDS.REP_COMPLETE_SHOULDER_WRIST_DISTANCE_MIN) {
      this.currentState = PushUpState.UP;
      return 'up';
    }

    return 'down';
  }

  /**
   * State 3: DOWN - At the bottom of push-up
   * Shoulders close to wrists
   */
  private handleDownState(
    wristY: number,
    ankleY: number,
    shoulderY: number,
    hipY: number,
    kneeY: number,
    shoulderWristDistance: number
  ): ExercisePhase {
    if (!this.baselineEstablished || !this.baseline) {
      this.currentState = PushUpState.REST;
      return 'rest';
    }

    const holdDuration = Date.now() - this.downStateStartTime;

    // Check if anchors are moving too much (should stay still)
    const wristMovement = this.previousWristY !== null 
      ? Math.abs(wristY - this.previousWristY) 
      : 0;
    const ankleMovement = this.previousAnkleY !== null 
      ? Math.abs(ankleY - this.previousAnkleY) 
      : 0;

    // Validate DOWN position
    const isInDownPosition = shoulderWristDistance <= PUSHUP_THRESHOLDS.DOWN_SHOULDER_WRIST_DISTANCE_MAX;

    // Must hold for minimum time
    if (isInDownPosition && holdDuration >= PUSHUP_THRESHOLDS.DOWN_HOLD_TIME_MS) {
      // Check if starting to ascend
      const shoulderRise = this.previousShoulderY !== null 
        ? this.previousShoulderY - shoulderY 
        : 0;
      const hipRise = this.previousHipY !== null 
        ? this.previousHipY - hipY 
        : 0;
      const kneeRise = this.previousKneeY !== null 
        ? this.previousKneeY - kneeY 
        : 0;

      if (
        shoulderRise >= PUSHUP_THRESHOLDS.ASCENDING_BODY_RISE &&
        hipRise >= PUSHUP_THRESHOLDS.ASCENDING_BODY_RISE &&
        kneeRise >= PUSHUP_THRESHOLDS.ASCENDING_BODY_RISE &&
        wristMovement <= PUSHUP_THRESHOLDS.ASCENDING_ANCHOR_MOVEMENT_MAX &&
        ankleMovement <= PUSHUP_THRESHOLDS.ASCENDING_ANCHOR_MOVEMENT_MAX
      ) {
        this.currentState = PushUpState.ASCENDING;
        console.log(`[PushUpDetector] 🔼 Transition: DOWN → ASCENDING`);
        return 'transition';
      }
      return 'down';
    }

    // If we're no longer in DOWN position, transition
    if (!isInDownPosition) {
      const shoulderRise = this.previousShoulderY !== null 
        ? this.previousShoulderY - shoulderY 
        : 0;
      const hipRise = this.previousHipY !== null 
        ? this.previousHipY - hipY 
        : 0;
      const kneeRise = this.previousKneeY !== null 
        ? this.previousKneeY - kneeY 
        : 0;

      if (
        shoulderRise >= PUSHUP_THRESHOLDS.ASCENDING_BODY_RISE &&
        hipRise >= PUSHUP_THRESHOLDS.ASCENDING_BODY_RISE &&
        kneeRise >= PUSHUP_THRESHOLDS.ASCENDING_BODY_RISE &&
        wristMovement <= PUSHUP_THRESHOLDS.ASCENDING_ANCHOR_MOVEMENT_MAX &&
        ankleMovement <= PUSHUP_THRESHOLDS.ASCENDING_ANCHOR_MOVEMENT_MAX
      ) {
        this.currentState = PushUpState.ASCENDING;
        console.log(`[PushUpDetector] 🔼 Transition: DOWN → ASCENDING`);
        return 'transition';
      } else {
        this.currentState = PushUpState.DESCENDING;
        return 'down';
      }
    }

    return 'down';
  }

  /**
   * State 4: ASCENDING - Coming back up
   * Body moving up together, anchors staying still
   */
  private handleAscendingState(
    wristY: number,
    ankleY: number,
    shoulderY: number,
    hipY: number,
    kneeY: number,
    shoulderWristDistance: number
  ): ExercisePhase {
    if (!this.baselineEstablished || !this.baseline) {
      this.currentState = PushUpState.REST;
      return 'rest';
    }

    // Check if anchors are moving too much (should stay still)
    const wristMovement = this.previousWristY !== null 
      ? Math.abs(wristY - this.previousWristY) 
      : 0;
    const ankleMovement = this.previousAnkleY !== null 
      ? Math.abs(ankleY - this.previousAnkleY) 
      : 0;

    // If anchors are moving too much, invalidate the movement (not a proper push-up)
    if (wristMovement > PUSHUP_THRESHOLDS.ASCENDING_ANCHOR_MOVEMENT_MAX || 
        ankleMovement > PUSHUP_THRESHOLDS.ASCENDING_ANCHOR_MOVEMENT_MAX) {
      this.currentState = PushUpState.REST;
      return 'rest';
    }

    // Check if we've reached UP position (rep complete)
    // Shoulders should be far above wrists again
    const isBackToUp = 
      shoulderWristDistance >= PUSHUP_THRESHOLDS.REP_COMPLETE_SHOULDER_WRIST_DISTANCE_MIN &&
      Math.abs(shoulderWristDistance - this.baseline.shoulderWristDistance) <= PUSHUP_THRESHOLDS.REP_COMPLETE_POSITION_TOLERANCE;

    if (isBackToUp) {
      this.currentState = PushUpState.REP_COMPLETE;
      return 'up';
    }

    // If we're going back down, return to descending
    const shoulderDrop = this.previousShoulderY !== null 
      ? shoulderY - this.previousShoulderY 
      : 0;
    const hipDrop = this.previousHipY !== null 
      ? hipY - this.previousHipY 
      : 0;
    const kneeDrop = this.previousKneeY !== null 
      ? kneeY - this.previousKneeY 
      : 0;

    if (
      shoulderDrop >= PUSHUP_THRESHOLDS.DESCENDING_BODY_DROP &&
      hipDrop >= PUSHUP_THRESHOLDS.DESCENDING_BODY_DROP &&
      kneeDrop >= PUSHUP_THRESHOLDS.DESCENDING_BODY_DROP
    ) {
      this.currentState = PushUpState.DESCENDING;
      console.log(`[PushUpDetector] 🔽 Transition: ASCENDING → DESCENDING (Shoulder drop: ${shoulderDrop.toFixed(3)})`);
      return 'down';
    }

    return 'transition';
  }

  /**
   * State 5: REP_COMPLETE - Rep finished, reset to UP
   */
  private handleRepCompleteState(shoulderWristDistance: number): ExercisePhase {
    // Validate rep duration
    const repDuration = Date.now() - this.repStartTime;
    
    if (repDuration >= PUSHUP_THRESHOLDS.MIN_REP_DURATION_MS &&
        repDuration <= PUSHUP_THRESHOLDS.MAX_REP_DURATION_MS) {
      // Increment rep count
      this.repCount++;
      console.log(`[PushUpDetector] ✅ REP COMPLETE! Total reps: ${this.repCount}`);
    } else {
      console.log(`[PushUpDetector] ⚠️ Invalid rep duration: ${repDuration}ms (expected ${PUSHUP_THRESHOLDS.MIN_REP_DURATION_MS}-${PUSHUP_THRESHOLDS.MAX_REP_DURATION_MS}ms)`);
    }

    // Reset to UP
    this.currentState = PushUpState.UP;
    this.downStateStartTime = 0;
    
    // Update baseline (in case it shifted slightly)
    if (this.baseline) {
      this.baseline.shoulderWristDistance = shoulderWristDistance;
    }

    return 'up';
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
   * Calculate confidence that a push-up is being performed
   */
  private calculateConfidence(
    landmarks: Landmark[],
    shoulderWristDistance: number,
    wristY: number,
    ankleY: number,
    shoulderY: number,
    hipY: number,
    kneeY: number
  ): number {
    let confidence = 0;

    // Check if body is in push-up-like position
    // Shoulders should be above wrists (or close to them when down)
    if (shoulderWristDistance >= 0.02 && shoulderWristDistance <= 0.3) {
      confidence += 0.3;
    }

    // Check if body is relatively aligned (shoulders, hips, knees should be in line)
    const bodyAlignment = Math.max(
      Math.abs(shoulderY - hipY),
      Math.abs(hipY - kneeY),
      Math.abs(shoulderY - kneeY)
    );
    
    if (bodyAlignment <= PUSHUP_THRESHOLDS.BODY_ALIGNMENT_TOLERANCE) {
      confidence += 0.3;
    }

    // Check if wrists are below shoulders (hands on ground)
    if (wristY > shoulderY) {
      confidence += 0.2;
    }

    // Check if ankles are below hips (feet on ground)
    if (ankleY > hipY) {
      confidence += 0.2;
    }

    return Math.min(confidence, 1.0);
  }

  /**
   * Reset state machine
   */
  private resetState(): void {
    if (this.currentState !== PushUpState.REST) {
      this.currentState = PushUpState.REST;
      this.baselineEstablished = false;
      this.baseline = null;
      this.downStateStartTime = 0;
      this.repStartTime = 0;
      this.previousWristY = null;
      this.previousAnkleY = null;
      this.previousShoulderY = null;
      this.previousHipY = null;
      this.previousKneeY = null;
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
    this.currentState = PushUpState.REST;
    this.baselineEstablished = false;
    this.baseline = null;
    this.previousWristY = null;
    this.previousAnkleY = null;
    this.previousShoulderY = null;
    this.previousHipY = null;
    this.previousKneeY = null;
  }

  reset(): void {
    super.reset();
    this.resetState();
    this.repCount = 0;
    this.wristYHistory = [];
    this.ankleYHistory = [];
    this.shoulderYHistory = [];
    this.hipYHistory = [];
    this.kneeYHistory = [];
    this.shoulderWristDistanceHistory = [];
    this.baselineCandidateHistory = [];
  }
}
