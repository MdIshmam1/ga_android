#import <React/RCTBridgeModule.h>
#import <React/RCTEventEmitter.h>

@interface RCT_EXTERN_MODULE(RNMediaPipe, NSObject)

RCT_EXTERN_METHOD(processFrame:(CVPixelBufferRef)imageBuffer
                  width:(nonnull NSNumber *)width
                  height:(nonnull NSNumber *)height
                  orientation:(nonnull NSNumber *)orientation
                  resolver:(RCTPromiseResolveBlock)resolver
                  rejecter:(RCTPromiseRejectBlock)rejecter)

RCT_EXTERN_METHOD(setOnLandmarksDetected:(RCTDirectEventBlock)callback)

+ (BOOL)requiresMainQueueSetup
{
  return NO;
}

@end