package com.workouttracker.mediapipe

import android.content.Context
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.ImageFormat
import android.graphics.Matrix
import android.graphics.SurfaceTexture
import android.hardware.camera2.*
import android.hardware.camera2.params.StreamConfigurationMap
import android.media.Image
import android.media.ImageReader
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.util.Log
import android.util.Size
import android.view.Surface
import android.view.TextureView
import android.view.TextureView.SurfaceTextureListener
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.WritableMap
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.events.RCTEventEmitter
import kotlinx.coroutines.*
import java.util.*
import java.util.concurrent.Semaphore
import java.util.concurrent.TimeUnit

class RNCameraView(context: Context) : TextureView(context), SurfaceTextureListener {
    private val TAG = "RNCameraView"
    
    private var cameraManager: CameraManager? = null
    private var cameraDevice: CameraDevice? = null
    private var captureSession: CameraCaptureSession? = null
    private var previewSize: Size? = null
    private var imageReader: ImageReader? = null
    private var backgroundThread: HandlerThread? = null
    private var backgroundHandler: Handler? = null
    
    private var isProcessingFrame = false
    private var currentCameraId: String? = null
    private var facingFront = true
    
    // MediaPipe integration
    private var mediaPipeModule: RNMediaPipeModule? = null
    private var reactContext: ThemedReactContext? = null
    
    // Callbacks
    private var onFrameProcessedCallback: ((Boolean) -> Unit)? = null
    private var onLandmarksDetectedCallback: ((WritableMap) -> Unit)? = null
    
    private val cameraOpenCloseLock = Semaphore(1)
    
    init {
        surfaceTextureListener = this
        cameraManager = context.getSystemService(Context.CAMERA_SERVICE) as CameraManager
        if (context is ThemedReactContext) {
            reactContext = context
        }
        startBackgroundThread()
    }
    
    fun setMediaPipeModule(module: RNMediaPipeModule) {
        mediaPipeModule = module
        // Set up MediaPipe callback to forward landmarks to camera view
        module.setOnLandmarksDetectedCallback { landmarksData ->
            onLandmarksDetectedCallback?.invoke(landmarksData)
        }
    }
    
    fun setOnFrameProcessed(callback: (Boolean) -> Unit) {
        onFrameProcessedCallback = callback
    }
    
    fun setOnLandmarksDetected(callback: (WritableMap) -> Unit) {
        onLandmarksDetectedCallback = callback
    }
    
    private fun startBackgroundThread() {
        backgroundThread = HandlerThread("CameraBackground").also { it.start() }
        backgroundHandler = Handler(backgroundThread?.looper!!)
    }
    
    private fun stopBackgroundThread() {
        backgroundThread?.quitSafely()
        try {
            backgroundThread?.join()
            backgroundThread = null
            backgroundHandler = null
        } catch (e: InterruptedException) {
            Log.e(TAG, "Error stopping background thread", e)
        }
    }
    
    override fun onSurfaceTextureAvailable(surface: SurfaceTexture, width: Int, height: Int) {
        if (checkCameraPermission()) {
            openCamera(width, height)
        } else {
            Log.w(TAG, "Camera permission not granted")
        }
    }
    
