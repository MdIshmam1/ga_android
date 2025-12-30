import Sound from 'react-native-sound';
import { Platform, Vibration } from 'react-native';
import Tts from 'react-native-tts';

// Enable playback in silence mode (iOS) with options
if (Platform.OS === 'ios') {
  Sound.setCategory('Playback', true); // Second parameter: mixWithOthers = true
} else {
  Sound.setCategory('Playback');
}

class SoundService {
  private victorySound: Sound | null = null;
  private victorySoundLoaded: boolean = false;
  private isInitialized: boolean = false;

  /**
   * Initialize and load victory sound
   */
  async initialize(): Promise<void> {
    // Don't re-initialize if already done
    if (this.isInitialized) {
      console.log('[SoundService] Already initialized');
      return;
    }
    
    return new Promise((resolve) => {
      try {
        console.log('[SoundService] Initializing...');
        
        // Load victory sound
        const victoryPath = Platform.OS === 'ios'
          ? 'victory.mp3'   // iOS: in main bundle
          : 'victory';      // Android: in res/raw/ (use underscore, no extension)
        
        console.log('[SoundService] Loading victory sound from:', victoryPath);
        
        this.victorySound = new Sound(victoryPath, Sound.MAIN_BUNDLE, (error) => {
          if (error) {
            console.error('[SoundService] Error loading victory sound:', error);
            console.warn('[SoundService] Will use TTS fallback for victory celebration.');
            this.victorySoundLoaded = false;
          } else {
            console.log('[SoundService] Victory sound loaded successfully');
            this.victorySoundLoaded = true;
          }
          this.isInitialized = true;
          // Resolve after sound loading attempt (don't block on errors)
          resolve();
        });
      } catch (error) {
        console.error('[SoundService] Error initializing sound:', error);
        this.victorySoundLoaded = false;
        this.isInitialized = true;
        // Don't reject - allow app to continue without sound
        resolve();
      }
    });
  }

  /**
   * Play the victory sound, with TTS and vibration fallback
   */
  async playVictorySound(): Promise<void> {
    console.log('[SoundService] playVictorySound called');
    
    // Always vibrate as tactile feedback
    try {
      Vibration.vibrate([0, 200, 100, 200]); // Pattern: wait 0ms, vibrate 200ms, wait 100ms, vibrate 200ms
    } catch (e) {
      console.warn('[SoundService] Vibration failed:', e);
    }
    
    if (!this.isInitialized) {
      console.warn('[SoundService] Not initialized, attempting to initialize...');
      try {
        await this.initialize();
      } catch (error) {
        console.error('[SoundService] Failed to initialize sound:', error);
        // Fall back to TTS
        this.playTTSFallback();
        return;
      }
    }

    if (!this.victorySound || !this.victorySoundLoaded) {
      console.warn('[SoundService] Victory sound not available, using TTS fallback');
      this.playTTSFallback();
      return;
    }

    console.log('[SoundService] Playing victory sound...');
    this.victorySound.play((success) => {
      if (success) {
        console.log('[SoundService] Victory sound played successfully');
      } else {
        console.error('[SoundService] Failed to play victory sound, using TTS fallback');
        this.playTTSFallback();
      }
    });
  }

  /**
   * Play TTS fallback when sound file is unavailable
   */
  private playTTSFallback(): void {
    try {
      console.log('[SoundService] Playing TTS fallback celebration');
      Tts.speak('Workout complete!').catch(e => console.error('[SoundService] TTS fallback error:', e));
    } catch (error) {
      console.error('[SoundService] TTS fallback error:', error);
    }
  }

  /**
   * Release sound resources
   */
  release(): void {
    console.log('[SoundService] Releasing resources');
    if (this.victorySound) {
      this.victorySound.release();
      this.victorySound = null;
    }
    this.victorySoundLoaded = false;
    this.isInitialized = false;
  }
}

export const soundService = new SoundService();

