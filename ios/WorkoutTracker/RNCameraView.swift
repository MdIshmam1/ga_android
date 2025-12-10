import UIKit
import AVFoundation
import CoreVideo
import React

class RNCameraView: UIView {
  private var captureSession: AVCaptureSession?
  private var videoOutput: AVCaptureVideoDataOutput?
  private var previewLayer: AVCaptureVideoPreviewLayer?
  private var currentDevice: AVCaptureDevice?
  private var isProcessingFrame = false
  private var currentOrientation: UIDeviceOrientation = .portrait
  private var orientationObserver: NSObjectProtocol?
  
  // Store camera frame dimensions for coordinate transformation
  private var cameraFrameWidth: CGFloat = 1280
  private var cameraFrameHeight: CGFloat = 720
  
  // Debug counters
  private var callbackCount = 0

  // Bridge to MediaPipe
  private let mediaPipe = RNMediaPipe()

  // Callbacks
  @objc var onFrameProcessed: RCTDirectEventBlock?
  @objc var onLandmarksDetected: RCTDirectEventBlock?
  @objc var onOrientationChanged: RCTDirectEventBlock?

  override init(frame: CGRect) {
    super.init(frame: frame)
    setupMediaPipeCallback()
    setupOrientationObserver()
    setupCamera()
  }

  required init?(coder: NSCoder) {
    super.init(coder: coder)
    setupMediaPipeCallback()
    setupOrientationObserver()
    setupCamera()
  }
  
  deinit {
    if let observer = orientationObserver {
      NotificationCenter.default.removeObserver(observer)
    }
  }
  
  // MARK: - Coordinate Transformation
  
  /// Transforms normalized MediaPipe coordinates (0-1 in camera space)
  /// to normalized coordinates (0-1 in view space) accounting for resizeAspectFill cropping
  private func transformLandmarkToViewSpace(
    normalizedX: Float,
    normalizedY: Float
  ) -> (x: Float, y: Float) {
    let viewWidth = self.bounds.width
    let viewHeight = self.bounds.height
    
    // Avoid division by zero
    guard viewWidth > 0, viewHeight > 0, cameraFrameWidth > 0, cameraFrameHeight > 0 else {
      return (normalizedX, normalizedY)
    }
    
    // Calculate aspect ratios
    let cameraAspect = cameraFrameWidth / cameraFrameHeight
    let viewAspect = viewWidth / viewHeight
    
    var scale: CGFloat
    var offsetX: CGFloat = 0
    var offsetY: CGFloat = 0
    
    if cameraAspect > viewAspect {
      // Camera is wider than view - crop left/right
      // Scale to match heights, then calculate horizontal offset
      scale = viewHeight / cameraFrameHeight
      let scaledCameraWidth = cameraFrameWidth * scale
      offsetX = (scaledCameraWidth - viewWidth) / 2.0
    } else {
      // Camera is taller than view - crop top/bottom
      // Scale to match widths, then calculate vertical offset
      scale = viewWidth / cameraFrameWidth
      let scaledCameraHeight = cameraFrameHeight * scale
      offsetY = (scaledCameraHeight - viewHeight) / 2.0
    }
    
    // Transform from camera pixel coords to view pixel coords
    let cameraPixelX = CGFloat(normalizedX) * cameraFrameWidth
    let cameraPixelY = CGFloat(normalizedY) * cameraFrameHeight
    
    let viewPixelX = (cameraPixelX * scale) - offsetX
    let viewPixelY = (cameraPixelY * scale) - offsetY
    
    // Normalize back to 0-1 range for view space
    let viewNormalizedX = Float(viewPixelX / viewWidth)
    let viewNormalizedY = Float(viewPixelY / viewHeight)
    
    return (viewNormalizedX, viewNormalizedY)
  }
  
