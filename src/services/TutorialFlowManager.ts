import { Dimensions } from 'react-native';
import { tutorialService, TutorialStep } from './TutorialService';

const { width, height } = Dimensions.get('window');

class TutorialFlowManager {
  /**
   * Get the current tutorial step
   */
  getCurrentStep(): TutorialStep {
    return tutorialService.getCurrentStep();
  }

  /**
   * Move to the next step
   */
  nextStep(): TutorialStep | null {
    return tutorialService.nextStep();
  }

  /**
   * Complete a specific step
   */
  completeStep(stepId: TutorialStep): void {
    tutorialService.completeStep(stepId);
  }

  /**
   * Check if we're in tutorial mode
   */
  isInTutorialMode(): boolean {
    return tutorialService.isInTutorialMode();
  }

  /**
   * Complete the entire tutorial
   */
  completeTutorial(): void {
    tutorialService.completeTutorial();
  }

  /**
   * Get step-specific configuration
   */
  getStepConfig(step: TutorialStep) {
    const configs: Record<TutorialStep, any> = {
      first_workout: {
        screen: 'FirstWorkoutTutorial',
        message: 'Complete your first workout!',
      },
      home_notifications: {
        screen: 'Home',
        targetElement: 'notification',
        message: 'Notifications are stored here. You\'ll see updates about your progress, achievements, and challenges.',
        markerPosition: { x: width - 50, y: 60 },
      },
      home_achievements: {
        screen: 'Home',
        message: 'Check out your achievements!',
      },
      home_streak: {
        screen: 'Home',
        targetElement: 'streak',
        message: 'This is your winning streak! Complete daily challenges to keep it growing.',
        markerPosition: { x: width / 2, y: height * 0.3 },
      },
      diary_tab: {
        screen: 'Diary',
        targetElement: 'diary_tab',
        message: 'Your workouts are stored here. Tap to see your workout history.',
      },
      friends_tab: {
        screen: 'Friends',
        targetElement: 'friends_tab',
        message: 'You can set up friend challenges here. Challenge your friends to stay motivated!',
      },
      home_tab: {
        screen: 'Home',
        targetElement: 'home_tab',
        message: 'Return to the home screen.',
      },
      daily_challenges: {
        screen: 'Home',
        targetElement: 'daily_challenges',
        message: 'Set up your daily challenge!',
        markerPosition: { x: width / 2, y: height * 0.5 },
      },
      daily_challenge_setup: {
        screen: 'DailyChallenge',
        message: 'This is the key component of the app. It\'s you vs. yourself. Set a realistic daily goal that you will do daily.',
      },
      complete: {
        screen: 'Home',
        message: 'Tutorial complete!',
      },
    };

    return configs[step] || {};
  }
}

export const tutorialFlowManager = new TutorialFlowManager();

