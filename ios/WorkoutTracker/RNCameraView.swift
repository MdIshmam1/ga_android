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

  // Bridge to MediaPipe
  private let mediaPipe = RNMediaPipe()

  // Callbacks
  @objc var onFrameProcessed: RCTDirectEventBlock?
  @objc var onLandmarksDetected: RCTDirectEventBlock?

  override init(frame: CGRect) {
    super.init(frame: frame)
    setupMediaPipeCallback()
    setupCamera()
  }

  required init?(coder: NSCoder) {
    super.init(coder: coder)
    setupMediaPipeCallback()
    setupCamera()
  }

  private func setupMediaPipeCallback() {
    // Set up the MediaPipe callback to forward landmarks to React Native
    // Create a wrapper that converts RCTDirectEventBlock to our callback type
    let callback: RCTDirectEventBlock = { [weak self] landmarksData in
      guard let data = landmarksData as? [String: Any] else {
        return
      }
      self?.onLandmarksDetected?(data)
    }
    mediaPipe.setOnLandmarksDetected(callback)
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
        
        // Set video output orientation to portrait
        if let connection = videoOutput?.connection(with: .video),
           connection.isVideoOrientationSupported {
          connection.videoOrientation = .portrait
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
      
      // Set preview layer orientation to match device
      if let connection = previewLayer?.connection, connection.isVideoOrientationSupported {
        connection.videoOrientation = .portrait
      }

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
    
    // Update orientation when layout changes
    if let connection = previewLayer?.connection, connection.isVideoOrientationSupported {
      connection.videoOrientation = .portrait
    }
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
    // Try to get connection for the specific input port if available
    if let videoOutput = videoOutput {
      // Get all video connections and update them
      for connection in videoOutput.connections {
        if connection.isVideoOrientationSupported {
          connection.videoOrientation = .portrait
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
    if let previewConnection = previewLayer?.connection, previewConnection.isVideoOrientationSupported {
      previewConnection.videoOrientation = .portrait
    }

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

    // App is portrait-only, so orientation is always 0 (portrait)
    // The video connection is already set to portrait orientation
    let orientation: Int = 0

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
