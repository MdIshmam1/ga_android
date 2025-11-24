import { Landmark, Exercise } from '../types/pose';
import { BaseExerciseDetector, ExerciseDetectionResult } from './exercises/BaseExerciseDetector';
import { createExerciseDetector, getAllExerciseDetectors } from './exercises';
import { SquatDetector } from './exercises/SquatDetector';
import { PushUpDetector } from './exercises/PushUpDetector';
import { PlankDetector } from './exercises/PlankDetector';
import { LungeDetector } from './exercises/LungeDetector';
import { JumpingJackDetector } from './exercises/JumpingJackDetector';

/**
 * Exercise manager that orchestrates exercise detection and rep counting
 */
export class ExerciseManager {
  private detectors: BaseExerciseDetector[] = [];
  private currentDetector: BaseExerciseDetector | null = null;
  private currentExercise: Exercise | null = null;
  private detectionHistory: ExerciseDetectionResult[] = [];
  private readonly historySize = 30; // Keep 1 second of history at 30fps

  // Rep counting is now handled by individual detectors (state machine based)
  // This manager just tracks the overall state

  constructor() {
    // Initialize all available detectors
    this.detectors = getAllExerciseDetectors();
  }

  /**
   * Process landmarks and detect exercises
   */
  processFrame(landmarks: Landmark[]): {
    detectedExercise: Exercise | null;
    confidence: number;
    phase: 'up' | 'down' | 'rest' | 'transition';
    repCount: number;
  } {
    if (!landmarks || landmarks.length === 0) {
      return {
        detectedExercise: null,
        confidence: 0,
        phase: 'rest',
        repCount: 0,
      };
    }

    // Try to detect which exercise is being performed
    let bestMatch: {
      detector: BaseExerciseDetector;
      result: ExerciseDetectionResult;
    } | null = null;
    let bestConfidence = 0;

    // Check all detectors
    for (const detector of this.detectors) {
      const result = detector.detect(landmarks);
      if (result.detected && result.confidence > bestConfidence) {
        bestConfidence = result.confidence;
        bestMatch = { detector, result };
      }
    }

    // If we found a match with high confidence, use it
    if (bestMatch && bestMatch.result.confidence >= 0.7) {
      // Switch detector if exercise changed
      if (this.currentDetector !== bestMatch.detector) {
        this.switchExercise(bestMatch.detector.getExercise());
        this.currentDetector = bestMatch.detector;
      }

      // Add to history
      this.detectionHistory.push(bestMatch.result);
      if (this.detectionHistory.length > this.historySize) {
        this.detectionHistory.shift();
      }

      // Get rep count or time from detector
      let repCount = 0;
      if (bestMatch.detector instanceof SquatDetector || 
          bestMatch.detector instanceof PushUpDetector ||
          bestMatch.detector instanceof LungeDetector ||
          bestMatch.detector instanceof JumpingJackDetector) {
        repCount = (bestMatch.detector as any).getRepCount?.() || 0;
      } else if (bestMatch.detector instanceof PlankDetector) {
        // For plank, we return time in seconds as "repCount" for display purposes
        // The actual time is stored in metadata
        repCount = (bestMatch.detector as PlankDetector).getTimeSeconds();
      } else if (bestMatch.result.metadata?.repCount !== undefined) {
        repCount = bestMatch.result.metadata.repCount;
      }

      // Debug: Log current state periodically (every 30 frames = ~1 second)
      if (this.detectionHistory.length % 30 === 0) {
        const state = bestMatch.result.metadata?.state || 'unknown';
        console.log(`[ExerciseManager] Exercise: ${this.currentExercise?.name}, State: ${state}, Phase: ${bestMatch.result.phase}, Reps: ${repCount}, Confidence: ${(bestMatch.result.confidence * 100).toFixed(1)}%`);
      }

      return {
        detectedExercise: this.currentExercise,
        confidence: bestMatch.result.confidence,
        phase: bestMatch.result.phase as 'up' | 'down' | 'rest' | 'transition',
        repCount: repCount,
      };
    }

    // No exercise detected
    if (this.currentDetector) {
      // If we had a detector but lost detection, keep it for a bit (hysteresis)
      // This prevents flickering when detection is temporarily lost
      const recentDetections = this.detectionHistory.slice(-10);
      const recentConfidence = recentDetections.reduce(
        (sum, r) => sum + r.confidence,
        0
      ) / recentDetections.length;

      if (recentConfidence > 0.5) {
        // Still likely doing the exercise, just low confidence this frame
        // Get rep count or time from current detector if available
        let repCount = 0;
        if (this.currentDetector instanceof PlankDetector) {
          repCount = this.currentDetector.getTimeSeconds();
        } else if (this.currentDetector && (this.currentDetector as any).getRepCount) {
          repCount = (this.currentDetector as any).getRepCount();
        }
        
        return {
          detectedExercise: this.currentExercise,
          confidence: recentConfidence,
          phase: 'rest',
          repCount: repCount,
        };
      }
    }

    // Reset if no exercise detected for a while
    this.reset();

    return {
      detectedExercise: null,
      confidence: 0,
      phase: 'rest',
      repCount: 0,
    };
  }

  // Rep counting is now handled by individual exercise detectors using state machines

  /**
   * Switch to a new exercise
   */
  private switchExercise(exercise: Exercise): void {
    if (this.currentExercise?.id !== exercise.id) {
      // Reset detection history when switching exercises
      this.detectionHistory = [];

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
    this.detectionHistory = [];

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
   * Reset rep count for active detector
   */
  resetRepCount(): void {
    if (this.currentDetector && (this.currentDetector as any).resetRepCount) {
      (this.currentDetector as any).resetRepCount();
    }
  }

  /**
   * Get current exercise
   */
  getCurrentExercise(): Exercise | null {
    return this.currentExercise;
  }
}

