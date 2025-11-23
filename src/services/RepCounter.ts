import { Landmark, Exercise, RepCount } from '../types/pose';
import { ExerciseDetector } from './ExerciseDetector';

export interface RepCounterState {
  currentReps: number;
  totalReps: number;
  currentSet: number;
  lastPhase: 'up' | 'down' | 'rest';
  phaseHistory: Array<'up' | 'down' | 'rest'>;
  isValidRep: boolean;
  repStartTime: number;
  repEndTime: number;
}

/**
 * Service for counting repetitions of exercises
 */
export class RepCounter {
  private exerciseDetector: ExerciseDetector;
  private state: RepCounterState;
  private repCounts: Map<string, RepCount>;
  private phaseTransitionThreshold = 5; // Number of consistent frames to confirm phase change
  private minRepDuration = 500; // Minimum milliseconds for a valid rep
  private maxRepDuration = 10000; // Maximum milliseconds for a valid rep

  constructor(exerciseDetector: ExerciseDetector) {
    this.exerciseDetector = exerciseDetector;
    this.state = this.createInitialState();
    this.repCounts = new Map();
  }

  private createInitialState(): RepCounterState {
    return {
      currentReps: 0,
      totalReps: 0,
      currentSet: 1,
      lastPhase: 'rest',
      phaseHistory: [],
      isValidRep: true,
      repStartTime: 0,
      repEndTime: 0,
    };
  }

  /**
   * Process landmarks and count reps for the current exercise
   */
  processFrame(landmarks: Landmark[], exercise: Exercise | null): RepCount | null {
    if (!exercise || !landmarks || landmarks.length === 0) {
      return null;
    }

    const currentPhase = this.exerciseDetector.getExercisePhase(landmarks, exercise);

    // Add to phase history
    this.state.phaseHistory.push(currentPhase);
    if (this.state.phaseHistory.length > this.phaseTransitionThreshold) {
      this.state.phaseHistory.shift();
    }

    // Check for phase transition
    const phaseTransition = this.detectPhaseTransition();

    if (phaseTransition) {
      this.handlePhaseTransition(phaseTransition, exercise);
    }

    // Get or create rep count for this exercise
    let repCount = this.repCounts.get(exercise.id);
    if (!repCount) {
      repCount = {
        exercise: exercise.name,
        count: 0,
        startTime: Date.now(),
        lastRepTime: Date.now(),
        averageRepDuration: 0,
      };
      this.repCounts.set(exercise.id, repCount);
    }

    // Update rep count
    repCount.count = this.state.currentReps;
    repCount.lastRepTime = this.state.repEndTime || Date.now();

    return repCount;
  }

  /**
   * Detect if there's been a phase transition
   */
  private detectPhaseTransition(): 'up' | 'down' | 'rest' | null {
    if (this.state.phaseHistory.length < this.phaseTransitionThreshold) {
      return null;
    }

    // Check if all recent phases are the same
    const recentPhase = this.state.phaseHistory[0];
    const allSame = this.state.phaseHistory.every(phase => phase === recentPhase);

    if (allSame && recentPhase !== this.state.lastPhase) {
      return recentPhase;
    }

    return null;
  }

  /**
   * Handle phase transition and count reps
   */
  private handlePhaseTransition(
    newPhase: 'up' | 'down' | 'rest',
    exercise: Exercise
  ) {
    const currentTime = Date.now();

    // State machine for rep counting
    if (this.state.lastPhase === 'up' && newPhase === 'down') {
      // Starting a new rep
      this.state.repStartTime = currentTime;
      this.state.isValidRep = true;
    } else if (this.state.lastPhase === 'down' && newPhase === 'up') {
      // Completing a rep
      this.state.repEndTime = currentTime;
      const repDuration = this.state.repEndTime - this.state.repStartTime;

      // Validate rep based on duration
      if (repDuration >= this.minRepDuration && repDuration <= this.maxRepDuration) {
        this.state.currentReps++;
        this.state.totalReps++;
        this.updateAverageRepDuration(exercise.id, repDuration);
        this.onRepCompleted(exercise);
      } else {
        this.state.isValidRep = false;
      }
    } else if (newPhase === 'rest') {
      // Reset rep tracking
      this.state.isValidRep = false;
    }

    this.state.lastPhase = newPhase;
  }

  /**
   * Update average rep duration for an exercise
   */
  private updateAverageRepDuration(exerciseId: string, duration: number) {
    const repCount = this.repCounts.get(exerciseId);
    if (repCount) {
      const totalReps = repCount.count;
      if (totalReps === 0) {
        repCount.averageRepDuration = duration;
      } else {
        // Calculate running average
        repCount.averageRepDuration =
          (repCount.averageRepDuration * (totalReps - 1) + duration) / totalReps;
      }
    }
  }

  /**
   * Called when a rep is completed
   */
  private onRepCompleted(exercise: Exercise) {
    // This can be extended to trigger haptic feedback, sounds, etc.
    console.log(`Rep completed for ${exercise.name}: ${this.state.currentReps}`);
  }

  /**
   * Start a new set
   */
  startNewSet() {
    this.state.currentSet++;
    this.state.currentReps = 0;
  }

  /**
   * Reset counter for a specific exercise
   */
  resetExercise(exerciseId: string) {
    this.repCounts.delete(exerciseId);
    if (this.getCurrentExerciseId() === exerciseId) {
      this.state = this.createInitialState();
    }
  }

  /**
   * Reset all counters
   */
  resetAll() {
    this.repCounts.clear();
    this.state = this.createInitialState();
  }

  /**
   * Get current rep count
   */
  getCurrentReps(): number {
    return this.state.currentReps;
  }

  /**
   * Get total reps for current session
   */
  getTotalReps(): number {
    return this.state.totalReps;
  }

  /**
   * Get current set number
   */
  getCurrentSet(): number {
    return this.state.currentSet;
  }

  /**
   * Get all rep counts
   */
  getAllRepCounts(): Map<string, RepCount> {
    return new Map(this.repCounts);
  }

  /**
   * Get rep count for specific exercise
   */
  getRepCount(exerciseId: string): RepCount | undefined {
    return this.repCounts.get(exerciseId);
  }

  /**
   * Get current exercise ID being tracked
   */
  private getCurrentExerciseId(): string | null {
    // Get the most recently updated exercise
    let latestExerciseId: string | null = null;
    let latestTime = 0;

    this.repCounts.forEach((count, id) => {
      if (count.lastRepTime > latestTime) {
        latestTime = count.lastRepTime;
        latestExerciseId = id;
      }
    });

    return latestExerciseId;
  }

  /**
   * Get current phase
   */
  getCurrentPhase(): 'up' | 'down' | 'rest' {
    return this.state.lastPhase;
  }

  /**
   * Check if currently in a valid rep
   */
  isInValidRep(): boolean {
    return this.state.isValidRep;
  }

  /**
   * Get rep statistics
   */
  getStatistics(exerciseId: string): {
    totalReps: number;
    averageDuration: number;
    setsCompleted: number;
    lastRepTime: number;
  } | null {
    const repCount = this.repCounts.get(exerciseId);
    if (!repCount) {
      return null;
    }

    return {
      totalReps: repCount.count,
      averageDuration: repCount.averageRepDuration,
      setsCompleted: this.state.currentSet,
      lastRepTime: repCount.lastRepTime,
    };
  }
}