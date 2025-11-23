import UIKit
import React

@objc(RNCameraViewManager)
class RNCameraViewManager: RCTViewManager {

  override func view() -> UIView! {
    return RNCameraView()
  }

  override static func requiresMainQueueSetup() -> Bool {
    return true
  }

  // MARK: - Exported Methods

  @objc
  func startCamera(_ node: NSNumber) {
    DispatchQueue.main.async {
      guard let view = self.bridge.uiManager.view(forReactTag: node) as? RNCameraView else {
        return
      }
      view.startCamera()
    }
  }

  @objc
  func stopCamera(_ node: NSNumber) {
    DispatchQueue.main.async {
      guard let view = self.bridge.uiManager.view(forReactTag: node) as? RNCameraView else {
        return
      }
      view.stopCamera()
    }
  }

  @objc
  func flipCamera(_ node: NSNumber) {
    DispatchQueue.main.async {
      guard let view = self.bridge.uiManager.view(forReactTag: node) as? RNCameraView else {
        return
      }
      view.flipCamera()
    }
  }

  @objc
  func startRecording(_ node: NSNumber, resolver: @escaping RCTPromiseResolveBlock, rejecter: @escaping RCTPromiseRejectBlock) {
    DispatchQueue.main.async {
      guard let view = self.bridge.uiManager.view(forReactTag: node) as? RNCameraView else {
        rejecter("E_VIEW_NOT_FOUND", "Camera view not found", nil)
        return
      }
      // TODO: Implement video recording
      resolver(true)
    }
  }

  @objc
  func stopRecording(_ node: NSNumber, resolver: @escaping RCTPromiseResolveBlock, rejecter: @escaping RCTPromiseRejectBlock) {
    DispatchQueue.main.async {
      guard let view = self.bridge.uiManager.view(forReactTag: node) as? RNCameraView else {
        rejecter("E_VIEW_NOT_FOUND", "Camera view not found", nil)
        return
      }
      // TODO: Implement video recording
      resolver(true)
    }
  }
}