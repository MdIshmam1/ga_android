import React, { useEffect } from 'react';
import { Linking, Platform, Alert, View, ActivityIndicator } from 'react-native';
import { NavigationContainer, useNavigation } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Orientation from 'react-native-orientation-locker';
import Ionicons from 'react-native-vector-icons/Ionicons';

// Screens
import HomeScreen from './src/screens/HomeScreen';
import DiaryScreen from './src/screens/DiaryScreen';
import FriendsScreen from './src/screens/FriendsScreen';
import ProfileScreen from './src/screens/ProfileScreen';
import CameraScreen from './src/screens/CameraScreen';
import WorkoutHistoryScreen from './src/screens/WorkoutHistoryScreen';
import ChallengeModeScreen from './src/screens/ChallengeModeScreen';
import DailyChallengeScreen from './src/screens/DailyChallengeScreen';
import LoginScreen from './src/screens/LoginScreen';
import SignUpScreen from './src/screens/SignUpScreen';
import ForgotPasswordScreen from './src/screens/ForgotPasswordScreen';
import ResetPasswordScreen from './src/screens/ResetPasswordScreen';
import EnterCodeScreen from './src/screens/EnterCodeScreen';
import SetNewPasswordScreen from './src/screens/SetNewPasswordScreen';
import ProfileInformationScreen from './src/screens/ProfileInformationScreen';
import ChangePasswordScreen from './src/screens/ChangePasswordScreen';
import NotificationsScreen from './src/screens/NotificationsScreen';
import OnboardingScreen, { isOnboardingComplete } from './src/screens/OnboardingScreen';
import PhonePlacementGuideScreen from './src/screens/PhonePlacementGuideScreen';
import FirstWorkoutTutorialScreen from './src/screens/FirstWorkoutTutorialScreen';
import { UI_COLORS } from './src/utils/constants';
import { AuthProvider, useAuth } from './src/contexts/AuthContext';
import { supabase } from './src/services/supabase';

// Types
export type RootStackParamList = {
  Onboarding: { initialSlideIndex?: number } | undefined;
  Login: undefined;
  SignUp: undefined;
  ForgotPassword: undefined;
  ResetPassword: { token?: string; tokenType?: 'access_token' | 'hash' };
  EnterCode: { email: string; type: 'password_reset' | 'email_verification'; password?: string };
  SetNewPassword: { email: string; code: string };
  MainTabs: undefined;
  Camera: undefined;
  WorkoutHistory: undefined;
  ChallengeMode: { participantIds?: string[]; friendId?: string; groupId?: string } | undefined;
  DailyChallenge: undefined;
  ProfileInformation: undefined;
  ChangePassword: undefined;
  Notifications: undefined;
  PhonePlacementGuide: { exerciseType: 'pushups' | 'squats' };
  FirstWorkoutTutorial: undefined;
};

export type TabParamList = {
  Home: undefined;
  Diary: undefined;
  Friends: undefined;
  Profile: undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator<TabParamList>();

// Tab Navigator Component
function MainTabs() {
  const insets = useSafeAreaInsets();
  
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: UI_COLORS.PRIMARY,
        tabBarInactiveTintColor: '#999',
        tabBarShowLabel: false,
        tabBarStyle: {
          backgroundColor: 'white',
          borderTopWidth: 1,
          borderTopColor: '#E0E0E0',
          paddingTop: 8,
          paddingBottom: Math.max(insets.bottom, 8),
          height: 60 + insets.bottom,
        },
      }}
    >
      <Tab.Screen
        name="Home"
        component={HomeScreen}
        options={{
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="home-outline" size={24} color={color} />
          ),
        }}
      />
      <Tab.Screen
        name="Diary"
        component={DiaryScreen}
        options={{
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="book-outline" size={24} color={color} />
          ),
        }}
      />
      <Tab.Screen
        name="Friends"
        component={FriendsScreen}
        options={{
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="people-outline" size={24} color={color} />
          ),
        }}
      />
      <Tab.Screen
        name="Profile"
        component={ProfileScreen}
        options={{
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="person-outline" size={24} color={color} />
          ),
        }}
      />
    </Tab.Navigator>
  );
}

