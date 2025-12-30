import Tts from 'react-native-tts';
import { Platform } from 'react-native';
import { createMMKV } from 'react-native-mmkv';

const voiceStorage = createMMKV({ id: 'voice_settings' });
const VOICE_ENABLED_KEY = 'voice_enabled';

class VoiceService {
  private isInitialized = false;
  private lastSpokenRep: number = -1;
  private ttsListeners: Array<{ remove: () => void }> = [];

  /**
   * Initialize the text-to-speech service
   */
  async initialize(): Promise<void> {
    if (this.isInitialized) return;

    try {
      // Override silent mode for iOS - allow TTS to play even when silent switch is on
      if (Platform.OS === 'ios') {
        try {
          await Tts.setIgnoreSilentSwitch('ignore');
          console.log('[VoiceService] Set to ignore silent switch');
        } catch (error) {
          console.warn('[VoiceService] Could not set ignore silent switch:', error);
        }
      }

      // Set default language
      await Tts.setDefaultLanguage('en-US');
      
      // Set default rate (speech speed)
      await Tts.setDefaultRate(0.5);
      
      // Set default pitch
      await Tts.setDefaultPitch(1.0);

      // Set default voice (platform-specific)
      if (Platform.OS === 'ios') {
        try {
          // iOS uses system voices
          const voices = await Tts.voices();
          if (voices && Array.isArray(voices)) {
            const englishVoice = voices.find(
              (v: any) => v.language && v.language.startsWith('en') && !v.notInstalled
            );
            if (englishVoice && englishVoice.id) {
              await Tts.setDefaultVoice(englishVoice.id);
              console.log('[VoiceService] Set iOS voice:', englishVoice.id);
            }
          }
        } catch (voiceError) {
          console.warn('[VoiceService] Could not set iOS voice, using default:', voiceError);
          // Continue with default voice - this is not critical
        }
      }

      // Register TTS event listeners to suppress warnings
      this.registerTTSListeners();

      // Pre-warm the TTS engine by speaking a silent utterance
      // This establishes the IPCAUClient audio server connection
      // so the first real speak doesn't cause a freeze
      try {
        await Tts.getInitStatus();
        // Actually speak to establish audio connection
        // A single space is silent but triggers full initialization
        await Tts.speak(' ');
        console.log('[VoiceService] TTS audio connection pre-warmed');
      } catch (e) {
        console.warn('[VoiceService] TTS pre-warm failed:', e);
        // Continue anyway - TTS may still work
      }

      this.isInitialized = true;
      console.log('[VoiceService] Initialized successfully');
    } catch (error) {
      console.error('[VoiceService] Error initializing:', error);
    }
  }

  /**
   * Register TTS event listeners to prevent console warnings
   */
  private registerTTSListeners(): void {
    try {
      // Remove existing listeners if any
      this.removeTTSListeners();

      // Register listeners for all TTS events
      // Note: addEventListener may return null/undefined, so we check before storing
      try {
        const onStart = Tts.addEventListener('tts-start', () => {});
        if (onStart && typeof onStart.remove === 'function') {
          this.ttsListeners.push(onStart);
        }
      } catch (e) {
        // Ignore individual listener errors
      }

      try {
        const onProgress = Tts.addEventListener('tts-progress', () => {});
        if (onProgress && typeof onProgress.remove === 'function') {
          this.ttsListeners.push(onProgress);
        }
      } catch (e) {
        // Ignore individual listener errors
      }

      try {
        const onFinish = Tts.addEventListener('tts-finish', () => {});
        if (onFinish && typeof onFinish.remove === 'function') {
          this.ttsListeners.push(onFinish);
        }
      } catch (e) {
        // Ignore individual listener errors
      }

      try {
        const onCancel = Tts.addEventListener('tts-cancel', () => {});
        if (onCancel && typeof onCancel.remove === 'function') {
          this.ttsListeners.push(onCancel);
        }
      } catch (e) {
        // Ignore individual listener errors
      }
    } catch (error) {
      console.error('[VoiceService] Error registering TTS listeners:', error);
    }
  }

  /**
   * Remove TTS event listeners
   */
  private removeTTSListeners(): void {
    this.ttsListeners.forEach(listener => {
      try {
        listener.remove();
      } catch (error) {
        // Ignore errors during cleanup
      }
    });
    this.ttsListeners = [];
  }

  /**
   * Check if voice is enabled
   */
  isVoiceEnabled(): boolean {
    try {
      return voiceStorage.getBoolean(VOICE_ENABLED_KEY) ?? true; // Default to enabled
    } catch {
      return true;
    }
  }

  /**
   * Enable or disable voice
   */
  setVoiceEnabled(enabled: boolean): void {
    try {
      voiceStorage.set(VOICE_ENABLED_KEY, enabled);
    } catch (error) {
      console.error('[VoiceService] Error setting voice enabled:', error);
    }
  }

  /**
   * Speak a rep count (only the number, not the exercise name)
   * Fire-and-forget - audio system is pre-warmed during initialize()
   */
  speakRepCount(count: number, exerciseName?: string): void {
    if (!this.isVoiceEnabled() || count === this.lastSpokenRep) {
      return;
    }

    this.lastSpokenRep = count;
    const text = `${count}`;
    console.log('[VoiceService] Speaking rep count:', text);
    
    // Simple fire-and-forget - audio system already pre-warmed during initialize()
    Tts.speak(text).catch(e => console.error('[VoiceService] Speak error:', e));
  }

  /**
   * Speak a custom message
   * Fire-and-forget - audio system is pre-warmed during initialize()
   */
  speak(message: string): void {
    if (!this.isVoiceEnabled()) {
      return;
    }

    console.log('[VoiceService] Speaking message:', message);
    
    // Simple fire-and-forget - audio system already pre-warmed during initialize()
    Tts.speak(message).catch(e => console.error('[VoiceService] Speak error:', e));
  }

  /**
   * Stop any current speech
   */
  async stop(): Promise<void> {
    try {
      await Tts.stop();
    } catch (error) {
      console.error('[VoiceService] Error stopping speech:', error);
    }
  }

  /**
   * Reset the last spoken rep (useful when starting a new set)
   */
  resetLastSpokenRep(): void {
    this.lastSpokenRep = -1;
  }
}

export const voiceService = new VoiceService();