  /// Transforms all landmarks in the data dictionary
  private func transformLandmarksData(_ data: [String: Any]) -> [String: Any] {
    var transformedData = data
    
    guard let landmarks = data["landmarks"] as? [[String: Any]] else {
      return data
    }
    
    var transformedLandmarks: [[String: Any]] = []
    
    for landmark in landmarks {
      guard let x = landmark["x"] as? NSNumber,
            let y = landmark["y"] as? NSNumber else {
        transformedLandmarks.append(landmark)
        continue
      }
      
      let transformed = transformLandmarkToViewSpace(
        normalizedX: x.floatValue,
        normalizedY: y.floatValue
      )
      
      var transformedLandmark = landmark
      transformedLandmark["x"] = NSNumber(value: transformed.x)
      transformedLandmark["y"] = NSNumber(value: transformed.y)
      transformedLandmarks.append(transformedLandmark)
    }
    
    transformedData["landmarks"] = transformedLandmarks
    
    // Add view dimensions for debugging (optional)
    transformedData["viewWidth"] = self.bounds.width
    transformedData["viewHeight"] = self.bounds.height
    transformedData["cameraWidth"] = cameraFrameWidth
    transformedData["cameraHeight"] = cameraFrameHeight
    
    return transformedData
  }
  
  private func setupOrientationObserver() {
    // Get initial orientation
    let initialOrientation = UIDevice.current.orientation
    // Check if orientation is valid (not unknown, faceUp, or faceDown)
    if initialOrientation != .unknown && initialOrientation != .faceUp && initialOrientation != .faceDown {
      currentOrientation = initialOrientation
    } else {
      currentOrientation = .portrait
    }
    
    // Listen for orientation changes
    orientationObserver = NotificationCenter.default.addObserver(
      forName: UIDevice.orientationDidChangeNotification,
      object: nil,
      queue: .main
    ) { [weak self] _ in
      self?.updateOrientation()
    }
    
    // Enable orientation notifications
    UIDevice.current.beginGeneratingDeviceOrientationNotifications()
  }
  
  private func updateOrientation() {
    let newOrientation = UIDevice.current.orientation
    
    // Only update for valid orientations (not unknown, faceUp, or faceDown)
    guard newOrientation != .unknown && newOrientation != .faceUp && newOrientation != .faceDown else {
      return
    }
    
    // Only update if orientation actually changed
    guard newOrientation != currentOrientation else {
      return
    }
    
    currentOrientation = newOrientation
    
    // Update camera preview and video output orientation
    updateCameraOrientation()
    
    // Notify React Native of orientation change
    let orientationValue: Int
    switch currentOrientation {
    case .portrait:
      orientationValue = 0
    case .portraitUpsideDown:
      orientationValue = 180
    case .landscapeLeft:
      orientationValue = 90
    case .landscapeRight:
      orientationValue = 270
    default:
      orientationValue = 0
    }
    
    DispatchQueue.main.async { [weak self] in
      self?.onOrientationChanged?(["orientation": orientationValue])
    }
  }
  
  private func updateCameraOrientation() {
    let avOrientation: AVCaptureVideoOrientation
    
    switch currentOrientation {
    case .portrait:
      avOrientation = .portrait
    case .portraitUpsideDown:
      avOrientation = .portraitUpsideDown
    case .landscapeLeft:
      avOrientation = .landscapeRight // Note: landscapeLeft maps to landscapeRight in AVFoundation
    case .landscapeRight:
      avOrientation = .landscapeLeft // Note: landscapeRight maps to landscapeLeft in AVFoundation
    default:
      avOrientation = .portrait
    }
    
    // Update video output connection
    if let videoOutput = videoOutput {
      for connection in videoOutput.connections {
        if connection.isVideoOrientationSupported {
          connection.videoOrientation = avOrientation
        }
      }
    }
    
    // Update preview layer
    if let previewConnection = previewLayer?.connection, previewConnection.isVideoOrientationSupported {
      previewConnection.videoOrientation = avOrientation
    }
  }

