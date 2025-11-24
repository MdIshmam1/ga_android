#import <React/RCTViewManager.h>
#import <React/RCTBridgeModule.h>

@interface RCT_EXTERN_MODULE(RNCameraViewManager, RCTViewManager)

RCT_EXPORT_VIEW_PROPERTY(onFrameProcessed, RCTDirectEventBlock)
RCT_EXPORT_VIEW_PROPERTY(onLandmarksDetected, RCTDirectEventBlock)
RCT_EXPORT_VIEW_PROPERTY(onOrientationChanged, RCTDirectEventBlock)

RCT_EXTERN_METHOD(startCamera:(nonnull NSNumber *)node)
RCT_EXTERN_METHOD(stopCamera:(nonnull NSNumber *)node)
RCT_EXTERN_METHOD(flipCamera:(nonnull NSNumber *)node)

RCT_EXTERN_METHOD(startRecording:(nonnull NSNumber *)node
                  resolver:(RCTPromiseResolveBlock)resolver
                  rejecter:(RCTPromiseRejectBlock)rejecter)

RCT_EXTERN_METHOD(stopRecording:(nonnull NSNumber *)node
                  resolver:(RCTPromiseResolveBlock)resolver
                  rejecter:(RCTPromiseRejectBlock)rejecter)

@end