# Exercise Detection System

This directory contains the modular exercise detection system. Each exercise has its own detector class that extends `BaseExerciseDetector`.

## Architecture

The exercise detection system uses a plugin-based architecture:

1. **BaseExerciseDetector** - Abstract base class that all exercise detectors extend
2. **Exercise-specific detectors** - Individual detector classes (e.g., `SquatDetector`)
3. **ExerciseManager** - Orchestrates detection and rep counting across all exercises
4. **Registry** - `index.ts` manages the creation and registration of detectors

## Adding a New Exercise

To add a new exercise detector, follow these steps:

### 1. Create the Detector Class

Create a new file `[ExerciseName]Detector.ts` in this directory:

```typescript
import { Landmark, PoseLandmarkType } from '../../types/pose';
import { BaseExerciseDetector, ExerciseDetectionResult, ExercisePhase } from './BaseExerciseDetector';
import { getJointAngle } from '../../utils/poseUtils';

export class [ExerciseName]Detector extends BaseExerciseDetector {
  detect(landmarks: Landmark[]): ExerciseDetectionResult {
    // Check if required landmarks are visible
    if (!this.areRequiredLandmarksVisible(landmarks)) {
      return {
        detected: false,
        confidence: 0,
        phase: 'rest',
      };
    }

    // Your detection logic here
    // Calculate confidence (0-1)
    // Determine phase ('up', 'down', 'rest', 'transition')
    
    const confidence = this.calculateConfidence(landmarks);
    const phase = this.determinePhase(landmarks);
    const smoothedPhase = this.getSmoothedPhase(phase);

    return {
      detected: confidence >= 0.7, // Minimum confidence threshold
      confidence,
      phase: smoothedPhase,
      metadata: {
        // Any additional data you want to track
      },
    };
  }

  private calculateConfidence(landmarks: Landmark[]): number {
    // Return confidence score 0-1
    // Higher = more confident this exercise is being performed
    return 0;
  }

  private determinePhase(landmarks: Landmark[]): ExercisePhase {
    // Determine current phase based on body position
    // 'up' = starting/extended position
    // 'down' = bottom/contracted position
    // 'rest' = not in exercise position
    // 'transition' = moving between positions
    return 'rest';
  }
}
```

### 2. Register the Detector

Add your detector to `index.ts`:

```typescript
import { [ExerciseName]Detector } from './[ExerciseName]Detector';

export function createExerciseDetector(exercise: Exercise): BaseExerciseDetector | null {
  switch (exercise.id) {
    case 'squat':
      return new SquatDetector(exercise);
    case '[exercise_id]': // Add your exercise ID here
      return new [ExerciseName]Detector(exercise);
    default:
      return null;
  }
}
```

### 3. Add Exercise to Constants

Make sure your exercise is defined in `src/utils/constants.ts`:

```typescript
export const EXERCISES: Exercise[] = [
  // ... existing exercises
  {
    id: '[exercise_id]',
    name: '[Exercise Name]',
    category: 'strength' | 'cardio' | 'flexibility' | 'balance',
    targetMuscles: ['muscle1', 'muscle2'],
    keyPoints: [
      PoseLandmarkType.LEFT_SHOULDER,
      // ... other key landmarks needed for detection
    ],
  },
];
```

## Detection Guidelines

### Confidence Calculation

- **0.0 - 0.3**: Very unlikely this exercise is being performed
- **0.3 - 0.7**: Possibly performing this exercise, but uncertain
- **0.7 - 1.0**: Confident this exercise is being performed

### Phase Detection

Phases are used for rep counting:

- **'up'**: Starting/extended position (e.g., standing for squats)
- **'down'**: Bottom/contracted position (e.g., bottom of squat)
- **'rest'**: Not in exercise position
- **'transition'**: Moving between positions

### Rep Counting

Reps are counted automatically by the `ExerciseManager` based on phase transitions:
- **Up → Down → Up** = 1 rep

The manager handles:
- Phase smoothing (to reduce jitter)
- Rep duration validation
- Automatic rep counting

## Example: Squat Detector

The `SquatDetector` is a complete example that:

1. Checks if key landmarks (hips, knees, ankles) are visible
2. Calculates knee and hip angles
3. Determines phase based on joint angles:
   - Down: knee angle < 90°, hip angle < 120°
   - Up: knee angle > 150°
4. Calculates confidence based on:
   - Joint angles
   - Stance width (feet shoulder-width apart)
   - Body orientation (upright)

## Tips

1. **Use `getSmoothedPhase()`** to reduce jitter in phase detection
2. **Check landmark visibility** before using them
3. **Use `getJointAngle()`** utility for angle calculations
4. **Test with different body positions** and camera angles
5. **Adjust thresholds** based on real-world testing

## Testing

Test your detector by:

1. Running the app and performing the exercise
2. Checking the confidence score in the UI
3. Verifying rep counting works correctly
4. Testing edge cases (partial visibility, different angles, etc.)

