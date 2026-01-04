package com.workouttracker.mediapipe

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.ImageFormat
import android.graphics.Rect
import android.graphics.YuvImage
import android.media.Image
import com.facebook.react.bridge.*
import com.facebook.react.modules.core.DeviceEventManagerModule
import com.google.mediapipe.framework.image.BitmapImageBuilder
import com.google.mediapipe.framework.image.MPImage
import com.google.mediapipe.tasks.core.BaseOptions
import com.google.mediapipe.tasks.core.Delegate
import com.google.mediapipe.tasks.vision.core.RunningMode
import com.google.mediapipe.tasks.vision.poselandmarker.PoseLandmarker
import com.google.mediapipe.tasks.vision.poselandmarker.PoseLandmarkerResult
import kotlinx.coroutines.*
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileOutputStream
import java.nio.ByteBuffer

class RNMediaPipeModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    private var poseLandmarker: PoseLandmarker? = null
    private val coroutineScope = CoroutineScope(Dispatchers.Default + SupervisorJob())
    private var lastProcessedTime = 0L
    private val minTimeBetweenDetections = 33L // ~30 FPS
    private var landmarksCallback: ((WritableMap) -> Unit)? = null

    companion object {
        const val MODULE_NAME = "RNMediaPipe"
        const val MODEL_FILE = "pose_landmarker_full.task"
    }

    override fun getName(): String = MODULE_NAME

    init {
        setupMediaPipe()
    }

    private fun setupMediaPipe() {
        coroutineScope.launch {
            try {
                // Copy model from assets to internal storage
                val modelPath = copyModelToInternalStorage()

                val baseOptions = BaseOptions.builder()
                    .setModelAssetPath(modelPath)
                    .setDelegate(Delegate.CPU) // Use GPU if available for better performance
                    .build()

                val options = PoseLandmarker.PoseLandmarkerOptions.builder()
                    .setBaseOptions(baseOptions)
                    .setRunningMode(RunningMode.LIVE_STREAM)
                    .setNumPoses(1)
                    .setMinPoseDetectionConfidence(0.5f)
                    .setMinPosePresenceConfidence(0.5f)
                    .setMinTrackingConfidence(0.5f)
                    .setOutputSegmentationMasks(false)
                    .setResultListener { result, inputImage ->
                        onPoseLandmarkerResults(result, System.currentTimeMillis())
                    }
                    .setErrorListener { error ->
                        error.printStackTrace()
                    }
                    .build()

                poseLandmarker = PoseLandmarker.createFromOptions(reactContext, options)
            } catch (e: Exception) {
                e.printStackTrace()
            }
        }
    }

    private fun copyModelToInternalStorage(): String {
        val modelFile = File(reactContext.filesDir, MODEL_FILE)

        if (!modelFile.exists()) {
            reactContext.assets.open("models/$MODEL_FILE").use { input ->
                FileOutputStream(modelFile).use { output ->
                    input.copyTo(output)
                }
            }
        }

        return modelFile.absolutePath
    }

    @ReactMethod
    fun processFrame(
        imageData: ReadableMap,
        width: Int,
        height: Int,
        orientation: Int,
        promise: Promise
    ) {
        val currentTime = System.currentTimeMillis()

        // Throttle detection
        if (currentTime - lastProcessedTime < minTimeBetweenDetections) {
            promise.resolve(null)
            return
        }

        lastProcessedTime = currentTime

        coroutineScope.launch {
            try {
                val landmarker = poseLandmarker
                if (landmarker == null) {
                    withContext(Dispatchers.Main) {
                        promise.reject("E_NOT_INITIALIZED", "Pose landmarker not initialized")
                    }
                    return@launch
                }

                // Convert image data to Bitmap
                val bitmap = convertImageDataToBitmap(imageData, width, height)
                if (bitmap == null) {
                    withContext(Dispatchers.Main) {
                        promise.reject("E_CONVERSION_ERROR", "Failed to convert image data")
                    }
                    return@launch
                }

                // Create MPImage from Bitmap
                val mpImage = BitmapImageBuilder(bitmap).build()

                // Process the frame
                landmarker.detectAsync(mpImage, currentTime)

                withContext(Dispatchers.Main) {
                    promise.resolve(true)
                }
            } catch (e: Exception) {
                withContext(Dispatchers.Main) {
                    promise.reject("E_PROCESSING_ERROR", "Failed to process frame: ${e.message}", e)
                }
            }
        }
    }

    private fun convertImageDataToBitmap(
        imageData: ReadableMap,
        width: Int,
        height: Int
    ): Bitmap? {
        return try {
            // This is a simplified version - you'll need to implement proper
            // conversion based on your camera frame format
            // Typically you'd receive YUV data and convert it to RGB Bitmap

            // For now, returning null - implement based on your camera output
            null
        } catch (e: Exception) {
            e.printStackTrace()
            null
        }
    }

    private fun onPoseLandmarkerResults(result: PoseLandmarkerResult, timestamp: Long) {
        val landmarks = result.landmarks()
        val worldLandmarks = result.worldLandmarks()

        val eventData = Arguments.createMap()

        if (landmarks.isEmpty()) {
            eventData.putArray("landmarks", Arguments.createArray())
            eventData.putArray("worldLandmarks", Arguments.createArray())
            eventData.putDouble("timestamp", timestamp.toDouble())
            eventData.putBoolean("hasPose", false)
        } else {
            // Get the first pose
            val poseLandmarks = landmarks[0]
            val poseWorldLandmarks = if (worldLandmarks.isNotEmpty()) worldLandmarks[0] else emptyList()

            val landmarksArray = Arguments.createArray()
            poseLandmarks.forEach { landmark ->
                val landmarkMap = Arguments.createMap().apply {
                    putDouble("x", landmark.x().toDouble())
                    putDouble("y", landmark.y().toDouble())
                    putDouble("z", landmark.z().toDouble())
                    val visibility = landmark.visibility()
                    val presence = landmark.presence()
                    putDouble("visibility", if (visibility.isPresent) visibility.get().toDouble() else 0.0)
                    putDouble("presence", if (presence.isPresent) presence.get().toDouble() else 0.0)
                }
                landmarksArray.pushMap(landmarkMap)
            }

            val worldLandmarksArray = Arguments.createArray()
            poseWorldLandmarks.forEach { landmark ->
                val landmarkMap = Arguments.createMap().apply {
                    putDouble("x", landmark.x().toDouble())
                    putDouble("y", landmark.y().toDouble())
                    putDouble("z", landmark.z().toDouble())
                    val visibility = landmark.visibility()
                    val presence = landmark.presence()
                    putDouble("visibility", if (visibility.isPresent) visibility.get().toDouble() else 0.0)
                    putDouble("presence", if (presence.isPresent) presence.get().toDouble() else 0.0)
                }
                worldLandmarksArray.pushMap(landmarkMap)
            }

            eventData.putArray("landmarks", landmarksArray)
            eventData.putArray("worldLandmarks", worldLandmarksArray)
            eventData.putDouble("timestamp", timestamp.toDouble())
            eventData.putBoolean("hasPose", true)
        }

        sendEvent("onLandmarksDetected", eventData)
        
        // Also call callback if set (for camera view)
        landmarksCallback?.invoke(eventData)
    }
    
    /**
     * Set callback for landmarks detection (used by camera view)
     */
    fun setOnLandmarksDetectedCallback(callback: (WritableMap) -> Unit) {
        landmarksCallback = callback
    }

    /**
     * Process frame from Bitmap (called by camera view)
     */
    fun processFrameFromBitmap(
        bitmap: Bitmap,
        width: Int,
        height: Int,
        orientation: Int,
        callback: (Boolean) -> Unit
    ) {
        val currentTime = System.currentTimeMillis()

        // Throttle detection
        if (currentTime - lastProcessedTime < minTimeBetweenDetections) {
            callback(false)
            return
        }

        lastProcessedTime = currentTime

        coroutineScope.launch {
            try {
                val landmarker = poseLandmarker
                if (landmarker == null) {
                    withContext(Dispatchers.Main) {
                        callback(false)
                    }
                    return@launch
                }

                // Create MPImage from Bitmap
                val mpImage = BitmapImageBuilder(bitmap).build()

                // Process the frame
                landmarker.detectAsync(mpImage, currentTime)

                withContext(Dispatchers.Main) {
                    callback(true)
                }
            } catch (e: Exception) {
                e.printStackTrace()
                withContext(Dispatchers.Main) {
                    callback(false)
                }
            }
        }
    }


    private fun sendEvent(eventName: String, params: WritableMap?) {
        reactContext
            .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
            .emit(eventName, params)
    }

    override fun onCatalystInstanceDestroy() {
        super.onCatalystInstanceDestroy()
        coroutineScope.cancel()
        poseLandmarker?.close()
    }
}