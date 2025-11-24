import { Landmark, Exercise, PoseLandmarkType } from '../../types/pose';

/**
 * Exercise phase for rep counting
 */
export type ExercisePhase = 'up' | 'down' | 'rest' | 'transition';

/**
 * Exercise detection result
 */
export interface ExerciseDetectionResult {
  detected: boolean;
  confidence: number; // 0-1
  phase: ExercisePhase;
  metadata?: Record<string, any>;
}

/**
 * Base class for exercise detectors
 * Each exercise should extend this class and implement the detection logic
 */
export abstract class BaseExerciseDetector {
  protected exercise: Exercise;
  protected phaseHistory: ExercisePhase[] = [];
  protected readonly phaseHistorySize = 10; // Keep last 10 frames for phase smoothing

  constructor(exercise: Exercise) {
    this.exercise = exercise;
  }

  /**
   * Get the exercise this detector is for
   */
  getExercise(): Exercise {
    return this.exercise;
  }

  /**
   * Detect if this exercise is being performed
   * Returns confidence score (0-1) and current phase
   */
  abstract detect(landmarks: Landmark[]): ExerciseDetectionResult;

  /**
   * Check if required landmarks are visible
   */
  protected areRequiredLandmarksVisible(
    landmarks: Landmark[],
    minVisibility: number = 0.5
  ): boolean {
    const requiredPoints = this.exercise.keyPoints;
    const visibleCount = requiredPoints.filter(point => {
      const landmark = landmarks[point];
      return (
        landmark &&
        (landmark.visibility ?? 1) >= minVisibility &&
        (landmark.presence ?? 1) >= minVisibility
      );
    }).length;

    // At least 80% of key points must be visible
    return visibleCount >= requiredPoints.length * 0.8;
  }

  /**
   * Get smoothed phase (to reduce jitter)
   */
  protected getSmoothedPhase(currentPhase: ExercisePhase): ExercisePhase {
    this.phaseHistory.push(currentPhase);
    if (this.phaseHistory.length > this.phaseHistorySize) {
      this.phaseHistory.shift();
    }

    // If we have enough history, use the most common phase
    if (this.phaseHistory.length >= 5) {
      const phaseCounts = new Map<ExercisePhase, number>();
      this.phaseHistory.forEach(phase => {
        phaseCounts.set(phase, (phaseCounts.get(phase) || 0) + 1);
      });

      let maxCount = 0;
      let mostCommonPhase: ExercisePhase = currentPhase;
      phaseCounts.forEach((count, phase) => {
        if (count > maxCount) {
          maxCount = count;
          mostCommonPhase = phase;
        }
      });

      return mostCommonPhase;
    }

    return currentPhase;
  }

  /**
   * Reset detector state
   */
  reset(): void {
    this.phaseHistory = [];
  }
}

