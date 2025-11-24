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
    // Create a wrapper that converts RCTDirectEventBlock to our callback type
    let callback: RCTDirectEventBlock = { [weak self] landmarksData in
      guard let self = self else { return }
      guard let data = landmarksData as? [String: Any] else {
        print("[RNCameraView] ⚠️ Invalid landmarks data received")
        return
      }
      
      // Log occasionally to verify callback is working
      self.callbackCount += 1
      if self.callbackCount % 30 == 0 { // Every ~1 second at 30fps
        let hasPose = data["hasPose"] as? Bool ?? false
        let landmarkCount = (data["landmarks"] as? [[String: Any]])?.count ?? 0
        print("[RNCameraView] 📥 Received landmarks: hasPose=\(hasPose), count=\(landmarkCount)")
      }
      
      if let onLandmarksDetected = self.onLandmarksDetected {
        onLandmarksDetected(data)
      } else {
        print("[RNCameraView] ⚠️ onLandmarksDetected is nil!")
      }
    }
    mediaPipe.setOnLandmarksDetected(callback)
    print("[RNCameraView] ✅ MediaPipe callback set up")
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
    // Get the connection - it may have changed with the new input
    if let videoOutput = videoOutput {
      // Get all video connections and update them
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

    // Get image dimensions
    let width = CVPixelBufferGetWidth(pixelBuffer)
    let height = CVPixelBufferGetHeight(pixelBuffer)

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
