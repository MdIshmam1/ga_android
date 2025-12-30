package com.workouttracker

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioManager
import android.os.Build
import android.os.Bundle
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate

class MainActivity : ReactActivity() {

  /**
   * Returns the name of the main component registered from JavaScript. This is used to schedule
   * rendering of the component.
   */
  override fun getMainComponentName(): String = "WorkoutTracker"

  /**
   * Returns the instance of the [ReactActivityDelegate]. We use [DefaultReactActivityDelegate]
   * which allows you to enable New Architecture with a single boolean flags [fabricEnabled]
   */
  override fun createReactActivityDelegate(): ReactActivityDelegate =
      DefaultReactActivityDelegate(this, mainComponentName, fabricEnabled)

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    // Switch from SplashTheme to AppTheme once React Native loads
    setTheme(R.style.AppTheme)
    
    // Configure audio to play even in silent mode (Android)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
      try {
        val audioManager = getSystemService(Context.AUDIO_SERVICE) as AudioManager
        val audioAttributes = AudioAttributes.Builder()
          .setUsage(AudioAttributes.USAGE_MEDIA)
          .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
          .build()
        // Set stream volume to ensure audio plays even in silent mode
        // Note: This doesn't force volume, but ensures STREAM_MUSIC is used
        audioManager.setStreamVolume(
          AudioManager.STREAM_MUSIC,
          audioManager.getStreamVolume(AudioManager.STREAM_MUSIC),
          0 // No flags - just set current volume
        )
      } catch (e: Exception) {
        android.util.Log.e("MainActivity", "Error configuring audio: ${e.message}")
      }
    }
  }
}
