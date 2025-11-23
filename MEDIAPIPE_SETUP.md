# MediaPipe Model Setup Guide

## ✅ Models Installed

The following MediaPipe pose landmarker models have been installed:

1. **pose_landmarker_full.task** (9.2 MB) - Recommended
   - Location iOS: `ios/Models/pose_landmarker_full.task`
   - Location Android: `android/app/src/main/assets/models/pose_landmarker_full.task`
   - Performance: 20-30 fps
   - Accuracy: Very Good

2. **pose_landmarker_lite.task** (5.5 MB) - Optional
   - Location iOS: `ios/Models/pose_landmarker_lite.task`
   - Location Android: `android/app/src/main/assets/models/pose_landmarker_lite.task`
   - Performance: 30+ fps
   - Accuracy: Good

## iOS Setup (Important!)

To include the models in your iOS build, you need to add them to your Xcode project:

1. Open `ios/WorkoutTracker.xcworkspace` in Xcode
2. Right-click on the `WorkoutTracker` folder in the project navigator
3. Select "Add Files to WorkoutTracker..."
4. Navigate to `ios/Models/` folder
5. Select both `.task` files:
   - `pose_landmarker_full.task`
   - `pose_landmarker_lite.task`
6. Make sure these options are checked:
   - ✅ Copy items if needed
   - ✅ Add to target: WorkoutTracker
7. Click "Add"

## Android Setup

The models are already in the correct location for Android:
- Path: `android/app/src/main/assets/models/`
- The Android build system will automatically include files from the assets folder

## Switching Between Models

To switch between models, update the model filename in:

### iOS: `ios/RNMediaPipe.swift`
```swift
let modelPath = Bundle.main.path(forResource: "pose_landmarker_full", ofType: "task")
// Change to "pose_landmarker_lite" for faster performance
```

### Android: `RNMediaPipeModule.kt`
```kotlin
const val MODEL_FILE = "pose_landmarker_full.task"
// Change to "pose_landmarker_lite.task" for faster performance
```

## Model Comparison

| Model | Size | FPS | Accuracy | Use Case |
|-------|------|-----|----------|----------|
| Lite | 5.5 MB | 30+ | Good | Real-time tracking, lower-end devices |
| Full | 9.2 MB | 20-30 | Very Good | Balanced performance (Recommended) |
| Heavy | ~25 MB | 10-20 | Excellent | Detailed form analysis |

## Troubleshooting

### iOS: "Model file not found"
- Make sure you've added the model files to Xcode project (see iOS Setup above)
- Verify the files are included in "Copy Bundle Resources" build phase

### Android: "Failed to load model"
- Check that files exist in `android/app/src/main/assets/models/`
- Clean and rebuild: `cd android && ./gradlew clean && cd .. && npx react-native run-android`

## Model Source

Models downloaded from official Google MediaPipe repository:
- https://developers.google.com/mediapipe/solutions/vision/pose_landmarker#models

## Next Steps

1. Complete iOS Xcode setup (add model files to project)
2. Resolve iOS pod dependencies:
   ```bash
   cd ios
   pod deintegrate
   pod install
   ```
3. Run the app:
   ```bash
   npm run ios  # or npm run android
   ```