  private func setupMediaPipeCallback() {
    // Set up the MediaPipe callback to forward landmarks to React Native
    let callback: RCTDirectEventBlock = { [weak self] landmarksData in
      guard let self = self else { return }
      guard let data = landmarksData as? [String: Any] else {
        print("[RNCameraView] ⚠️ Invalid landmarks data received")
        return
      }
      
      // Transform landmarks from camera space to view space
      let transformedData = self.transformLandmarksData(data)
      
      // Log occasionally to verify callback is working
      self.callbackCount += 1
      if self.callbackCount % 30 == 0 { // Every ~1 second at 30fps
        let hasPose = transformedData["hasPose"] as? Bool ?? false
        let landmarkCount = (transformedData["landmarks"] as? [[String: Any]])?.count ?? 0
        print("[RNCameraView] 📥 Landmarks transformed: hasPose=\(hasPose), count=\(landmarkCount), view=\(Int(self.bounds.width))x\(Int(self.bounds.height)), camera=\(Int(self.cameraFrameWidth))x\(Int(self.cameraFrameHeight))")
      }
      
      if let onLandmarksDetected = self.onLandmarksDetected {
        onLandmarksDetected(transformedData)
      } else {
        print("[RNCameraView] ⚠️ onLandmarksDetected is nil!")
      }
    }
    mediaPipe.setOnLandmarksDetected(callback)
    print("[RNCameraView] ✅ MediaPipe callback set up with coordinate transformation")
  }

  private func setupCamera() {
    // Request camera permission
    AVCaptureDevice.requestAccess(for: .video) { [weak self] granted in
      if granted {
        DispatchQueue.main.async {
          self?.initializeCamera()
        }
      } else {
        print("Camera permission denied")
      }
    }
  }

  private func initializeCamera() {
    // Create capture session
    captureSession = AVCaptureSession()
    captureSession?.sessionPreset = .hd1280x720
    
    // Store expected camera dimensions based on preset
    cameraFrameWidth = 1280
    cameraFrameHeight = 720

    // Get front camera
    guard let device = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: .front) else {
      print("Failed to get camera device")
      return
    }

    currentDevice = device

