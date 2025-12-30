#import "AppDelegate.h"
#import <React/RCTBundleURLProvider.h>
#import <React/RCTEventEmitter.h>
#import <UserNotifications/UserNotifications.h>
#import <AVFoundation/AVFoundation.h>

@implementation AppDelegate

- (BOOL)application:(UIApplication *)application didFinishLaunchingWithOptions:(NSDictionary *)launchOptions
{
  self.moduleName = @"WorkoutTracker";
  self.initialProps = @{};

  // Configure audio session to play even in silent mode
  NSError *audioError = nil;
  AVAudioSession *audioSession = [AVAudioSession sharedInstance];
  [audioSession setCategory:AVAudioSessionCategoryPlayback 
                 withOptions:AVAudioSessionCategoryOptionMixWithOthers 
                       error:&audioError];
  if (audioError) {
    NSLog(@"[AppDelegate] Error setting audio session category: %@", audioError.localizedDescription);
  } else {
    [audioSession setActive:YES error:&audioError];
    if (audioError) {
      NSLog(@"[AppDelegate] Error activating audio session: %@", audioError.localizedDescription);
    }
  }

  // Set up push notifications delegate
  UNUserNotificationCenter *center = [UNUserNotificationCenter currentNotificationCenter];
  center.delegate = self;
  
  // Register for remote notifications
  [application registerForRemoteNotifications];

  return [super application:application didFinishLaunchingWithOptions:launchOptions];
}

// Handle receiving notification while app is in foreground
- (void)userNotificationCenter:(UNUserNotificationCenter *)center
       willPresentNotification:(UNNotification *)notification
         withCompletionHandler:(void (^)(UNNotificationPresentationOptions))completionHandler
{
  // Show the notification even when app is in foreground
  completionHandler(UNNotificationPresentationOptionBanner | UNNotificationPresentationOptionSound | UNNotificationPresentationOptionBadge);
}

// Handle notification tap
- (void)userNotificationCenter:(UNUserNotificationCenter *)center
didReceiveNotificationResponse:(UNNotificationResponse *)response
         withCompletionHandler:(void (^)(void))completionHandler
{
  // Handle the notification tap - React Native will handle this via notifee
  completionHandler();
}

// Called when device successfully registers for push notifications
- (void)application:(UIApplication *)application didRegisterForRemoteNotificationsWithDeviceToken:(NSData *)deviceToken
{
  // Convert device token to string
  NSMutableString *tokenString = [NSMutableString string];
  const unsigned char *bytes = (const unsigned char *)[deviceToken bytes];
  NSInteger count = deviceToken.length;
  for (int i = 0; i < count; i++) {
    [tokenString appendFormat:@"%02x", bytes[i]];
  }
  
  NSLog(@"[Push] Device token registered: %@", tokenString);
  
  // Store token in DeviceTokenModule and send event
  Class deviceTokenModuleClass = NSClassFromString(@"DeviceTokenModule");
  if (deviceTokenModuleClass && [deviceTokenModuleClass respondsToSelector:@selector(setDeviceToken:)]) {
    [deviceTokenModuleClass performSelector:@selector(setDeviceToken:) withObject:tokenString];
  }
  
  // Also send notification for event emitter
  [[NSNotificationCenter defaultCenter] postNotificationName:@"DeviceTokenReceived" object:nil userInfo:@{@"token": tokenString}];
}

// Called when registration fails
- (void)application:(UIApplication *)application didFailToRegisterForRemoteNotificationsWithError:(NSError *)error
{
  NSLog(@"[Push] Failed to register for remote notifications: %@", error.localizedDescription);
}

- (NSURL *)sourceURLForBridge:(RCTBridge *)bridge
{
  return [self bundleURL];
}

- (NSURL *)bundleURL
{
#if DEBUG
  return [[RCTBundleURLProvider sharedSettings] jsBundleURLForBundleRoot:@"index"];
#else
  return [[NSBundle mainBundle] URLForResource:@"main" withExtension:@"jsbundle"];
#endif
}

@end
