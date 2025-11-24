/**
 * Exercise detector registry
 * Add new exercise detectors here
 */

import { Exercise } from '../../types/pose';
import { EXERCISES } from '../../utils/constants';
import { BaseExerciseDetector } from './BaseExerciseDetector';
import { SquatDetector } from './SquatDetector';
import { PushUpDetector } from './PushUpDetector';
import { PlankDetector } from './PlankDetector';
import { LungeDetector } from './LungeDetector';
import { JumpingJackDetector } from './JumpingJackDetector';

/**
 * Factory function to create exercise detectors
 */
export function createExerciseDetector(exercise: Exercise): BaseExerciseDetector | null {
  switch (exercise.id) {
    case 'squat':
      return new SquatDetector(exercise);
    case 'pushup':
      return new PushUpDetector(exercise);
    case 'plank':
      return new PlankDetector(exercise);
    case 'lunge':
      return new LungeDetector(exercise);
    case 'jumping_jack':
      return new JumpingJackDetector(exercise);
    default:
      return null;
  }
}

/**
 * Get all available exercise detectors
 */
export function getAllExerciseDetectors(): BaseExerciseDetector[] {
  return EXERCISES.map(exercise => createExerciseDetector(exercise))
    .filter((detector): detector is BaseExerciseDetector => detector !== null);
}

/**
 * Get detector for a specific exercise
 */
export function getExerciseDetector(exerciseId: string): BaseExerciseDetector | null {
  const exercise = EXERCISES.find(e => e.id === exerciseId);
  if (!exercise) {
    return null;
  }
  return createExerciseDetector(exercise);
}

