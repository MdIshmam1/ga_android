# Splash Screen Logo Setup

The splash screen has been configured to display the Gym Army logo. You need to add the logo image files to complete the setup.

## iOS Logo Files

Place the **transparent white** version of the Gym Army logo in the following location:

```
ios/WorkoutTracker/Images.xcassets/GymArmyLogo.imageset/
```

Required files:
- `gym-army-logo-white.png` (1x - standard resolution)
- `gym-army-logo-white@2x.png` (2x - Retina)
- `gym-army-logo-white@3x.png` (3x - Retina HD)

**Note:** If you have a single high-resolution image, you can use it for all three scales. The image set is configured to automatically scale.

## Android Logo Files

Place the **transparent black** version of the Gym Army logo in the following location:

```
android/app/src/main/res/drawable/
```

Required file:
- `gym_army_logo.png`

**Note:** Android will automatically scale the image based on device density. A high-resolution image (e.g., 200-300px wide) is recommended.

## Logo Specifications

- **iOS:** Use transparent white logo (for black background)
- **Android:** Use transparent black logo (for black background)
- Maintain aspect ratio
- Recommended size: 200-300px width for optimal display

## After Adding Logo Files

1. **iOS:** Rebuild the app in Xcode or run `cd ios && pod install && cd .. && npm run ios`
2. **Android:** Rebuild the app with `npm run android`

The splash screen will automatically display the logo at the bottom center, maintaining the same relative positioning as the previous "Powered by React Native" text.

