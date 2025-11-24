import Foundation
import UIKit
import AVFoundation
import MediaPipeTasksVision

@objc(RNMediaPipe)
class RNMediaPipe: NSObject {
  private var poseLandmarker: PoseLandmarker?
  private let landmarkQueue = DispatchQueue(label: "com.workouttracker.mediapipe.landmarks")
  private var lastProcessedTime: TimeInterval = 0
  private let minTimeBetweenDetections: TimeInterval = 0.033 // ~30 FPS
  
  // Debug counters
  private var noPoseCount = 0
  private var detectionCount = 0

  // Callback for sending results to React Native
  private var onLandmarksDetected: RCTDirectEventBlock?

  override init() {
    super.init()
    setupMediaPipe()
  }

  private func setupMediaPipe() {
    landmarkQueue.async {
      do {
        // Initialize MediaPipe Pose Landmarker with Full model
        let modelPath = Bundle.main.path(forResource: "pose_landmarker_full", ofType: "task")

        guard let path = modelPath else {
          print("Failed to find pose landmarker model")
          return
        }

        let options = PoseLandmarkerOptions()
        options.baseOptions.modelAssetPath = path
        options.baseOptions.delegate = .CPU // Use GPU for better performance if available
        options.runningMode = .liveStream
        options.numPoses = 1
        options.minPoseDetectionConfidence = 0.5
        options.minPosePresenceConfidence = 0.5
        options.minTrackingConfidence = 0.5
        // Note: outputSegmentationMasks is not available in this version

        options.poseLandmarkerLiveStreamDelegate = self

        self.poseLandmarker = try PoseLandmarker(options: options)
      } catch {
        print("Failed to initialize pose landmarker: \(error)")
      }
    }
  }

  @objc
  func processFrame(_ imageBuffer: CVPixelBuffer,
                   width: NSNumber,
                   height: NSNumber,
                   orientation: NSNumber,
                   resolver: @escaping RCTPromiseResolveBlock,
                   rejecter: @escaping RCTPromiseRejectBlock) {

    let currentTime = Date().timeIntervalSince1970

    // Throttle detection to maintain performance
    guard currentTime - lastProcessedTime >= minTimeBetweenDetections else {
      resolver(nil)
      return
    }

    lastProcessedTime = currentTime

    landmarkQueue.async { [weak self] in
      guard let self = self, let landmarker = self.poseLandmarker else {
        rejecter("E_NOT_INITIALIZED", "Pose landmarker not initialized", nil)
        return
      }

      do {
        // Convert CVPixelBuffer to MPImage
        // Note: Orientation is typically handled automatically by MediaPipe based on the pixel buffer
        let image = try MPImage(pixelBuffer: imageBuffer)
        
        // Note: MPImage orientation is read-only and determined from the pixel buffer
        // If orientation adjustment is needed, it should be done at the camera capture level

        // Process the frame
        let timestampMs = Int(currentTime * 1000)
        try landmarker.detectAsync(image: image, timestampInMilliseconds: timestampMs)

        // Results will be delivered via delegate callback
        resolver(true)
      } catch {
        rejecter("E_PROCESSING_ERROR", "Failed to process frame: \(error.localizedDescription)", error)
      }
    }
  }

  @objc
  func setOnLandmarksDetected(_ callback: @escaping RCTDirectEventBlock) {
    onLandmarksDetected = callback
  }

  private func landmarksToArray(_ landmarks: [NormalizedLandmark]) -> [[String: Any]] {
    return landmarks.map { landmark in
      return [
        "x": landmark.x,
        "y": landmark.y,
        "z": landmark.z,
        "visibility": (landmark.visibility ?? 0) as Any,
        "presence": (landmark.presence ?? 0) as Any
      ]
    }
  }
  
  private func worldLandmarksToArray(_ landmarks: [Landmark]) -> [[String: Any]] {
    return landmarks.map { landmark in
      return [
        "x": landmark.x,
        "y": landmark.y,
        "z": landmark.z,
        "visibility": (landmark.visibility ?? 0) as Any,
        "presence": (landmark.presence ?? 0) as Any
      ]
    }
  }

  @objc
  static func requiresMainQueueSetup() -> Bool {
    return false
  }
}

// MARK: - PoseLandmarkerLiveStreamDelegate
extension RNMediaPipe: PoseLandmarkerLiveStreamDelegate {
  func poseLandmarker(_ poseLandmarker: PoseLandmarker,
                      didFinishDetection result: PoseLandmarkerResult?,
                      timestampInMilliseconds: Int,
                      error: Error?) {

    if let error = error {
      print("[RNMediaPipe] Pose detection error: \(error)")
      return
    }

    guard let result = result, !result.landmarks.isEmpty else {
      // No pose detected - log occasionally to avoid spam
      noPoseCount += 1
      if noPoseCount % 30 == 0 { // Every ~1 second at 30fps
        print("[RNMediaPipe] No pose detected (count: \(noPoseCount))")
      }
      
      DispatchQueue.main.async { [weak self] in
        self?.onLandmarksDetected?([
          "landmarks": [],
          "worldLandmarks": [],
          "timestamp": timestampInMilliseconds,
          "hasPose": false
        ])
      }
      return
    }

    // Get the first pose (we're only tracking one person)
    let poseLandmarks = result.landmarks[0]
    let worldLandmarks = result.worldLandmarks[0]

    // Log detection (occasionally to avoid spam)
    detectionCount += 1
    if detectionCount % 30 == 0 { // Every ~1 second at 30fps
      print("[RNMediaPipe] ✅ Pose detected! Landmarks: \(poseLandmarks.count), Timestamp: \(timestampInMilliseconds)")
    }

    let landmarksData: [String: Any] = [
      "landmarks": landmarksToArray(poseLandmarks),
      "worldLandmarks": worldLandmarksToArray(worldLandmarks),
      "timestamp": timestampInMilliseconds,
      "hasPose": true
    ]

    // Send results back to React Native on main thread
    DispatchQueue.main.async { [weak self] in
      guard let self = self else { return }
      if self.onLandmarksDetected != nil {
        self.onLandmarksDetected?(landmarksData)
        if self.detectionCount % 30 == 0 {
          print("[RNMediaPipe] 📤 Sent landmarks to React Native")
        }
      } else {
        print("[RNMediaPipe] ⚠️ onLandmarksDetected callback is nil!")
      }
    }
  }
}