function AppNavigator() {
  const { isAuthenticated, loading, user } = useAuth();
  const navigationRef = React.useRef<any>(null);
  const [isNavigationReady, setIsNavigationReady] = React.useState(false);
  const [hasCheckedOnboarding, setHasCheckedOnboarding] = React.useState(false);
  const [showOnboarding, setShowOnboarding] = React.useState(false);
  const pendingDeepLinkRef = React.useRef<string | null>(null);
  const isProcessingDeepLinkRef = React.useRef<boolean>(false);
  
  // ========== FIX: Add state for pending password reset ==========
  const [pendingPasswordReset, setPendingPasswordReset] = React.useState<{
    token: string;
    tokenType: 'access_token' | 'hash';
  } | null>(null);
  const deepLinkProcessedTimeRef = React.useRef<number>(0);

  // Check onboarding status on mount
  useEffect(() => {
    const checkOnboarding = () => {
      const onboardingComplete = isOnboardingComplete();
      setShowOnboarding(!onboardingComplete);
      setHasCheckedOnboarding(true);
    };
    checkOnboarding();
  }, []);

  // Handle deep links - MANUAL HANDLING ONLY (React Navigation linking disabled)
  useEffect(() => {
    const handleURL = (url: string | null) => {
      if (!url) {
        console.log('[App] No URL to process');
        return;
      }

      console.log('[App] 🔗 Deep link received:', url);
      
      // Set processing flag immediately to block auth navigation
      isProcessingDeepLinkRef.current = true;
      
      // Always try to process, even if navigation isn't ready (will retry)
      if (isNavigationReady) {
        handleDeepLink(url);
      } else {
        console.log('[App] Storing pending deep link');
        pendingDeepLinkRef.current = url;
      }
    };

    // Handle initial URL (when app is opened from a link)
    // Process this IMMEDIATELY to set flags before auth navigation runs
    Linking.getInitialURL()
      .then((url) => {
        console.log('[App] getInitialURL() result:', url);
        if (url) {
          // Set processing flag immediately
          isProcessingDeepLinkRef.current = true;
          handleURL(url);
        }
      })
      .catch((error) => {
        console.error('[App] Error getting initial URL:', error);
      });

    // Handle URLs when app is already running
    const subscription = Linking.addEventListener('url', (event) => {
      console.log('[App] 🔗 Deep link event received:', event.url);
      handleURL(event.url);
    });

    return () => {
      subscription.remove();
    };
  }, [isNavigationReady]);

  // Process pending deep link when navigation becomes ready
  useEffect(() => {
    if (isNavigationReady && pendingDeepLinkRef.current) {
      const pendingUrl = pendingDeepLinkRef.current;
      pendingDeepLinkRef.current = null;
      handleDeepLink(pendingUrl);
    }
  }, [isNavigationReady]);

  const handleDeepLink = (url: string, retryCount = 0) => {
    console.log('[App] Processing deep link:', url);
    
    // Check if navigation is ready
    if (!navigationRef.current) {
      console.warn('[App] Navigation ref not ready, retrying...');
      if (retryCount < 10) {
        setTimeout(() => handleDeepLink(url, retryCount + 1), 300);
      } else {
        console.error('[App] Navigation ref not ready after 10 retries');
        Alert.alert('Error', 'App is still loading. Please try again.');
      }
      return;
    }
    
    // Set flag to prevent auth state navigation from overriding
    isProcessingDeepLinkRef.current = true;
    
    try {
      // Handle custom scheme URLs (workouttracker://...)
      if (url.startsWith('workouttracker://')) {
        console.log('[App] Custom scheme URL detected');
        
        // Extract path and fragment
        const urlMatch = url.match(/workouttracker:\/\/([^#?]+)([#?].*)?/);
        if (!urlMatch) {
          console.warn('[App] Could not parse custom scheme URL');
          isProcessingDeepLinkRef.current = false;
          return;
        }
        
        const path = urlMatch[1];
        const fragment = urlMatch[2] || '';
        
        console.log('[App] Parsed - path:', path, 'fragment:', fragment);
        
        // DEPRECATED: Deep linking for password reset is deprecated in favor of 6-digit codes
        // Keeping for backward compatibility with existing links
        // TODO: Remove after migration period
        if (path.includes('reset-password')) {
          console.log('[App] ⚠️ Deprecated password reset deep link detected - redirecting to ForgotPassword');
          // Redirect to forgot password screen instead
          if (navigationRef.current) {
            navigationRef.current.navigate('ForgotPassword');
          }
          isProcessingDeepLinkRef.current = false;
          Alert.alert(
            'Password Reset',
            'Please use the 6-digit code verification system. Enter your email to receive a code.',
            [{ text: 'OK' }]
          );
          return;
        }
        
        // DEPRECATED: Deep linking for email verification is deprecated in favor of 6-digit codes
        // Keeping for backward compatibility with existing links
        // TODO: Remove after migration period
        if (path.includes('verify-email') || path.includes('confirm')) {
          console.log('[App] ⚠️ Deprecated email verification deep link detected');
          // Try to extract email from token if possible, otherwise redirect to login
          if (navigationRef.current) {
            navigationRef.current.navigate('Login');
          }
          isProcessingDeepLinkRef.current = false;
          Alert.alert(
            'Email Verification',
            'Please use the 6-digit code verification system. Check your email for the code.',
            [{ text: 'OK' }]
          );
          return;
        }
      }
      
      // Handle standard URLs (from web redirects)
      let urlObj: URL | null = null;
      try {
        urlObj = new URL(url);
      } catch (e) {
        try {
          if (url.startsWith('workouttracker://')) {
            console.log('[App] Custom scheme already handled above');
            isProcessingDeepLinkRef.current = false;
            return;
          } else {
            urlObj = new URL(url.startsWith('http') ? url : `https://${url}`);
          }
        } catch (e2) {
          console.warn('[App] Could not parse URL:', e, e2);
          isProcessingDeepLinkRef.current = false;
          return;
        }
      }

      if (!urlObj) {
        console.warn('[App] urlObj is null after parsing');
        isProcessingDeepLinkRef.current = false;
        return;
      }

      const path = urlObj.pathname || urlObj.hostname;
      const hostname = urlObj.hostname || '';
      const params = new URLSearchParams(urlObj.search);
      const hashString = urlObj.hash.substring(1);
      const hashParams = new URLSearchParams(hashString);
      
      if (__DEV__) {
        console.log('[App] Parsed URL - Hostname:', hostname, 'Path:', path);
      }

      // DEPRECATED: Supabase web URL handling for password reset/email verification
      // These are now handled via 6-digit codes
      // Keeping for backward compatibility - redirects users to new flow
      if (hostname.includes('supabase.co') && (path.includes('/auth/v1/verify') || path.includes('/auth/v1'))) {
        console.log('[App] ⚠️ Deprecated Supabase web URL detected - redirecting to new code-based flow');
        
        const type = params.get('type') || 'recovery';
        
        if (type === 'recovery') {
          // Password reset - redirect to forgot password
          if (navigationRef.current) {
            navigationRef.current.navigate('ForgotPassword');
          }
          Alert.alert(
            'Password Reset',
            'Please use the 6-digit code verification system. Enter your email to receive a code.',
            [{ text: 'OK' }]
          );
        } else {
          // Email verification - redirect to login
          if (navigationRef.current) {
            navigationRef.current.navigate('Login');
          }
          Alert.alert(
            'Email Verification',
            'Please use the 6-digit code verification system. Check your email for the code.',
            [{ text: 'OK' }]
          );
        }
        
        isProcessingDeepLinkRef.current = false;
        return;
      }

      // DEPRECATED: Other password reset formats
      // Redirecting to new code-based flow
      if (path.includes('reset-password') || url.includes('reset-password')) {
        console.log('[App] ⚠️ Deprecated password reset deep link detected - redirecting to ForgotPassword');
        if (navigationRef.current) {
          navigationRef.current.navigate('ForgotPassword');
        }
        Alert.alert(
          'Password Reset',
          'Please use the 6-digit code verification system. Enter your email to receive a code.',
          [{ text: 'OK' }]
        );
        isProcessingDeepLinkRef.current = false;
        return;
      }
      
      // DEPRECATED: Email verification formats
      // Redirecting to new code-based flow
      if (path.includes('verify-email') || url.includes('verify-email') || url.includes('confirm')) {
        console.log('[App] ⚠️ Deprecated email verification deep link detected - redirecting to Login');
        if (navigationRef.current) {
          navigationRef.current.navigate('Login');
        }
        Alert.alert(
          'Email Verification',
          'Please use the 6-digit code verification system. Check your email for the code.',
          [{ text: 'OK' }]
        );
        isProcessingDeepLinkRef.current = false;
        return;
      }
      
      // No matching deep link pattern
      isProcessingDeepLinkRef.current = false;
    } catch (error) {
      console.error('[App] Error parsing deep link:', error);
      isProcessingDeepLinkRef.current = false;
      Alert.alert('Error', 'Failed to process the link. Please try again.');
    }
  };

  const handleEmailVerification = async (token: string, type: string, tokenType: 'access_token' | 'hash' = 'access_token') => {
    try {
      const { authService } = await import('./src/services/AuthService');
      const result = await authService.verifyEmail(token, tokenType);
      
      if (result.success) {
        Alert.alert('Success', 'Your email has been verified! You can now log in.');
        if (navigationRef.current) {
          navigationRef.current.navigate('Login');
        }
      } else {
        Alert.alert('Error', result.error || 'Email verification failed. The link may have expired.');
      }
    } catch (error) {
      console.error('[App] Email verification error:', error);
      Alert.alert('Error', 'Failed to verify email');
    }
  };

  // Helper function to check if user's email is verified
  const checkEmailVerified = async (userId: string): Promise<boolean> => {
    try {
      const { data, error } = await supabase
        .from('users')
        .select('email_verified')
        .eq('id', userId)
        .single();
      
      if (error) {
        console.log('[App] Error checking email_verified:', error.message, error.code);
        // If column doesn't exist or other error, assume not verified for safety
        return false;
      }
      
      if (!data) {
        console.log('[App] No user data found for email_verified check');
        return false;
      }
      
      // Explicitly check for true (handle null, false, undefined)
      const isVerified = data.email_verified === true;
      console.log('[App] email_verified check result:', isVerified, 'raw value:', data.email_verified);
      return isVerified;
    } catch (error) {
      console.error('[App] Exception checking email_verified:', error);
      // On any exception, assume not verified for safety
      return false;
    }
  };

  // ========== FIX: Updated auth state navigation effect ==========
  useEffect(() => {
    // Add a small delay to allow deep links to process first
    const timeoutId = setTimeout(async () => {
      // Don't override navigation if we're processing a deep link
      if (isProcessingDeepLinkRef.current) {
        console.log('[App] 🚫 Auth navigation blocked: deep link processing');
        return;
      }
      
      // Don't override if we have a pending password reset
      if (pendingPasswordReset) {
        console.log('[App] 🚫 Auth navigation blocked: pending password reset');
        return;
      }
      
      // Don't override if we just processed a deep link (within last 10 seconds)
      const timeSinceDeepLink = Date.now() - deepLinkProcessedTimeRef.current;
      if (timeSinceDeepLink < 10000 && deepLinkProcessedTimeRef.current > 0) {
        console.log('[App] 🚫 Auth navigation blocked: recent deep link', timeSinceDeepLink, 'ms ago');
        return;
      }

      if (!loading && navigationRef.current && isNavigationReady) {
        const currentRoute = navigationRef.current.getCurrentRoute();
        const currentRouteName = currentRoute?.name;
        
        console.log('[App] Auth state check - isAuthenticated:', isAuthenticated, 'currentRoute:', currentRouteName);
        
        // NEVER navigate away from these screens regardless of auth state
        const protectedScreens = ['ResetPassword', 'FirstWorkoutTutorial', 'Onboarding', 'EnterCode'];
        if (protectedScreens.includes(currentRouteName || '')) {
          console.log('[App] ✅ On protected screen, staying put:', currentRouteName);
          return;
        }
        
        if (isAuthenticated && user) {
          // If user is already on EnterCode screen, don't check or navigate - let them stay there
          if (currentRouteName === 'EnterCode') {
            console.log('[App] User is on EnterCode screen, staying put');
            return;
          }
          
          // If user is on SignUp screen, let SignUpScreen handle navigation
          // SignUpScreen will navigate to EnterCode with the password parameter
          if (currentRouteName === 'SignUp') {
            console.log('[App] User is on SignUp screen (signup in progress), staying put');
            return;
          }
          
          // Only check email_verified when user is on auth screens that need redirection
          // This avoids unnecessary database queries when user is navigating normally
          const authScreensToRedirectFrom = ['Login', 'ForgotPassword'];
          if (authScreensToRedirectFrom.includes(currentRouteName || '')) {
            // Check if email is verified before redirecting to MainTabs
            const verified = await checkEmailVerified(user.id);
            console.log('[App] Email verification status:', verified, 'for user:', user.id);
            
            if (!verified) {
              // Not verified → EnterCode screen
              console.log('[App] User not verified, redirecting to EnterCode');
              navigationRef.current.reset({
                index: 0,
                routes: [{ 
                  name: 'EnterCode', 
                  params: { 
                    email: user.email || '',
                    type: 'email_verification' 
                  } 
                }],
              });
              return;
            }
            
            // User is verified - redirect from auth screen to MainTabs
            console.log('[App] Authenticated and verified user on auth screen, navigating to MainTabs');
            navigationRef.current.navigate('MainTabs');
          }
          // If user is on any other screen (MainTabs, Camera, etc.), do nothing - let them navigate freely
        } else {
          // Not authenticated - require signup after onboarding
          // Check if onboarding is needed
          if (!isOnboardingComplete() && currentRouteName !== 'Onboarding' && currentRouteName !== 'FirstWorkoutTutorial') {
            console.log('[App] Onboarding not complete, navigating to Onboarding');
            navigationRef.current.reset({
              index: 0,
              routes: [{ name: 'Onboarding' }],
            });
            return;
          }
          
          // After onboarding, user must sign up - no guest access
          const allowedUnauthScreens = ['Login', 'SignUp', 'ForgotPassword', 'ResetPassword', 'Onboarding', 'FirstWorkoutTutorial', 'EnterCode', 'SetNewPassword'];
          if (!allowedUnauthScreens.includes(currentRouteName || '')) {
            // If onboarding is complete, redirect to SignUp (mandatory)
            if (isOnboardingComplete()) {
              console.log('[App] Onboarding complete but not authenticated, navigating to SignUp');
              navigationRef.current.reset({
                index: 0,
                routes: [{ name: 'SignUp' }],
              });
            } else {
              // Otherwise, go to Login
              console.log('[App] Not authenticated and onboarding incomplete, navigating to Login');
              navigationRef.current.reset({
                index: 0,
                routes: [{ name: 'Login' }],
              });
            }
          }
        }
      }
    }, 100); // 100ms delay to allow deep links to process first
    
    return () => clearTimeout(timeoutId);
  }, [isAuthenticated, loading, isNavigationReady, pendingPasswordReset, user]);

  // Clear pending reset when navigating away from ResetPassword
  useEffect(() => {
    if (!isNavigationReady || !navigationRef.current) return;
    
    const checkRoute = () => {
      const currentRoute = navigationRef.current?.getCurrentRoute();
      if (currentRoute?.name !== 'ResetPassword' && pendingPasswordReset) {
        console.log('[App] Cleared pending password reset');
        setPendingPasswordReset(null);
        deepLinkProcessedTimeRef.current = 0;
      }
    };

    // Check periodically
    const interval = setInterval(checkRoute, 1000);
    return () => clearInterval(interval);
  }, [isNavigationReady, pendingPasswordReset]);

  const linking = {
    prefixes: ['workouttracker://'],
    config: {
      screens: {
        Login: 'login',
        SignUp: 'signup',
        ForgotPassword: 'forgot-password',
      },
    },
  };

  // ========== SPLASH SCREEN GATE ==========
  // Show splash screen while auth state is being determined
  // This prevents the Login screen from flashing before redirecting to MainTabs
  // NOTE: Must be AFTER all hooks to comply with Rules of Hooks
  if (loading || !hasCheckedOnboarding) {
    return (
      <View style={{ 
        flex: 1, 
        justifyContent: 'center', 
        alignItems: 'center', 
        backgroundColor: UI_COLORS.PRIMARY 
      }}>
        <ActivityIndicator size="large" color="white" />
      </View>
    );
  }
  // ========== END SPLASH SCREEN GATE ==========

  return (
    <NavigationContainer
      ref={navigationRef}
      linking={linking}
      onReady={() => {
        console.log('[App] Navigation ready');
        setIsNavigationReady(true);
        if (pendingDeepLinkRef.current) {
          const pendingUrl = pendingDeepLinkRef.current;
          pendingDeepLinkRef.current = null;
          setTimeout(() => {
            handleDeepLink(pendingUrl);
          }, 100);
        }
      }}
      onStateChange={(state) => {
        if (state) {
          const route = navigationRef.current?.getCurrentRoute();
          console.log('[App] Navigation state changed. Current route:', route?.name);
          if (route?.name === 'ResetPassword') {
            console.log('[App] ✅ ResetPassword screen is active');
            console.log('[App] Route params:', route.params);
          }
        }
      }}
    >
      <Stack.Navigator
        initialRouteName={
          showOnboarding 
            ? "Onboarding" 
            : isAuthenticated 
              ? "MainTabs" 
              : "Login"
        }
        screenOptions={{
          headerShown: false,
          animation: 'slide_from_right',
        }}
      >
        <Stack.Screen
          name="Onboarding"
          component={OnboardingScreen}
          options={{
            animation: 'fade',
            gestureEnabled: false,
          }}
        />
        <Stack.Screen
          name="Login"
          component={LoginScreen}
          options={{
            animation: 'fade',
          }}
        />
        <Stack.Screen
          name="SignUp"
          component={SignUpScreen}
          options={{
            animation: 'slide_from_right',
          }}
        />
        <Stack.Screen
          name="ForgotPassword"
          component={ForgotPasswordScreen}
          options={{
            title: 'Reset Password',
            animation: 'slide_from_right',
          }}
        />
        <Stack.Screen
          name="ResetPassword"
          component={ResetPasswordScreen}
          options={{
            title: 'Reset Password',
            animation: 'slide_from_right',
            gestureEnabled: false, // Prevent swipe back
          }}
        />
        <Stack.Screen
          name="EnterCode"
          component={EnterCodeScreen}
          options={{
            headerShown: false,
            animation: 'none',
            presentation: 'card',
          }}
        />
        <Stack.Screen
          name="SetNewPassword"
          component={SetNewPasswordScreen}
          options={{
            headerShown: false,
            animation: 'none',
            presentation: 'card',
            gestureEnabled: false,
          }}
        />
        <Stack.Screen
          name="MainTabs"
          component={MainTabs}
        />
        <Stack.Screen
          name="Camera"
          component={CameraScreen}
          options={{
            title: 'Record Workout',
            animation: 'slide_from_bottom',
            presentation: 'fullScreenModal',
          }}
        />
        <Stack.Screen
          name="WorkoutHistory"
          component={WorkoutHistoryScreen}
          options={{
            title: 'Workout History',
          }}
        />
        <Stack.Screen
          name="ChallengeMode"
          component={ChallengeModeScreen}
          options={{
            title: 'Challenge a Friend',
            presentation: 'modal',
          }}
        />
        <Stack.Screen
          name="DailyChallenge"
          component={DailyChallengeScreen}
          options={{
            title: 'Daily Challenge',
            presentation: 'modal',
          }}
        />
        <Stack.Screen
          name="ProfileInformation"
          component={ProfileInformationScreen}
          options={{
            animation: 'none',
            presentation: 'card',
          }}
        />
        <Stack.Screen
          name="ChangePassword"
          component={ChangePasswordScreen}
          options={{
            animation: 'none',
            presentation: 'card',
          }}
        />
        <Stack.Screen
          name="PhonePlacementGuide"
          component={PhonePlacementGuideScreen}
          options={{
            headerShown: false,
          }}
        />
        <Stack.Screen
          name="FirstWorkoutTutorial"
          component={FirstWorkoutTutorialScreen}
          options={{
            headerShown: false,
          }}
        />
        <Stack.Screen
          name="Notifications"
          component={NotificationsScreen}
          options={{
            animation: 'none',
            presentation: 'card',
          }}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

function App(): React.JSX.Element {
  // Lock app to portrait mode on startup
  useEffect(() => {
    Orientation.lockToPortrait();
  }, []);

  return (
    <SafeAreaProvider>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <AuthProvider>
          <AppNavigator />
        </AuthProvider>
      </GestureHandlerRootView>
    </SafeAreaProvider>
  );
}

export default App;
