package com.workouttracker.mediapipe

import com.facebook.react.bridge.ReactContext
import com.facebook.react.bridge.WritableMap
import com.facebook.react.uimanager.SimpleViewManager
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.annotations.ReactProp
import com.facebook.react.uimanager.events.RCTEventEmitter
import com.facebook.react.bridge.Arguments

class RNCameraViewManager : SimpleViewManager<RNCameraView>() {
    companion object {
        const val REACT_CLASS = "RNCameraView"
        
        const val COMMAND_START_CAMERA = 1
        const val COMMAND_STOP_CAMERA = 2
        const val COMMAND_FLIP_CAMERA = 3
        const val COMMAND_START_RECORDING = 4
        const val COMMAND_STOP_RECORDING = 5
    }

    override fun getName(): String = REACT_CLASS

    override fun createViewInstance(reactContext: ThemedReactContext): RNCameraView {
        val view = RNCameraView(reactContext)
        
        // Get MediaPipe module from React Native
        val mediaPipeModule = reactContext
            .getNativeModule(RNMediaPipeModule::class.java)
        
        if (mediaPipeModule != null) {
            view.setMediaPipeModule(mediaPipeModule)
        }
        
        // Set up event callbacks
        view.setOnFrameProcessed { success ->
            val event = Arguments.createMap().apply {
                putBoolean("success", success)
            }
            reactContext
                .getJSModule(RCTEventEmitter::class.java)
                .receiveEvent(view.id, "onFrameProcessed", event)
        }
        
        view.setOnLandmarksDetected { landmarksData ->
            reactContext
                .getJSModule(RCTEventEmitter::class.java)
                .receiveEvent(view.id, "onLandmarksDetected", landmarksData)
        }
        
        return view
    }

    override fun receiveCommand(root: RNCameraView, commandId: Int, args: com.facebook.react.bridge.ReadableArray?) {
        when (commandId) {
            COMMAND_START_CAMERA -> root.startCamera()
            COMMAND_STOP_CAMERA -> root.stopCamera()
            COMMAND_FLIP_CAMERA -> root.flipCamera()
            COMMAND_START_RECORDING -> root.startRecording()
            COMMAND_STOP_RECORDING -> root.stopRecording()
        }
    }

    override fun getCommandsMap(): Map<String, Int> {
        return mapOf(
            "startCamera" to COMMAND_START_CAMERA,
            "stopCamera" to COMMAND_STOP_CAMERA,
            "flipCamera" to COMMAND_FLIP_CAMERA,
            "startRecording" to COMMAND_START_RECORDING,
            "stopRecording" to COMMAND_STOP_RECORDING
        )
    }
    
    override fun getExportedCustomDirectEventTypeConstants(): Map<String, Any> {
        return mapOf(
            "onFrameProcessed" to mapOf("registrationName" to "onFrameProcessed"),
            "onLandmarksDetected" to mapOf("registrationName" to "onLandmarksDetected"),
            "onOrientationChanged" to mapOf("registrationName" to "onOrientationChanged")
        )
    }
}