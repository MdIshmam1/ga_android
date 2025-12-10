import { createMMKV } from 'react-native-mmkv';

const tutorialStorage = createMMKV({ id: 'tutorial' });

const TUTORIAL_COMPLETE_KEY = 'first_workout_tutorial_complete';
const TUTORIAL_CURRENT_STEP_KEY = 'tutorial_current_step';
const TUTORIAL_STARTED_KEY = 'tutorial_started';
const TUTORIAL_IN_PROGRESS_KEY = 'tutorial_in_progress';

export type TutorialStep = 
  | 'first_workout'
  | 'home_notifications'
  | 'home_achievements'
  | 'home_streak'
  | 'diary_tab'
  | 'friends_tab'
  | 'home_tab'
  | 'daily_challenges'
  | 'daily_challenge_setup'
  | 'complete';

class TutorialService {
  /**
   * Check if tutorial is complete
   */
  isTutorialComplete(): boolean {
    try {
      return tutorialStorage.getBoolean(TUTORIAL_COMPLETE_KEY) ?? false;
    } catch {
      return false;
    }
  }

  /**
   * Check if tutorial has been started
   */
  isTutorialStarted(): boolean {
    try {
      return tutorialStorage.getBoolean(TUTORIAL_STARTED_KEY) ?? false;
    } catch {
      return false;
    }
  }

  /**
   * Start the tutorial
   */
  startTutorial(): void {
    try {
      tutorialStorage.set(TUTORIAL_STARTED_KEY, true);
      tutorialStorage.set(TUTORIAL_COMPLETE_KEY, false);
      tutorialStorage.set(TUTORIAL_CURRENT_STEP_KEY, 'first_workout');
    } catch (error) {
      console.error('[TutorialService] Error starting tutorial:', error);
    }
  }

  /**
   * Get current tutorial step
   */
  getCurrentStep(): TutorialStep {
    try {
      const step = tutorialStorage.getString(TUTORIAL_CURRENT_STEP_KEY);
      return (step as TutorialStep) || 'first_workout';
    } catch {
      return 'first_workout';
    }
  }

  /**
   * Move to next tutorial step
   */
  nextStep(): TutorialStep | null {
    try {
      const current = this.getCurrentStep();
      const steps: TutorialStep[] = [
        'first_workout',
        'home_notifications',
        'home_achievements',
        'home_streak',
        'diary_tab',
        'friends_tab',
        'home_tab',
        'daily_challenges',
        'daily_challenge_setup',
        'complete',
      ];

      const currentIndex = steps.indexOf(current);
      if (currentIndex < steps.length - 1) {
        const nextStep = steps[currentIndex + 1];
        tutorialStorage.set(TUTORIAL_CURRENT_STEP_KEY, nextStep);
        return nextStep;
      }
      return null;
    } catch (error) {
      console.error('[TutorialService] Error moving to next step:', error);
      return null;
    }
  }

  /**
   * Complete a specific step
   */
  completeStep(stepId: TutorialStep): void {
    try {
      tutorialStorage.set(TUTORIAL_CURRENT_STEP_KEY, stepId);
    } catch (error) {
      console.error('[TutorialService] Error completing step:', error);
    }
  }

  /**
   * Complete the entire tutorial
   */
  completeTutorial(): void {
    try {
      tutorialStorage.set(TUTORIAL_COMPLETE_KEY, true);
      tutorialStorage.set(TUTORIAL_CURRENT_STEP_KEY, 'complete');
      this.clearInProgress();
    } catch (error) {
      console.error('[TutorialService] Error completing tutorial:', error);
    }
  }

  /**
   * Reset tutorial (if app is closed before completion)
   */
  resetTutorial(): void {
    try {
      // Use set instead of delete for reliability
      tutorialStorage.set(TUTORIAL_STARTED_KEY, false);
      tutorialStorage.set(TUTORIAL_CURRENT_STEP_KEY, 'first_workout');
      tutorialStorage.set(TUTORIAL_IN_PROGRESS_KEY, false);
      tutorialStorage.set(TUTORIAL_COMPLETE_KEY, false);
    } catch (error) {
      console.error('[TutorialService] Error resetting tutorial:', error);
    }
  }

  /**
   * Save tutorial progress (when user exits mid-tutorial)
   */
  saveProgress(stepId: TutorialStep): void {
    try {
      tutorialStorage.set(TUTORIAL_IN_PROGRESS_KEY, true);
      tutorialStorage.set(TUTORIAL_CURRENT_STEP_KEY, stepId);
      tutorialStorage.set(TUTORIAL_STARTED_KEY, true);
    } catch (error) {
      console.error('[TutorialService] Error saving progress:', error);
    }
  }

  /**
   * Check if tutorial is in progress (started but not completed)
   */
  isTutorialInProgress(): boolean {
    try {
      return tutorialStorage.getBoolean(TUTORIAL_IN_PROGRESS_KEY) ?? false;
    } catch {
      return false;
    }
  }

  /**
   * Clear in-progress flag (when tutorial is completed)
   */
  clearInProgress(): void {
    try {
      // Set to false instead of delete to avoid API issues
      // This is functionally equivalent for boolean flags
      tutorialStorage.set(TUTORIAL_IN_PROGRESS_KEY, false);
    } catch (error) {
      console.error('[TutorialService] Error clearing in-progress flag:', error);
    }
  }

  /**
   * Check if we're in tutorial mode
   */
  isInTutorialMode(): boolean {
    return this.isTutorialStarted() && !this.isTutorialComplete();
  }
}

export const tutorialService = new TutorialService();

