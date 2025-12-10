import { BackHandler, Alert, Platform } from 'react-native';
import { tutorialService } from '../services/TutorialService';

class AppExitHandler {
  private backHandler: (() => boolean) | null = null;

  /**
   * Enable back button handler for tutorial
   */
  enableTutorialExitHandler(onCreateProfile: () => void): void {
    if (Platform.OS === 'android') {
      this.backHandler = BackHandler.addEventListener('hardwareBackPress', () => {
        if (tutorialService.isInTutorialMode()) {
          this.showExitAlert(onCreateProfile);
          return true; // Prevent default back behavior
        }
        return false; // Allow default back behavior
      });
    }
  }

  /**
   * Disable back button handler
   */
  disableTutorialExitHandler(): void {
    if (this.backHandler) {
      this.backHandler.remove();
      this.backHandler = null;
    }
  }

  /**
   * Show alert when user tries to exit during tutorial
   */
  private showExitAlert(onCreateProfile: () => void): void {
    Alert.alert(
      'Create Profile to Save Progress',
      'Create a profile to save your progress and unlock all features. You can continue the tutorial after creating your profile.',
      [
        {
          text: 'Continue Tutorial',
          style: 'cancel',
          onPress: () => {},
        },
        {
          text: 'Create Profile',
          style: 'default',
          onPress: onCreateProfile,
        },
      ],
      { cancelable: false }
    );
  }
}

export const appExitHandler = new AppExitHandler();

