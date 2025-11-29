/**
 * Exercise detector registry
 * Add new exercise detectors here
 */

import { Exercise } from '../../types/pose';
import { EXERCISES } from '../../utils/constants';
import { BaseExerciseDetector } from './BaseExerciseDetector';
import { SquatDetector } from './SquatDetector';
import { PushUpDetector } from './PushUpDetector';

/**
 * Factory function to create exercise detectors
 */
export function createExerciseDetector(exercise: Exercise): BaseExerciseDetector | null {
  switch (exercise.id) {
    case 'squat':
      return new SquatDetector(exercise);
    case 'pushup':
      return new PushUpDetector(exercise);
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

