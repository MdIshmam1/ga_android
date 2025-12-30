import { Landmark, Exercise } from '../types/pose';
import { BaseExerciseDetector, ExerciseDetectionResult } from './exercises/BaseExerciseDetector';
import { createExerciseDetector, getAllExerciseDetectors } from './exercises';
import { SquatDetector } from './exercises/SquatDetector';
import { PushUpDetector } from './exercises/PushUpDetector';
import { detectBodyOrientation } from '../utils/poseUtils';

/**
 * Exercise manager that orchestrates exercise detection and rep counting
 */
export class ExerciseManager {
  private detectors: BaseExerciseDetector[] = [];
  private currentDetector: BaseExerciseDetector | null = null;
  private currentExercise: Exercise | null = null;

  constructor() {
    // Initialize all available detectors
    this.detectors = getAllExerciseDetectors();
  }

  /**
   * Process landmarks and detect exercises
   * Uses body orientation as the PRIMARY selector: standing = squat, horizontal = push-up
   */
  processFrame(landmarks: Landmark[]): {
    detectedExercise: Exercise | null;
    confidence: number;
    phase: 'up' | 'down' | 'rest' | 'transition';
    repCount: number;
    metadata?: Record<string, any>;
  } {
    if (!landmarks || landmarks.length === 0) {
      return {
        detectedExercise: null,
        confidence: 0,
        phase: 'rest',
        repCount: 0,
        metadata: {},
      };
    }

    // Detect body orientation - this is the PRIMARY selector
    const bodyOrientation = detectBodyOrientation(landmarks);
    
    // Select detector based ONLY on body orientation
    let selectedDetector: BaseExerciseDetector | null = null;
    
    if (bodyOrientation === 'standing') {
      // Standing = Squat
      selectedDetector = this.detectors.find(d => d instanceof SquatDetector) || null;
      if (selectedDetector && this.currentDetector !== selectedDetector) {
        console.log(`[ExerciseManager] Orientation: standing → Using SquatDetector`);
      }
    } else if (bodyOrientation === 'horizontal') {
      // Horizontal = Push-up
      selectedDetector = this.detectors.find(d => d instanceof PushUpDetector) || null;
      if (selectedDetector && this.currentDetector !== selectedDetector) {
        console.log(`[ExerciseManager] Orientation: horizontal → Using PushUpDetector`);
      }
    } else {
      // Unknown orientation - don't detect anything
      if (this.currentDetector) {
        this.reset();
      }
      return {
        detectedExercise: null,
        confidence: 0,
        phase: 'rest',
        repCount: 0,
        metadata: {},
      };
    }

    // If no detector found for this orientation, return no exercise
    if (!selectedDetector) {
      return {
        detectedExercise: null,
        confidence: 0,
        phase: 'rest',
        repCount: 0,
        metadata: {},
      };
    }

    // Call the selected detector
    const result = selectedDetector.detect(landmarks);

    // Update current detector if it changed
    if (this.currentDetector !== selectedDetector) {
      this.switchExercise(selectedDetector.getExercise());
      this.currentDetector = selectedDetector;
    }

    // Get rep count from detector
    let repCount = 0;
    if (selectedDetector instanceof SquatDetector || 
        selectedDetector instanceof PushUpDetector) {
      repCount = (selectedDetector as any).getRepCount?.() || 0;
    } else if (result.metadata?.repCount !== undefined) {
      repCount = result.metadata.repCount;
    }

    // Return the result
    return {
      detectedExercise: this.currentExercise,
      confidence: result.confidence,
      phase: result.phase as 'up' | 'down' | 'rest' | 'transition',
      repCount: repCount,
      metadata: result.metadata,
    };
  }

  // Rep counting is now handled by individual exercise detectors using state machines

  /**
   * Switch to a new exercise
   */
  private switchExercise(exercise: Exercise): void {
    if (this.currentExercise?.id !== exercise.id) {
      this.currentExercise = exercise;
      console.log(`[ExerciseManager] Switched to exercise: ${exercise.name}`);
    }
  }

  /**
   * Reset all state
   */
  reset(): void {
    this.currentDetector = null;
    this.currentExercise = null;

    // Reset all detectors
    this.detectors.forEach(detector => detector.reset());
  }

  /**
   * Get current rep count from active detector
   */
  getRepCount(): number {
    if (this.currentDetector && (this.currentDetector as any).getRepCount) {
      return (this.currentDetector as any).getRepCount();
    }
    return 0;
  }

  /**
   * Reset rep count for ALL detectors
   * This ensures a clean slate when recording starts, regardless of which exercises
   * were detected before recording began
   */
  resetRepCount(): void {
    // Reset ALL detectors to ensure clean slate when recording starts
    for (const detector of this.detectors) {
      if ((detector as any).resetRepCount) {
        (detector as any).resetRepCount();
      }
    }
  }

  /**
   * Get current exercise
   */
  getCurrentExercise(): Exercise | null {
    return this.currentExercise;
  }
}