    private fun checkCameraPermission(): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            reactContext?.let {
                it.checkSelfPermission(android.Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED
            } ?: false
        } else {
            true // Permission granted at install time for older Android versions
        }
    }
    
    override fun onSurfaceTextureSizeChanged(surface: SurfaceTexture, width: Int, height: Int) {
        // Handle size changes if needed
    }
    
    override fun onSurfaceTextureDestroyed(surface: SurfaceTexture): Boolean {
        closeCamera()
        return true
    }
    
    override fun onSurfaceTextureUpdated(surface: SurfaceTexture) {
        // Not used
    }
    
    private fun openCamera(width: Int, height: Int) {
        if (cameraManager == null) {
            Log.e(TAG, "Camera manager is null")
            return
        }
        
        try {
            if (!cameraOpenCloseLock.tryAcquire(2500, TimeUnit.MILLISECONDS)) {
                throw RuntimeException("Time out waiting to lock camera opening.")
            }
            
            // Find camera based on facingFront flag
            val cameraIds = cameraManager!!.cameraIdList
            val desiredFacing = if (facingFront) {
                CameraCharacteristics.LENS_FACING_FRONT
            } else {
                CameraCharacteristics.LENS_FACING_BACK
            }
            
            currentCameraId = cameraIds.find { id ->
                val characteristics = cameraManager!!.getCameraCharacteristics(id)
                characteristics.get(CameraCharacteristics.LENS_FACING) == desiredFacing
            } ?: cameraIds[0]
            
            val characteristics = cameraManager!!.getCameraCharacteristics(currentCameraId!!)
            val map = characteristics.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP)
                ?: return
            
            // Choose preview size (1280x720 for MediaPipe)
            previewSize = chooseOptimalSize(
                map.getOutputSizes(SurfaceTexture::class.java),
                width,
                height,
                Size(1280, 720)
            )
            
            // Setup ImageReader for frame processing
            imageReader = ImageReader.newInstance(
                previewSize!!.width,
                previewSize!!.height,
                ImageFormat.YUV_420_888,
                2
            ).apply {
                setOnImageAvailableListener(imageListener, backgroundHandler)
            }
            
            // Open camera
            cameraManager!!.openCamera(
                currentCameraId!!,
                stateCallback,
                backgroundHandler
            )
        } catch (e: Exception) {
            Log.e(TAG, "Error opening camera", e)
            cameraOpenCloseLock.release()
        }
    }
    
    private fun closeCamera() {
        try {
            cameraOpenCloseLock.acquire()
            
            captureSession?.close()
            captureSession = null
            
            cameraDevice?.close()
            cameraDevice = null
            
            imageReader?.close()
            imageReader = null
            
        } catch (e: Exception) {
            Log.e(TAG, "Error closing camera", e)
        } finally {
            cameraOpenCloseLock.release()
        }
    }
    
    private val stateCallback = object : CameraDevice.StateCallback() {
        override fun onOpened(camera: CameraDevice) {
            cameraOpenCloseLock.release()
            cameraDevice = camera
            createCameraPreviewSession()
        }
        
        override fun onDisconnected(camera: CameraDevice) {
            cameraOpenCloseLock.release()
            camera.close()
            cameraDevice = null
        }
        
        override fun onError(camera: CameraDevice, error: Int) {
            cameraOpenCloseLock.release()
            camera.close()
            cameraDevice = null
            Log.e(TAG, "Camera error: $error")
        }
    }
    
    private fun createCameraPreviewSession() {
        try {
            val surfaceTexture = surfaceTexture
            surfaceTexture?.setDefaultBufferSize(previewSize!!.width, previewSize!!.height)
            val surface = Surface(surfaceTexture)
            
            val previewRequestBuilder = cameraDevice!!.createCaptureRequest(CameraDevice.TEMPLATE_PREVIEW)
            previewRequestBuilder.addTarget(surface)
            previewRequestBuilder.addTarget(imageReader!!.surface)
            
            cameraDevice!!.createCaptureSession(
                listOf(surface, imageReader!!.surface),
                object : CameraCaptureSession.StateCallback() {
                    override fun onConfigured(session: CameraCaptureSession) {
                        if (cameraDevice == null) return
                        
                        captureSession = session
                        try {
                            previewRequestBuilder.set(
                                CaptureRequest.CONTROL_AF_MODE,
                                CaptureRequest.CONTROL_AF_MODE_CONTINUOUS_PICTURE
                            )
                            previewRequestBuilder.set(
                                CaptureRequest.CONTROL_AE_MODE,
                                CaptureRequest.CONTROL_AE_MODE_ON
                            )
                            
                            val previewRequest = previewRequestBuilder.build()
                            captureSession!!.setRepeatingRequest(
                                previewRequest,
                                null,
                                backgroundHandler
                            )
                        } catch (e: Exception) {
                            Log.e(TAG, "Error creating preview session", e)
                        }
                    }
                    
                    override fun onConfigureFailed(session: CameraCaptureSession) {
                        Log.e(TAG, "Camera preview session configuration failed")
                    }
                },
                backgroundHandler
            )
        } catch (e: Exception) {
            Log.e(TAG, "Error creating camera preview session", e)
        }
    }
    
    private val imageListener = ImageReader.OnImageAvailableListener { reader ->
        if (isProcessingFrame) return@OnImageAvailableListener
        
        val image = reader.acquireLatestImage() ?: return@OnImageAvailableListener
        isProcessingFrame = true
        
        // Process image in background
        CoroutineScope(Dispatchers.Default).launch {
            try {
                processImage(image)
            } catch (e: Exception) {
                Log.e(TAG, "Error processing image", e)
            } finally {
                image.close()
                isProcessingFrame = false
            }
        }
    }
    
    private suspend fun processImage(image: Image) {
        try {
            // Convert Image to Bitmap for MediaPipe
            val bitmap = imageToBitmap(image)
            if (bitmap == null) {
                withContext(Dispatchers.Main) {
                    onFrameProcessedCallback?.invoke(false)
                }
                return
            }
            
            // Process with MediaPipe
            mediaPipeModule?.processFrameFromBitmap(
                bitmap,
                image.width,
                image.height,
                0 // orientation - can be enhanced later
            ) { success ->
                onFrameProcessedCallback?.invoke(success)
            }
        } catch (e: Exception) {
            Log.e(TAG, "Error processing frame", e)
            withContext(Dispatchers.Main) {
                onFrameProcessedCallback?.invoke(false)
            }
        }
    }
    
    private fun imageToBitmap(image: Image): Bitmap? {
        return try {
            val yBuffer = image.planes[0].buffer
            val uBuffer = image.planes[1].buffer
            val vBuffer = image.planes[2].buffer
            
            val ySize = yBuffer.remaining()
            val uSize = uBuffer.remaining()
            val vSize = vBuffer.remaining()
            
            val nv21 = ByteArray(ySize + uSize + vSize)
            
            yBuffer.get(nv21, 0, ySize)
            vBuffer.get(nv21, ySize, vSize)
            uBuffer.get(nv21, ySize + vSize, uSize)
            
            val yuvImage = android.graphics.YuvImage(
                nv21,
                ImageFormat.NV21,
                image.width,
                image.height,
                null
            )
            
            val out = java.io.ByteArrayOutputStream()
            yuvImage.compressToJpeg(
                android.graphics.Rect(0, 0, image.width, image.height),
                90, // Lower quality for better performance
                out
            )
            
            val imageBytes = out.toByteArray()
            val bitmap = android.graphics.BitmapFactory.decodeByteArray(imageBytes, 0, imageBytes.size)
            
            // Rotate bitmap if needed (for front camera mirroring)
            if (facingFront && bitmap != null) {
                val matrix = Matrix().apply {
                    postScale(-1f, 1f, bitmap.width / 2f, bitmap.height / 2f)
                }
                Bitmap.createBitmap(bitmap, 0, 0, bitmap.width, bitmap.height, matrix, true)?.let {
                    bitmap.recycle()
                    return it
                }
            }
            
            bitmap
        } catch (e: Exception) {
            Log.e(TAG, "Error converting image to bitmap", e)
            null
        }
    }
    
    private fun chooseOptimalSize(
        choices: Array<Size>,
        textureViewWidth: Int,
        textureViewHeight: Int,
        maxSize: Size
    ): Size {
        val bigEnough = choices.filter {
            it.height <= maxSize.height && it.width <= maxSize.width &&
            it.height >= textureViewHeight && it.width >= textureViewWidth
        }
        
        return if (bigEnough.isNotEmpty()) {
            bigEnough.minByOrNull { it.width * it.height } ?: choices[0]
        } else {
            choices[0]
        }
    }
    
    fun startCamera() {
        if (surfaceTexture != null) {
            openCamera(width, height)
        }
    }
    
    fun stopCamera() {
        closeCamera()
    }
    
    fun flipCamera() {
        closeCamera()
        facingFront = !facingFront
        
        // Wait a bit before reopening
        backgroundHandler?.postDelayed({
            if (surfaceTexture != null) {
                openCamera(width, height)
            }
        }, 100)
    }
    
    fun startRecording(): Boolean {
        // TODO: Implement video recording
        return true
    }
    
    fun stopRecording(): Boolean {
        // TODO: Implement video recording
        return true
    }
    
    fun cleanup() {
        closeCamera()
        stopBackgroundThread()
    }
    
    override fun onDetachedFromWindow() {
        super.onDetachedFromWindow()
        cleanup()
    }
}