    do {
      // Create input
      let input = try AVCaptureDeviceInput(device: device)

      if captureSession?.canAddInput(input) == true {
        captureSession?.addInput(input)
      }

      // Create output for frame processing
      videoOutput = AVCaptureVideoDataOutput()
      videoOutput?.setSampleBufferDelegate(self, queue: DispatchQueue(label: "camera.frame.processing.queue"))
      videoOutput?.alwaysDiscardsLateVideoFrames = true

      // Set pixel format for MediaPipe
      let pixelFormatKey = kCVPixelBufferPixelFormatTypeKey as String
      videoOutput?.videoSettings = [pixelFormatKey: kCVPixelFormatType_32BGRA]

      if captureSession?.canAddOutput(videoOutput!) == true {
        captureSession?.addOutput(videoOutput!)
        
        // Set video output orientation based on current device orientation
        if let connection = videoOutput?.connection(with: .video),
           connection.isVideoOrientationSupported {
          updateCameraOrientation()
          // Mirror for front camera
          if device.position == .front && connection.isVideoMirroringSupported {
            connection.isVideoMirrored = true
          }
        }
      }

      // Setup preview layer
      previewLayer = AVCaptureVideoPreviewLayer(session: captureSession!)
      previewLayer?.videoGravity = .resizeAspectFill
      previewLayer?.frame = bounds
      
      // Set preview layer orientation to match current device orientation
      updateCameraOrientation()

      if let previewLayer = previewLayer {
        layer.insertSublayer(previewLayer, at: 0)
      }

      // Start session on background queue
      DispatchQueue.global(qos: .userInitiated).async { [weak self] in
        self?.captureSession?.startRunning()
      }

    } catch {
      print("Failed to initialize camera: \(error)")
    }
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    previewLayer?.frame = bounds
    updateCameraOrientation()
  }

  // MARK: - Public Methods

  func startCamera() {
    if captureSession?.isRunning == false {
      DispatchQueue.global(qos: .userInitiated).async { [weak self] in
        self?.captureSession?.startRunning()
      }
    }
  }

  func stopCamera() {
    if captureSession?.isRunning == true {
      DispatchQueue.global(qos: .userInitiated).async { [weak self] in
        self?.captureSession?.stopRunning()
      }
    }
  }

  func flipCamera() {
    guard let session = captureSession else { return }

    session.beginConfiguration()

    // Remove current input
    if let currentInput = session.inputs.first {
      session.removeInput(currentInput)
    }

    // Switch camera position
    let newPosition: AVCaptureDevice.Position = currentDevice?.position == .front ? .back : .front

    guard let newDevice = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: newPosition) else {
      session.commitConfiguration()
      return
    }

    do {
      let newInput = try AVCaptureDeviceInput(device: newDevice)
      if session.canAddInput(newInput) {
        session.addInput(newInput)
        currentDevice = newDevice
      }
    } catch {
      print("Failed to switch camera: \(error)")
      session.commitConfiguration()
      return
    }
    
    // Reapply orientation settings BEFORE committing configuration
    if let videoOutput = videoOutput {
      for connection in videoOutput.connections {
        if connection.isVideoOrientationSupported {
          updateCameraOrientation()
          // Mirror only for front camera
          if newDevice.position == .front && connection.isVideoMirroringSupported {
            connection.isVideoMirrored = true
          } else {
            connection.isVideoMirrored = false
          }
        }
      }
    }
    
    // Update preview layer orientation
    updateCameraOrientation()

    session.commitConfiguration()
    
    // Force layout update to refresh preview
    DispatchQueue.main.async { [weak self] in
      self?.setNeedsLayout()
      self?.layoutIfNeeded()
    }
  }
}

// MARK: - AVCaptureVideoDataOutputSampleBufferDelegate
extension RNCameraView: AVCaptureVideoDataOutputSampleBufferDelegate {
  func captureOutput(_ output: AVCaptureOutput, didOutput sampleBuffer: CMSampleBuffer, from connection: AVCaptureConnection) {

    // Avoid processing too many frames
    guard !isProcessingFrame else { return }

    // Get pixel buffer
    guard let pixelBuffer = CMSampleBufferGetImageBuffer(sampleBuffer) else { return }

    isProcessingFrame = true

    // Get actual image dimensions from the pixel buffer
    let width = CVPixelBufferGetWidth(pixelBuffer)
    let height = CVPixelBufferGetHeight(pixelBuffer)
    
    // Store camera frame dimensions for coordinate transformation
    // Note: These may be swapped based on orientation, but MediaPipe handles that
    DispatchQueue.main.async { [weak self] in
      self?.cameraFrameWidth = CGFloat(width)
      self?.cameraFrameHeight = CGFloat(height)
    }

    // Calculate orientation value for MediaPipe based on current device orientation
    let orientation: Int
    switch currentOrientation {
    case .portrait:
      orientation = 0
    case .portraitUpsideDown:
      orientation = 180
    case .landscapeLeft:
      orientation = 90
    case .landscapeRight:
      orientation = 270
    default:
      orientation = 0
    }

    // Process frame with MediaPipe
    mediaPipe.processFrame(
      pixelBuffer,
      width: NSNumber(value: width),
      height: NSNumber(value: height),
      orientation: NSNumber(value: orientation),
      resolver: { [weak self] _ in
        self?.isProcessingFrame = false
        DispatchQueue.main.async {
          self?.onFrameProcessed?(["success": true])
        }
      },
      rejecter: { [weak self] _, _, _ in
        self?.isProcessingFrame = false
        DispatchQueue.main.async {
          self?.onFrameProcessed?(["success": false])
        }
      }
    )
  }
}