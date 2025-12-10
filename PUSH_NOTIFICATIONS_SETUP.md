# Push Notifications Setup Guide

This guide explains how to set up push notifications for WorkoutTracker using APNs (iOS) and FCM (Android) via Supabase Edge Functions.

## Overview

The app uses:
- **@notifee/react-native** for local notifications and push handling
- **Supabase Edge Functions** for server-side push notification sending
- **APNs** (Apple Push Notification service) for iOS
- **FCM** (Firebase Cloud Messaging) for Android

## Prerequisites

1. Apple Developer Account (for iOS)
2. Firebase Project (for Android FCM tokens)
3. Supabase Project with Edge Functions enabled

---

## Part 1: Install Dependencies

```bash
# Install notifee for local/push notification handling
npm install @notifee/react-native

# For iOS, run pod install
cd ios && pod install && cd ..
```

---

## Part 2: iOS Setup (APNs)

### 2.1 Create APNs Key in Apple Developer Portal

1. Go to [Apple Developer Portal](https://developer.apple.com/account/resources/authkeys/list)
2. Click "Keys" → "+" to create a new key
3. Name it "WorkoutTracker Push"
4. Enable **Apple Push Notifications service (APNs)**
5. Download the `.p8` key file (save it securely!)
6. Note the **Key ID** (e.g., `ABCD1234EF`)
7. Note your **Team ID** from the Membership page

### 2.2 Enable Push Notifications in Xcode

1. Open `ios/WorkoutTracker.xcworkspace` in Xcode
2. Select the project → **Signing & Capabilities**
3. Click **+ Capability** → Add **Push Notifications**
4. Add **Background Modes** and check **Remote notifications**

### 2.3 Update AppDelegate

In `ios/WorkoutTracker/AppDelegate.mm`, add:

```objc
#import <UserNotifications/UserNotifications.h>

// Inside didFinishLaunchingWithOptions:
[[UNUserNotificationCenter currentNotificationCenter] setDelegate:self];
```

### 2.4 Set Supabase Secrets for APNs

```bash
# Set your APNs credentials as Supabase secrets
supabase secrets set APNS_KEY_ID=your_key_id
supabase secrets set APNS_TEAM_ID=your_team_id
supabase secrets set APNS_BUNDLE_ID=com.yourcompany.workouttracker

# The key file content (p8 file as a string)
supabase secrets set APNS_KEY="-----BEGIN PRIVATE KEY-----
MIIG...your_key_content...
-----END PRIVATE KEY-----"
```

---

## Part 3: Android Setup (FCM)

### 3.1 Create Firebase Project

1. Go to [Firebase Console](https://console.firebase.google.com/)
2. Create a new project or use existing
3. Add an Android app with package name from `android/app/build.gradle`
4. Download `google-services.json`
5. Place it in `android/app/google-services.json`

### 3.2 Get FCM Server Key

1. In Firebase Console → Project Settings → Cloud Messaging
2. Copy the **Server Key** (legacy) or create a Service Account key

### 3.3 Update Android Files

In `android/build.gradle`:
```gradle
buildscript {
    dependencies {
        classpath 'com.google.gms:google-services:4.4.0'
    }
}
```

In `android/app/build.gradle`:
```gradle
apply plugin: 'com.google.gms.google-services'
```

### 3.4 Set Supabase Secrets for FCM

```bash
supabase secrets set FCM_SERVER_KEY=your_server_key
```

---

## Part 4: Deploy Edge Function

Deploy the push notification Edge Function:

```bash
supabase functions deploy send-push-notification
```

---

## Part 5: Database Migrations

Run the database migrations to create required tables:

```sql
-- Run in Supabase SQL Editor in this order:
-- 1. database_migrations/update_notifications_types.sql
-- 2. database_migrations/create_notification_preferences.sql
-- 3. database_migrations/create_user_achievements.sql
-- 4. database_migrations/create_device_tokens.sql
```

---

## Part 6: Testing

### Test Local Notifications

Local notifications (reminders, streak warnings) work immediately after installing @notifee:

```typescript
import { pushNotificationService } from './src/services/PushNotificationService';

// Schedule a test reminder
await pushNotificationService.scheduleDailyReminders();
```

### Test Push Notifications

1. Build and run on a physical device (push doesn't work on simulators)
2. Register device token:
   ```typescript
   await pushNotificationService.registerDevice();
   ```
3. Check the `device_tokens` table in Supabase for the token
4. Test via Edge Function invocation

---

## Notification Types

| Type | Trigger | Push | In-App |
|------|---------|------|--------|
| Morning Reminder | 10 AM daily | Yes | No |
| Evening Reminder | 7 PM daily | Yes | No |
| Streak Warning | 8 PM (if not completed) | Yes | Yes |
| Personal Record | After workout with new max | Yes | Yes |
| Streak Record | New longest streak | Yes | Yes |
| Challenge Win | VS/CO-OP challenge completion | Yes | Yes |
| Weekly Summary | Sunday | Yes | Yes |

---

## Troubleshooting

### iOS: Push Not Received
- Ensure physical device is used (not simulator)
- Check APNs key and team ID are correct
- Verify Push Notification capability is added

### Android: Push Not Received
- Ensure `google-services.json` is in correct location
- Check FCM Server Key is valid
- Verify notification channel is created

### Token Not Saved
- Check RLS policies on `device_tokens` table
- Ensure user is authenticated when registering

---

## Security Notes

1. Never commit `.p8` files or server keys to version control
2. Use Supabase secrets for all sensitive credentials
3. The Edge Function runs with service role, so it can access all tokens
4. Device tokens should be tied to authenticated users only

