import Foundation
import React

@objc(DeviceTokenModule)
class DeviceTokenModule: RCTEventEmitter {
  
  private static var storedToken: String?
  
  override static func requiresMainQueueSetup() -> Bool {
    return false
  }
  
  override func supportedEvents() -> [String]! {
    return ["DeviceTokenReceived"]
  }
  
  @objc
  func getDeviceToken(_ resolve: @escaping RCTPromiseResolveBlock, rejecter reject: @escaping RCTPromiseRejectBlock) {
    if let token = DeviceTokenModule.storedToken {
      resolve(token)
    } else {
      reject("NO_TOKEN", "Device token not available yet. Make sure app is registered for remote notifications.", nil)
    }
  }
  
  @objc
  static func setDeviceToken(_ token: String) {
    storedToken = token
    // Send event to React Native
    NotificationCenter.default.post(name: NSNotification.Name("DeviceTokenReceived"), object: nil, userInfo: ["token": token])
  }
  
  override func startObserving() {
    NotificationCenter.default.addObserver(
      self,
      selector: #selector(handleTokenReceived(_:)),
      name: NSNotification.Name("DeviceTokenReceived"),
      object: nil
    )
  }
  
  override func stopObserving() {
    NotificationCenter.default.removeObserver(self)
  }
  
  @objc
  func handleTokenReceived(_ notification: Notification) {
    if let token = notification.userInfo?["token"] as? String {
      sendEvent(withName: "DeviceTokenReceived", body: ["token": token])
    }
  }
}

