# Fog Horn Sound Setup

## File Location

You need to provide your own fog horn sound file. Place it in the following location:

**iOS:**
- Add `fog-horn.mp3` to `ios/WorkoutTracker/` directory
- Then add it to Xcode project:
  1. Open Xcode
  2. Right-click on `WorkoutTracker` folder in the project navigator
  3. Select "Add Files to WorkoutTracker..."
  4. Select `fog-horn.mp3`
  5. Make sure "Copy items if needed" is checked
  6. Make sure "Add to targets: WorkoutTracker" is checked

**Android:**
- Create directory: `android/app/src/main/res/raw/` (if it doesn't exist)
- Place `fog-horn.mp3` in `android/app/src/main/res/raw/`
- **Important:** Rename the file to `fog_horn.mp3` (use underscore instead of hyphen) because Android resource names cannot contain hyphens

## File Requirements

- Format: `.mp3` (recommended) or `.wav`
- Keep file size reasonable (< 1MB recommended)
- Duration: 1-3 seconds is ideal

## Testing

After adding the file, rebuild the app:
- iOS: `npm run ios` or rebuild in Xcode
- Android: `npm run android` or rebuild in Android Studio

The sound will play automatically when 5 squats are completed during the tutorial.

