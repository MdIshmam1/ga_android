import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  StatusBar,
  ScrollView,
  RefreshControl,
  TouchableOpacity,
  Image,
  TextInput,
  Alert,
  Modal,
  Dimensions,
  Switch,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from 'react-native-vector-icons/Ionicons';
import * as ImagePicker from 'react-native-image-picker';
import type { ImagePickerResponse, MediaType } from 'react-native-image-picker';
import ImagePickerLib from 'react-native-image-crop-picker';
import { UI_COLORS, EXERCISES } from '../utils/constants';
import { supabaseWorkoutService } from '../services/SupabaseWorkoutService';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../services/supabase';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../App';
import { profileCacheService } from '../services/ProfileCacheService';
import { AchievementsSkeleton, StreakSkeleton, ProfileHeaderSkeleton } from '../components/SkeletonLoader';
import { socialService } from '../services/SocialService';
import { parseLocalDate } from '../utils/dateUtils';

interface AchievementStats {
  exerciseId: string;
  exerciseName: string;
  runningTotal: number;
  oneSetMax: number;
  oneSetMaxDate: string | null;
  singleDayMax: number;
  singleDayMaxDate: string | null;
  lastUpdated: number;
}
import GradientBackground from '../components/GradientBackground';
import SwipeableScreen from '../components/SwipeableScreen';
import { authService } from '../services/AuthService';

type ProfileScreenNavigationProp = NativeStackNavigationProp<RootStackParamList>;

const ProfileScreen: React.FC = () => {
  const navigation = useNavigation<ProfileScreenNavigationProp>();
  const route = useRoute();
  const { isAuthenticated } = useAuth();
  const { user, signOut, refreshUser } = useAuth();
  const [achievements, setAchievements] = useState<AchievementStats[]>([]);
  const [dailyStreak, setDailyStreak] = useState<number>(0); // Using count from streak object
  const [longestStreak, setLongestStreak] = useState<number>(0);
  const [refreshing, setRefreshing] = useState(false);
  const [expandedAchievements, setExpandedAchievements] = useState<Set<string>>(new Set());
  const [showLongestStreakModal, setShowLongestStreakModal] = useState(false);
  const [longestStreakDates, setLongestStreakDates] = useState<{ startDate: string | null; endDate: string | null }>({ startDate: null, endDate: null });
  const [challengeWins, setChallengeWins] = useState<{ daily: number; vs: number; coop: number }>({
    daily: 0,
    vs: 0,
    coop: 0,
  });
  
  // Loading states for different sections
  const [isInitialLoad, setIsInitialLoad] = useState(true);
  const [isLoadingProfile, setIsLoadingProfile] = useState(true);
  const [isLoadingAchievements, setIsLoadingAchievements] = useState(true);
  
  // Track if we should reopen settings modal when returning from sub-screens
  const [shouldReopenSettings, setShouldReopenSettings] = useState(false);
  
  // Listen for when screen comes into focus to reopen settings if needed
  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', () => {
      if (shouldReopenSettings) {
        setSettingsModalVisible(true);
        setShouldReopenSettings(false);
      }
    });

    return unsubscribe;
  }, [shouldReopenSettings, navigation]);
  
  // User profile data
  const [height, setHeight] = useState<string>('');
  const [weight, setWeight] = useState<string>('');
  const [gender, setGender] = useState<string>('');
  const [age, setAge] = useState<string>('');
  const [profileImageUri, setProfileImageUri] = useState<string | null>(null);
  
  // Unit preferences - defaults: lbs for weight, ft/in for height
  const [weightUnit, setWeightUnit] = useState<'kg' | 'lbs'>('lbs');
  const [heightUnit, setHeightUnit] = useState<'cm' | 'ft'>('ft');
  
  // Height in feet/inches (when using ft unit)
  const [heightFeet, setHeightFeet] = useState<string>('');
  const [heightInches, setHeightInches] = useState<string>('');
  
  // Profile edit modal state
  const [profileEditModalVisible, setProfileEditModalVisible] = useState(false);
  
  // Image editor state removed - using built-in cropper
  
  // Edit modal state (for individual fields - keeping for backward compatibility)
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [editingField, setEditingField] = useState<'height' | 'weight' | 'gender' | null>(null);
  const [editValue, setEditValue] = useState<string>('');
  
  // Settings modal state
  const [settingsModalVisible, setSettingsModalVisible] = useState(false);
  
  // Profile Information modal state
  const [profileInfoModalVisible, setProfileInfoModalVisible] = useState(false);
  const [editUsername, setEditUsername] = useState<string>('');
  const [editEmail, setEditEmail] = useState<string>('');
  
  // Change Password modal state
  const [changePasswordModalVisible, setChangePasswordModalVisible] = useState(false);
  const [currentPassword, setCurrentPassword] = useState<string>('');
  const [newPassword, setNewPassword] = useState<string>('');
  const [confirmPassword, setConfirmPassword] = useState<string>('');
  
  // Notifications modal state
  const [notificationsModalVisible, setNotificationsModalVisible] = useState(false);
  const [notificationSettings, setNotificationSettings] = useState({
    challenges: true,
    reminders: true,
    achievements: true,
    workoutComplete: true,
    weeklySummary: false,
    friendActivity: true,
  });

  const username = user?.username || user?.email?.split('@')[0] || 'User';

  // Initialize cache service and load data when component mounts
  // Also reload when screen comes into focus using navigation.addListener for reliable refresh
  useEffect(() => {
    if (user?.id) {
      profileCacheService.initialize(user.id);
      loadProfileDataWithCache();
    }

    // Use navigation focus listener for reliable refresh when returning from other screens
    const unsubscribe = navigation.addListener('focus', () => {
      if (user?.id) {
        console.log('[ProfileScreen] Focus gained - invalidating cache and refreshing data');
        profileCacheService.initialize(user.id);
        // Invalidate cache to ensure fresh data is fetched on focus
        profileCacheService.invalidateCache();
        loadProfileDataWithCache();
      }
    });

    return unsubscribe;
  }, [user?.id, navigation]);

  /**
   * Load profile data using cache service - stale-while-revalidate pattern
   * Shows cached data instantly, refreshes in background
   */
  const loadProfileDataWithCache = async () => {
    try {
      const userId = user?.id || authService.getCurrentUser()?.id;
      if (!userId) return;

      // Check if we have any cached data (determines if we show skeleton)
      const hasCachedProfile = profileCacheService.hasCachedData('profile');
      const hasCachedAchievements = profileCacheService.hasCachedData('achievements');
      const hasCachedStreaks = profileCacheService.hasCachedData('streaks');

      // Show skeleton only on first load when no cache exists
      if (!hasCachedProfile) {
        setIsLoadingProfile(true);
      }
      if (!hasCachedAchievements) {
        setIsLoadingAchievements(true);
      }

      // Load profile from cache (instant) or fetch (shows skeleton)
      const profilePromise = profileCacheService.getProfile();
      const achievementsPromise = profileCacheService.getAchievements();
      const streaksPromise = profileCacheService.getStreaks();

      // Process profile data as it arrives
      profilePromise.then(({ data: profile }) => {
        if (profile) {
          applyProfileData(profile);
        }
        setIsLoadingProfile(false);
      });

      // Process achievements as they arrive
      achievementsPromise.then(({ data: stats }) => {
        setAchievements(stats);
        // Debug: Log achievements with dates
        if (__DEV__) {
          console.log('[ProfileScreen] Initial achievements loaded:', stats);
          stats.forEach(ach => {
            console.log(`[ProfileScreen] ${ach.exerciseName}: oneSetMaxDate=${ach.oneSetMaxDate}, singleDayMaxDate=${ach.singleDayMaxDate}`);
          });
        }
        setIsLoadingAchievements(false);
      });

      // Process streaks as they arrive
      streaksPromise.then(({ data: streaks }) => {
        const streakCount = streaks.isFrozen ? streaks.lastStreakCount : streaks.current;
        setDailyStreak(streakCount);
        setLongestStreak(streaks.longest);
      });

      // Wait for all to complete
      await Promise.all([profilePromise, achievementsPromise, streaksPromise]);
      setIsInitialLoad(false);

    } catch (error) {
      console.error('[ProfileScreen] Error loading profile data:', error);
      setIsLoadingProfile(false);
      setIsLoadingAchievements(false);
      setIsInitialLoad(false);
    }
  };

  /**
   * Apply profile data to state (handles unit conversions)
   */
  const applyProfileData = (data: { height: number | null; weight: number | null; gender: string | null; age: number | null; avatar_url: string | null }) => {
    // Load height (stored in cm in database) - convert to user's preferred unit
    if (data.height) {
      if (heightUnit === 'cm') {
        setHeight(data.height.toFixed(1));
        setHeightFeet('');
        setHeightInches('');
      } else {
        const totalInches = data.height / 2.54;
        const feet = Math.floor(totalInches / 12);
        const inches = Math.round(totalInches % 12);
        setHeight('');
        setHeightFeet(feet.toString());
        setHeightInches(inches.toString());
      }
    } else {
      setHeight('');
      setHeightFeet('');
      setHeightInches('');
    }
    
    // Load weight (stored in kg in database) - convert to user's preferred unit
    if (data.weight) {
      const weightInPreferredUnit = weightUnit === 'lbs' 
        ? (data.weight / 0.453592).toFixed(1) 
        : data.weight.toFixed(1);
      setWeight(weightInPreferredUnit);
    } else {
      setWeight('');
    }
    
    setGender(data.gender || '');
    setAge(data.age ? `${data.age}` : '');
    setProfileImageUri(data.avatar_url || null);
  };

  /**
   * Force refresh all data (for pull-to-refresh)
   */
  const loadProfileData = async () => {
    try {
      const userId = user?.id || authService.getCurrentUser()?.id;
      if (!userId) return;

      // Invalidate cache and force fresh fetch
      profileCacheService.invalidateCache();

      const [profileResult, achievementsResult, streaksResult] = await Promise.all([
        profileCacheService.getProfile(true),
        profileCacheService.getAchievements(true),
        profileCacheService.getStreaks(true),
      ]);

      if (profileResult.data) {
        applyProfileData(profileResult.data);
      }
      setAchievements(achievementsResult.data);
      // Debug: Log achievements with dates
      if (__DEV__) {
        console.log('[ProfileScreen] Loaded achievements:', achievementsResult.data);
        achievementsResult.data.forEach(ach => {
          console.log(`[ProfileScreen] ${ach.exerciseName}: oneSetMaxDate=${ach.oneSetMaxDate}, singleDayMaxDate=${ach.singleDayMaxDate}`);
        });
      }
      const streakCount = streaksResult.data.isFrozen ? streaksResult.data.lastStreakCount : streaksResult.data.current;
      setDailyStreak(streakCount);
      setLongestStreak(streaksResult.data.longest);

      // Load challenge wins
      try {
        await socialService.initialize(userId);
        const wins = await socialService.getChallengeWins(userId);
        setChallengeWins(wins);
      } catch (winsError) {
        console.error('[ProfileScreen] Error loading challenge wins:', winsError);
      }

    } catch (error) {
      console.error('[ProfileScreen] Error loading profile data:', error);
    }
  };

  const toggleAchievement = (achievementType: string) => {
    setExpandedAchievements(prev => {
      const newSet = new Set(prev);
      if (newSet.has(achievementType)) {
        newSet.delete(achievementType);
      } else {
        newSet.add(achievementType);
      }
      return newSet;
    });
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await loadProfileData();
    setRefreshing(false);
  };

  const getAchievementForExercise = (exerciseId: string): AchievementStats | null => {
    return achievements.find(a => a.exerciseId === exerciseId) || null;
  };

  /**
   * Fetch the start and end dates of the longest streak
   */
  const fetchLongestStreakDates = async () => {
    try {
      if (!user?.id) return;

      // Get all completion dates for the user, ordered by date
      const { data: completions, error } = await supabase
        .from('daily_challenge_completions')
        .select('completion_date')
        .eq('user_id', user.id)
        .order('completion_date', { ascending: true });

      if (error) throw error;
      if (!completions || completions.length === 0) {
        setLongestStreakDates({ startDate: null, endDate: null });
        return;
      }

      // Work with date strings directly (YYYY-MM-DD format, no timezone issues)
      const dateStrings = completions.map(c => c.completion_date).sort();
      let longestStreakStart: string | null = null;
      let longestStreakEnd: string | null = null;
      let currentStreakStart: string = dateStrings[0];
      let currentStreakEnd: string = dateStrings[0];
      let longestLength = 1;
      let currentLength = 1;

      for (let i = 1; i < dateStrings.length; i++) {
        const prevDateStr = dateStrings[i - 1];
        const currentDateStr = dateStrings[i];
        
        // Parse dates in local timezone for comparison
        const prevDate = parseLocalDate(prevDateStr);
        const currentDate = parseLocalDate(currentDateStr);
        const daysDiff = Math.floor((currentDate.getTime() - prevDate.getTime()) / (1000 * 60 * 60 * 24));

        if (daysDiff === 1) {
          // Consecutive day - continue streak
          currentStreakEnd = currentDateStr;
          currentLength++;
        } else {
          // Gap in streak - check if this was the longest
          if (currentLength > longestLength) {
            longestLength = currentLength;
            longestStreakStart = currentStreakStart;
            longestStreakEnd = currentStreakEnd;
          }
          // Start new streak
          currentStreakStart = currentDateStr;
          currentStreakEnd = currentDateStr;
          currentLength = 1;
        }
      }

      // Check final streak
      if (currentLength > longestLength) {
        longestStreakStart = currentStreakStart;
        longestStreakEnd = currentStreakEnd;
      }

      // Dates are already in YYYY-MM-DD format
      setLongestStreakDates({
        startDate: longestStreakStart,
        endDate: longestStreakEnd,
      });
    } catch (error) {
      console.error('[ProfileScreen] Error fetching longest streak dates:', error);
      setLongestStreakDates({ startDate: null, endDate: null });
    }
  };

  const handleLongestStreakPress = async () => {
    await fetchLongestStreakDates();
    setShowLongestStreakModal(true);
  };

  const formatValue = (exerciseId: string, value: number): string => {
    return value.toString();
  };

  const handleEditField = (field: 'height' | 'weight' | 'gender') => {
    setEditingField(field);
    if (field === 'height') {
      setEditValue(height);
    } else if (field === 'weight') {
      setEditValue(weight);
    } else {
      setEditValue(gender);
    }
    setEditModalVisible(true);
  };

  const handleSaveField = async () => {
    if (!editingField) return;

    try {
      const updates: { height?: number; weight?: number; gender?: string } = {};
      
      if (editingField === 'height') {
        const heightNum = parseFloat(editValue);
        if (isNaN(heightNum) || heightNum <= 0) {
          Alert.alert('Invalid Input', 'Please enter a valid height (in cm)');
          return;
        }
        updates.height = heightNum;
      } else if (editingField === 'weight') {
        const weightNum = parseFloat(editValue);
        if (isNaN(weightNum) || weightNum <= 0) {
          Alert.alert('Invalid Input', 'Please enter a valid weight (in kg)');
          return;
        }
        updates.weight = weightNum;
      } else if (editingField === 'gender') {
        if (!editValue.trim()) {
          Alert.alert('Invalid Input', 'Please enter a gender');
          return;
        }
        updates.gender = editValue.trim();
      }

      const result = await authService.updateProfile(updates);
      
      if (result.success) {
        // Refresh user data in AuthContext to update UI
        await refreshUser();
        
        // Update local state
        if (editingField === 'height') {
          setHeight(editValue);
        } else if (editingField === 'weight') {
          setWeight(editValue);
        } else {
          setGender(editValue);
        }
        setEditModalVisible(false);
        setEditingField(null);
        setEditValue('');
      } else {
        Alert.alert('Error', result.error || 'Failed to update profile');
      }
    } catch (error) {
      console.error('[ProfileScreen] Error saving field:', error);
      Alert.alert('Error', 'Failed to save changes');
    }
  };

  const handleCancelEdit = () => {
    setEditModalVisible(false);
    setEditingField(null);
    setEditValue('');
  };

  // Unit conversion helpers
  const convertWeightToKg = (value: string, unit: 'kg' | 'lbs'): number => {
    const num = parseFloat(value);
    if (isNaN(num)) return 0;
    return unit === 'lbs' ? num * 0.453592 : num;
  };

  const convertWeightFromKg = (kg: number, unit: 'kg' | 'lbs'): string => {
    return unit === 'lbs' ? (kg / 0.453592).toFixed(1) : kg.toFixed(1);
  };

  const convertHeightToCm = (value: string, unit: 'cm' | 'ft', feet?: string, inches?: string): number => {
    if (unit === 'cm') {
      return parseFloat(value) || 0;
    } else {
      const ft = parseFloat(feet || '0') || 0;
      const inch = parseFloat(inches || '0') || 0;
      return (ft * 30.48) + (inch * 2.54);
    }
  };

  const convertHeightFromCm = (cm: number, unit: 'cm' | 'ft'): { value: string; feet?: string; inches?: string } => {
    if (unit === 'cm') {
      return { value: cm.toFixed(1) };
    } else {
      const totalInches = cm / 2.54;
      const feet = Math.floor(totalInches / 12);
      const inches = Math.round(totalInches % 12);
      return { value: '', feet: feet.toString(), inches: inches.toString() };
    }
  };

  // Image picker handler - opens cropper with circular overlay (has built-in pan/zoom)
  const handleImagePicker = () => {
    Alert.alert(
      'Select Profile Picture',
      'Choose an option',
      [
        {
          text: 'Camera',
          onPress: async () => {
            try {
              // First take/select the image
              const image = await ImagePickerLib.openCamera({
                width: 800,
                height: 800,
                cropping: false,
                compressImageQuality: 0.8,
                includeBase64: false,
              });
              
              if (image.path) {
                // Then open the cropper with circular overlay (has built-in pan/zoom)
                const croppedImage = await ImagePickerLib.openCropper({
                  path: image.path,
                  width: 400,
                  height: 400,
                  cropping: true,
                  cropperCircleOverlay: true,
                  compressImageQuality: 0.9,
                  includeBase64: false,
                  mediaType: 'photo',
                });
                
                if (croppedImage.path) {
                  setProfileImageUri(croppedImage.path);
                }
              }
            } catch (error: any) {
              if (error.message !== 'User cancelled image picker') {
                Alert.alert('Error', 'Failed to process image: ' + (error.message || 'Unknown error'));
              }
            }
          },
        },
        {
          text: 'Photo Library',
          onPress: async () => {
            try {
              // First select the image
              const image = await ImagePickerLib.openPicker({
                width: 800,
                height: 800,
                cropping: false,
                compressImageQuality: 0.8,
                includeBase64: false,
              });
              
              if (image.path) {
                // Then open the cropper with circular overlay (has built-in pan/zoom)
                const croppedImage = await ImagePickerLib.openCropper({
                  path: image.path,
                  width: 400,
                  height: 400,
                  cropping: true,
                  cropperCircleOverlay: true,
                  compressImageQuality: 0.9,
                  includeBase64: false,
                  mediaType: 'photo',
                });
                
                if (croppedImage.path) {
                  setProfileImageUri(croppedImage.path);
                }
              }
            } catch (error: any) {
              if (error.message !== 'User cancelled image picker') {
                Alert.alert('Error', 'Failed to process image: ' + (error.message || 'Unknown error'));
              }
            }
          },
        },
        { text: 'Cancel', style: 'cancel' },
      ]
    );
  };

  // Removed custom image editor - using react-native-image-crop-picker's built-in cropper
  // which already has pan/zoom and circular cropping

  // Upload image to Supabase storage
  const uploadProfileImage = async (imageUri: string): Promise<string | null> => {
    try {
      const { data: { user: authUser } } = await supabase.auth.getUser();
      if (!authUser) {
        console.error('[ProfileScreen] Upload failed: User not authenticated');
        throw new Error('User not authenticated');
      }

      // Check if it's a local file path (not a URL)
      // iOS paths can be: file:///... or /Users/... or /var/...
      // Android paths can be: file:///... or content://...
      const isLocalFile = !imageUri.startsWith('http://') && !imageUri.startsWith('https://');
      
      console.log('[ProfileScreen] Upload attempt:', { 
        imageUri: imageUri.substring(0, 100) + '...', 
        isLocalFile,
        userId: authUser.id 
      });

      if (isLocalFile) {
        // For React Native, read file using react-native-fs and convert to ArrayBuffer
        const RNFS = require('react-native-fs');
        
        // Normalize the path - remove file:// prefix if present for RNFS
        const normalizedPath = imageUri.startsWith('file://') 
          ? imageUri.replace('file://', '') 
          : imageUri;
        
        const fileExt = imageUri.split('.').pop()?.toLowerCase() || 'jpg';
        const fileName = `${authUser.id}-${Date.now()}.${fileExt}`;
        const filePath = fileName; // Store directly in bucket root

        // Determine content type
        const contentType = fileExt === 'png' ? 'image/png' : 'image/jpeg';

        console.log('[ProfileScreen] Reading file:', { normalizedPath, fileName, contentType });

        // Read file as base64
        const base64Data = await RNFS.readFile(normalizedPath, 'base64');
        
        console.log('[ProfileScreen] File read successfully, base64 length:', base64Data.length);
        
        // Convert base64 to Uint8Array for Supabase
        // Simple base64 decoder for React Native
        const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=';
        const base64 = base64Data.replace(/[^A-Za-z0-9\+\/]/g, '');
        const result = new Uint8Array(Math.floor(base64.length * 3 / 4));
        let i = 0;
        let j = 0;
        
        while (i < base64.length) {
          const enc1 = chars.indexOf(base64.charAt(i++));
          const enc2 = chars.indexOf(base64.charAt(i++));
          const enc3 = chars.indexOf(base64.charAt(i++));
          const enc4 = chars.indexOf(base64.charAt(i++));
          
          result[j++] = (enc1 << 2) | (enc2 >> 4);
          if (enc3 !== 64) result[j++] = ((enc2 & 15) << 4) | (enc3 >> 2);
          if (enc4 !== 64) result[j++] = ((enc3 & 3) << 6) | enc4;
        }

        console.log('[ProfileScreen] Uploading to Supabase storage:', { filePath, contentType, dataSize: result.length });

        // Upload to Supabase storage using Uint8Array
        const { data, error } = await supabase.storage
          .from('avatars')
          .upload(filePath, result, {
            contentType: contentType,
            upsert: true, // Replace if exists
            cacheControl: '3600',
          });

        if (error) {
          console.error('[ProfileScreen] Supabase storage upload error:', error);
          // If RLS error, provide helpful message
          if (error.message?.includes('row-level security') || error.message?.includes('policy')) {
            throw new Error('Storage permissions error. Please run the RLS migration SQL script.');
          }
          throw error;
        }

        console.log('[ProfileScreen] Upload successful:', data);

        // Get public URL
        const { data: urlData } = supabase.storage
          .from('avatars')
          .getPublicUrl(filePath);

        console.log('[ProfileScreen] Public URL:', urlData.publicUrl);
        return urlData.publicUrl;
      } else {
        // If it's already a URL (from previous upload), just return it
        console.log('[ProfileScreen] Image is already a URL, skipping upload');
        return imageUri;
      }
    } catch (error) {
      console.error('[ProfileScreen] Error uploading image:', error);
      Alert.alert('Error', 'Failed to upload profile picture. Please check storage permissions.');
      return null;
    }
  };

  // Save profile data from edit modal
  const handleSaveProfile = async () => {
    try {
      const updates: { height?: number | null; weight?: number | null; gender?: string | null; age?: number | null; avatar_url?: string | null } = {};
      
      // Convert and save weight (allow null to clear)
      if (weight && weight.trim()) {
        const weightKg = convertWeightToKg(weight, weightUnit);
        if (!isNaN(weightKg) && weightKg > 0) {
          updates.weight = weightKg;
        }
      } else {
        updates.weight = null; // Clear weight if empty
      }
      
      // Convert and save height (allow null to clear)
      if (heightUnit === 'cm' && height && height.trim()) {
        const heightCm = parseFloat(height);
        if (!isNaN(heightCm) && heightCm > 0) {
          updates.height = heightCm;
        } else {
          updates.height = null;
        }
      } else if (heightUnit === 'ft' && heightFeet && heightFeet.trim()) {
        const heightCm = convertHeightToCm('', 'ft', heightFeet, heightInches);
        if (!isNaN(heightCm) && heightCm > 0) {
          updates.height = heightCm;
        } else {
          updates.height = null;
        }
      } else {
        updates.height = null; // Clear height if empty
      }
      
      // Save gender (allow empty string to clear)
      updates.gender = gender && gender.trim() ? gender.trim() : null;
      
      // Save age (allow null to clear)
      if (age && age.trim()) {
        const ageNum = parseInt(age);
        if (!isNaN(ageNum) && ageNum > 0 && ageNum < 150) {
          updates.age = ageNum;
        } else {
          Alert.alert('Invalid Input', 'Please enter a valid age (1-150)');
          return;
        }
      } else {
        updates.age = null; // Clear age if empty
      }
      
      // Upload and save profile image (if uploaded)
      if (profileImageUri && !profileImageUri.startsWith('http')) {
        // Only upload if it's a local file (not already a URL)
        const uploadedUrl = await uploadProfileImage(profileImageUri);
        if (uploadedUrl) {
          updates.avatar_url = uploadedUrl;
        } else {
          // If upload failed, don't update avatar_url
          delete updates.avatar_url;
        }
      } else if (profileImageUri && profileImageUri.startsWith('http')) {
        // Already a URL, just save it
        updates.avatar_url = profileImageUri;
      } else {
        // No image - don't update (keep existing or null)
        // Don't set to null here to avoid clearing existing images unintentionally
      }

      // Only update if there are changes
      if (Object.keys(updates).length === 0) {
        setProfileEditModalVisible(false);
        return;
      }

      // Ensure authService is initialized with current user
      if (!authService.getCurrentUser() && user?.id) {
        await authService.initialize();
      }

      const result = await authService.updateProfile(updates);
      
      if (result.success) {
        // Refresh user data in AuthContext to update UI
        await refreshUser();
        
        // Reload profile data to ensure UI reflects saved changes
        await loadProfileData();
        setProfileEditModalVisible(false);
        Alert.alert('Success', 'Profile updated successfully');
      } else {
        Alert.alert('Error', result.error || 'Failed to update profile');
      }
    } catch (error) {
      console.error('[ProfileScreen] Error saving profile:', error);
      Alert.alert('Error', 'Failed to save changes');
    }
  };

  // Settings handlers
  const handleProfileInformation = () => {
    setShouldReopenSettings(true);
    setSettingsModalVisible(false);
    navigation.navigate('ProfileInformation');
  };

  const handleSaveProfileInfo = async () => {
    try {
      const updates: { username?: string; email?: string } = {};
      let hasChanges = false;

      // Check if username changed
      const currentUser = authService.getCurrentUser();
      if (editUsername.trim() !== currentUser?.username) {
        updates.username = editUsername.trim();
        hasChanges = true;
      }

      // Check if email changed
      if (editEmail.trim() !== currentUser?.email) {
        updates.email = editEmail.trim();
        hasChanges = true;
      }

      if (!hasChanges) {
        setProfileInfoModalVisible(false);
        return;
      }

      // Update username if changed
      if (updates.username) {
        const usernameResult = await authService.updateUsername(updates.username);
        if (!usernameResult.success) {
          Alert.alert('Error', usernameResult.error || 'Failed to update username');
          return;
        }
      }

      // Update email if changed
      if (updates.email) {
        const emailResult = await authService.updateEmail(updates.email);
        if (!emailResult.success) {
          Alert.alert('Error', emailResult.error || 'Failed to update email');
          return;
        }
      }

      // Refresh user data in AuthContext to update UI
      await refreshUser();

      setProfileInfoModalVisible(false);
      Alert.alert('Success', 'Profile information updated successfully');
    } catch (error) {
      console.error('[ProfileScreen] Error saving profile info:', error);
      Alert.alert('Error', 'Failed to update profile information');
    }
  };

  const handleChangePassword = () => {
    setShouldReopenSettings(true);
    setSettingsModalVisible(false);
    navigation.navigate('ChangePassword');
  };

  const handleSavePassword = async () => {
    try {
      // Validate inputs
      if (!currentPassword) {
        Alert.alert('Error', 'Please enter your current password');
        return;
      }

      if (!newPassword || newPassword.length < 6) {
        Alert.alert('Error', 'New password must be at least 6 characters');
        return;
      }

      if (newPassword !== confirmPassword) {
        Alert.alert('Error', 'New passwords do not match');
        return;
      }

      if (currentPassword === newPassword) {
        Alert.alert('Error', 'New password must be different from current password');
        return;
      }

      // Update password
      const result = await authService.updatePassword(currentPassword, newPassword);
      
      if (result.success) {
        setChangePasswordModalVisible(false);
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
        Alert.alert('Success', 'Password updated successfully');
      } else {
        Alert.alert('Error', result.error || 'Failed to update password');
      }
    } catch (error) {
      console.error('[ProfileScreen] Error changing password:', error);
      Alert.alert('Error', 'Failed to change password');
    }
  };

  const handleNotifications = () => {
    setShouldReopenSettings(true);
    setSettingsModalVisible(false);
    navigation.navigate('Notifications');
  };

  const handleSaveNotifications = async () => {
    try {
      // TODO: Save notification settings to backend/AsyncStorage
      // For now, just save locally
      console.log('Notification settings saved:', notificationSettings);
      setNotificationsModalVisible(false);
      Alert.alert('Success', 'Notification settings saved');
    } catch (error) {
      console.error('[ProfileScreen] Error saving notifications:', error);
      Alert.alert('Error', 'Failed to save notification settings');
    }
  };

  const toggleNotification = (key: keyof typeof notificationSettings) => {
    setNotificationSettings(prev => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const handleLogout = () => {
    Alert.alert(
      'Sign Out',
      'Are you sure you want to sign out?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Sign Out',
          style: 'destructive',
          onPress: async () => {
            try {
              console.log('[ProfileScreen] Sign out initiated');
              await signOut();
              console.log('[ProfileScreen] Sign out completed');
              
              // Explicitly navigate to Login screen after logout
              navigation.reset({
                index: 0,
                routes: [{ name: 'Login' }],
              });
            } catch (error) {
              console.error('[ProfileScreen] Sign out error:', error);
              Alert.alert('Error', 'Failed to sign out. Please try again.');
            }
          },
        },
      ]
    );
  };

  return (
    <GradientBackground>
      <SwipeableScreen currentTab="Profile">
        <SafeAreaView style={styles.container} edges={['top']}>
        <StatusBar barStyle="light-content" backgroundColor={UI_COLORS.PRIMARY} />
        
        {/* Header with Settings Icon */}
        <View style={styles.header}>
          <View style={styles.headerSpacer} />
          <Text style={styles.headerTitle}>Profile</Text>
          <TouchableOpacity
            style={styles.settingsButton}
            onPress={() => setSettingsModalVisible(true)}
            activeOpacity={0.7}
          >
            <Ionicons name="settings-outline" size={24} color={UI_COLORS.DARK} />
          </TouchableOpacity>
        </View>
        
        <ScrollView 
        style={styles.content} 
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        {/* Profile Section */}
        <View style={styles.profileSection}>
          <TouchableOpacity
            style={styles.profileHeader}
            onPress={() => setProfileEditModalVisible(true)}
            activeOpacity={0.7}
          >
            {/* Profile Picture */}
            <View style={styles.profilePictureContainer}>
              <View style={styles.profilePicture}>
                {profileImageUri ? (
                  <Image source={{ uri: profileImageUri }} style={styles.profilePictureImage} />
                ) : (
                  <Ionicons name="person" size={40} color={UI_COLORS.PRIMARY} />
                )}
              </View>
            </View>

            {/* Username and Streak */}
            <View style={styles.profileInfo}>
              <Text style={styles.username}>{username}</Text>
              <View style={styles.streakContainer}>
                <Ionicons name="flame" size={20} color={UI_COLORS.DANGER} />
                <Text style={styles.streakText}>{dailyStreak} day streak</Text>
              </View>
            </View>

            {/* Edit Icon */}
            <Ionicons name="chevron-forward" size={24} color={UI_COLORS.DARK} />
          </TouchableOpacity>
        </View>

        {/* Achievements Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Achievements</Text>
          
          {/* Longest Streak */}
          <TouchableOpacity
            style={styles.streakCard}
            onPress={handleLongestStreakPress}
            activeOpacity={0.7}
          >
            <View style={styles.streakHeader}>
              <Ionicons name="flame" size={24} color={UI_COLORS.DANGER} />
              <Text style={styles.streakLabel}>Longest Streak</Text>
            </View>
            <Text style={styles.streakValue}>{longestStreak} days</Text>
          </TouchableOpacity>

          {/* Running Totals */}
          <View style={[
            styles.achievementCard,
            !expandedAchievements.has('runningTotal') && styles.achievementCardCollapsed
          ]}>
            <TouchableOpacity
              style={[
                styles.achievementHeader,
                expandedAchievements.has('runningTotal') && styles.achievementHeaderExpanded
              ]}
              onPress={() => toggleAchievement('runningTotal')}
              activeOpacity={0.7}
            >
              <Text style={styles.exerciseName}>Running Totals</Text>
              <Ionicons
                name={expandedAchievements.has('runningTotal') ? 'chevron-up' : 'chevron-down'}
                size={20}
                color={UI_COLORS.DARK}
              />
            </TouchableOpacity>

            {expandedAchievements.has('runningTotal') && (
              <View style={styles.statsContainer}>
                {['pushup', 'squat'].map((exerciseId) => {
                  const achievement = getAchievementForExercise(exerciseId);
                  const value = achievement?.runningTotal || 0;
                  return (
                    <View key={exerciseId} style={styles.statItem}>
                      <Text style={styles.statLabel}>
                        {exerciseId === 'pushup' ? 'Push-up' : 'Squat'}
                      </Text>
                      <Text style={styles.statValue}>
                        {formatValue(exerciseId, value)}
                      </Text>
                    </View>
                  );
                })}
              </View>
            )}
          </View>

          {/* 1 Set Max */}
          <View style={[
            styles.achievementCard,
            !expandedAchievements.has('oneSetMax') && styles.achievementCardCollapsed
          ]}>
            <TouchableOpacity
              style={[
                styles.achievementHeader,
                expandedAchievements.has('oneSetMax') && styles.achievementHeaderExpanded
              ]}
              onPress={() => toggleAchievement('oneSetMax')}
              activeOpacity={0.7}
            >
              <Text style={styles.exerciseName}>1 Set Max</Text>
              <Ionicons
                name={expandedAchievements.has('oneSetMax') ? 'chevron-up' : 'chevron-down'}
                size={20}
                color={UI_COLORS.DARK}
              />
            </TouchableOpacity>

            {expandedAchievements.has('oneSetMax') && (
              <View style={styles.statsContainer}>
                {['pushup', 'squat'].map((exerciseId) => {
                  const achievement = getAchievementForExercise(exerciseId);
                  const value = achievement?.oneSetMax || 0;
                  const date = achievement?.oneSetMaxDate;
                  return (
                    <View key={exerciseId} style={styles.statItem}>
                      <Text style={styles.statLabel}>
                        {exerciseId === 'pushup' ? 'Push-up' : 'Squat'}
                      </Text>
                      {date && (
                        <Text style={styles.statDate}>
                          {parseLocalDate(date).toLocaleDateString('en-US', {
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                          })}
                        </Text>
                      )}
                      <Text style={[styles.statValue, value > 0 && styles.highlightValue]}>
                        {formatValue(exerciseId, value)}
                      </Text>
                    </View>
                  );
                })}
              </View>
            )}
          </View>

          {/* Single Day Max */}
          <View style={[
            styles.achievementCard,
            !expandedAchievements.has('singleDayMax') && styles.achievementCardCollapsed
          ]}>
            <TouchableOpacity
              style={[
                styles.achievementHeader,
                expandedAchievements.has('singleDayMax') && styles.achievementHeaderExpanded
              ]}
              onPress={() => toggleAchievement('singleDayMax')}
              activeOpacity={0.7}
            >
              <Text style={styles.exerciseName}>Single Day Max</Text>
              <Ionicons
                name={expandedAchievements.has('singleDayMax') ? 'chevron-up' : 'chevron-down'}
                size={20}
                color={UI_COLORS.DARK}
              />
            </TouchableOpacity>

            {expandedAchievements.has('singleDayMax') && (
              <View style={styles.statsContainer}>
                {['pushup', 'squat'].map((exerciseId) => {
                  const achievement = getAchievementForExercise(exerciseId);
                  const value = achievement?.singleDayMax || 0;
                  const date = achievement?.singleDayMaxDate;
                  return (
                    <View key={exerciseId} style={styles.statItem}>
                      <Text style={styles.statLabel}>
                        {exerciseId === 'pushup' ? 'Push-up' : 'Squat'}
                      </Text>
                      {date && (
                        <Text style={styles.statDate}>
                          {parseLocalDate(date).toLocaleDateString('en-US', {
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                          })}
                        </Text>
                      )}
                      <Text style={[styles.statValue, value > 0 && styles.highlightValue]}>
                        {formatValue(exerciseId, value)}
                      </Text>
                    </View>
                  );
                })}
              </View>
            )}
          </View>

          {/* Challenges Won */}
          <View style={[
            styles.achievementCard,
            !expandedAchievements.has('challengesWon') && styles.achievementCardCollapsed
          ]}>
            <TouchableOpacity
              style={[
                styles.achievementHeader,
                expandedAchievements.has('challengesWon') && styles.achievementHeaderExpanded
              ]}
              onPress={() => toggleAchievement('challengesWon')}
              activeOpacity={0.7}
            >
              <Text style={styles.exerciseName}>Challenges Won</Text>
              <Ionicons
                name={expandedAchievements.has('challengesWon') ? 'chevron-up' : 'chevron-down'}
                size={20}
                color={UI_COLORS.DARK}
              />
            </TouchableOpacity>

            {expandedAchievements.has('challengesWon') && (
              <View style={styles.statsContainer}>
                <View style={styles.statItem}>
                  <Text style={styles.statLabel}>Daily Challenge</Text>
                  <Text style={styles.statValue}>{challengeWins.daily}</Text>
                </View>
                <View style={styles.statItem}>
                  <Text style={styles.statLabel}>VS. Mode</Text>
                  <Text style={styles.statValue}>{challengeWins.vs}</Text>
                </View>
                <View style={styles.statItem}>
                  <Text style={styles.statLabel}>Co-op Mode</Text>
                  <Text style={styles.statValue}>{challengeWins.coop}</Text>
                </View>
              </View>
            )}
          </View>

          {/* Show skeleton on first load, empty state only after load completes with no data */}
          {isLoadingAchievements && isInitialLoad ? (
            <AchievementsSkeleton />
          ) : !isLoadingAchievements && achievements.length === 0 ? (
            <View style={styles.emptyState}>
              <Text style={styles.emptyStateText}>
                No achievements yet{'\n'}
                Complete workouts to see your stats here
              </Text>
            </View>
          ) : null}
        </View>
      </ScrollView>

      {/* Profile Edit Modal */}
      <Modal
        visible={profileEditModalVisible}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setProfileEditModalVisible(false)}
      >
        <View style={styles.profileEditModalOverlay}>
          <TouchableOpacity
            style={styles.profileEditModalBackdrop}
            activeOpacity={1}
            onPress={() => setProfileEditModalVisible(false)}
          />
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            style={styles.profileEditModalKeyboardView}
            keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 0}
          >
            <View style={styles.profileEditModalContent}>
            {/* Modal Header */}
            <View style={styles.profileEditModalHeader}>
              <Text style={styles.profileEditModalTitle}>Edit Profile</Text>
              <TouchableOpacity
                style={styles.profileEditModalCloseButton}
                onPress={() => setProfileEditModalVisible(false)}
                activeOpacity={0.7}
              >
                <Ionicons name="close" size={24} color={UI_COLORS.DARK} />
              </TouchableOpacity>
            </View>

            <ScrollView 
              style={styles.profileEditModalScroll} 
              contentContainerStyle={styles.profileEditModalScrollContent}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {/* Profile Picture Section */}
              <View style={styles.profileEditSection}>
                <Text style={styles.profileEditSectionTitle}>Profile Picture</Text>
                <TouchableOpacity
                  style={styles.profilePictureEditContainer}
                  onPress={handleImagePicker}
                  activeOpacity={0.7}
                >
                  <View style={styles.profilePictureEdit}>
                    {profileImageUri ? (
                      <Image source={{ uri: profileImageUri }} style={styles.profilePictureEditImage} />
                    ) : (
                      <Ionicons name="person" size={50} color={UI_COLORS.PRIMARY} />
                    )}
                    <View style={styles.profilePictureEditOverlay}>
                      <Ionicons name="camera" size={24} color="white" />
                    </View>
                  </View>
                </TouchableOpacity>
                <Text style={styles.profilePictureHint}>Tap to change photo</Text>
              </View>

              {/* Weight Section */}
              <View style={styles.profileEditSection}>
                <View style={styles.profileEditSectionHeader}>
                  <Text style={styles.profileEditSectionTitle}>Weight</Text>
                  <View style={styles.unitToggleContainer}>
                    <Text style={[styles.unitToggleLabel, weightUnit === 'lbs' && styles.unitToggleLabelActive]}>lbs</Text>
                    <Switch
                      value={weightUnit === 'kg'}
                      onValueChange={(value) => setWeightUnit(value ? 'kg' : 'lbs')}
                      trackColor={{ false: UI_COLORS.LIGHT, true: UI_COLORS.PRIMARY }}
                      thumbColor="white"
                    />
                    <Text style={[styles.unitToggleLabel, weightUnit === 'kg' && styles.unitToggleLabelActive]}>kg</Text>
                  </View>
                </View>
                <TextInput
                  style={styles.profileEditInput}
                  value={weight}
                  onChangeText={setWeight}
                  placeholder={`Enter weight in ${weightUnit}`}
                  placeholderTextColor="#999"
                  keyboardType="decimal-pad"
                />
              </View>

              {/* Height Section */}
              <View style={styles.profileEditSection}>
                <View style={styles.profileEditSectionHeader}>
                  <Text style={styles.profileEditSectionTitle}>Height</Text>
                  <View style={styles.unitToggleContainer}>
                    <Text style={[styles.unitToggleLabel, heightUnit === 'ft' && styles.unitToggleLabelActive]}>ft/in</Text>
                    <Switch
                      value={heightUnit === 'cm'}
                      onValueChange={(value) => setHeightUnit(value ? 'cm' : 'ft')}
                      trackColor={{ false: UI_COLORS.LIGHT, true: UI_COLORS.PRIMARY }}
                      thumbColor="white"
                    />
                    <Text style={[styles.unitToggleLabel, heightUnit === 'cm' && styles.unitToggleLabelActive]}>cm</Text>
                  </View>
                </View>
                {heightUnit === 'cm' ? (
                  <TextInput
                    style={styles.profileEditInput}
                    value={height}
                    onChangeText={setHeight}
                    placeholder="Enter height in cm"
                    placeholderTextColor="#999"
                    keyboardType="decimal-pad"
                  />
                ) : (
                  <View style={styles.heightInputRow}>
                    <View style={styles.heightInputContainer}>
                      <Text style={styles.heightInputLabel}>Feet</Text>
                      <TextInput
                        style={[styles.profileEditInput, styles.heightInput]}
                        value={heightFeet}
                        onChangeText={setHeightFeet}
                        placeholder="5"
                        placeholderTextColor="#999"
                        keyboardType="number-pad"
                      />
                    </View>
                    <View style={styles.heightInputContainer}>
                      <Text style={styles.heightInputLabel}>Inches</Text>
                      <TextInput
                        style={[styles.profileEditInput, styles.heightInput]}
                        value={heightInches}
                        onChangeText={setHeightInches}
                        placeholder="10"
                        placeholderTextColor="#999"
                        keyboardType="number-pad"
                      />
                    </View>
                  </View>
                )}
              </View>

              {/* Gender Section */}
              <View style={styles.profileEditSection}>
                <Text style={styles.profileEditSectionTitle}>Gender</Text>
                <View style={styles.genderOptionsEdit}>
                  {['Male', 'Female', 'Other'].map((option) => (
                    <TouchableOpacity
                      key={option}
                      style={[
                        styles.genderOptionEdit,
                        gender === option && styles.genderOptionEditSelected,
                      ]}
                      onPress={() => setGender(option)}
                    >
                      <Text
                        style={[
                          styles.genderOptionEditText,
                          gender === option && styles.genderOptionEditTextSelected,
                        ]}
                      >
                        {option}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              {/* Age Section */}
              <View style={styles.profileEditSection}>
                <Text style={styles.profileEditSectionTitle}>Age</Text>
                <TextInput
                  style={styles.profileEditInput}
                  value={age}
                  onChangeText={setAge}
                  placeholder="Enter your age"
                  placeholderTextColor="#999"
                  keyboardType="number-pad"
                />
              </View>

              {/* Save Button */}
              <TouchableOpacity
                style={styles.profileEditSaveButton}
                onPress={handleSaveProfile}
                activeOpacity={0.7}
              >
                <Text style={styles.profileEditSaveButtonText}>Save Changes</Text>
              </TouchableOpacity>
            </ScrollView>
            </View>
          </KeyboardAvoidingView>
        </View>
      </Modal>

      {/* Settings Modal */}
      <Modal
        visible={settingsModalVisible}
        transparent={true}
        animationType="none"
        onRequestClose={() => setSettingsModalVisible(false)}
      >
        <View style={styles.settingsModalOverlay}>
          <TouchableOpacity
            style={styles.settingsModalBackdrop}
            activeOpacity={1}
            onPress={() => setSettingsModalVisible(false)}
          />
          <View 
            style={styles.settingsModalContent}
            onStartShouldSetResponder={() => true}
            onMoveShouldSetResponder={() => true}
          >
            {/* Modal Header */}
            <View style={styles.settingsModalHeader}>
              <Text style={styles.settingsModalTitle}>Settings</Text>
              <TouchableOpacity
                style={styles.settingsModalCloseButton}
                onPress={() => setSettingsModalVisible(false)}
                activeOpacity={0.7}
              >
                <Ionicons name="close" size={24} color={UI_COLORS.DARK} />
              </TouchableOpacity>
            </View>

            <ScrollView 
              style={styles.settingsModalScroll} 
              contentContainerStyle={styles.settingsModalScrollContent}
              showsVerticalScrollIndicator={false}
            >
              {/* Profile Section */}
              <View style={styles.settingsSection}>
                <Text style={styles.settingsSectionHeader}>Profile</Text>
                
                {/* Profile Information */}
                <TouchableOpacity
                  style={styles.settingItem}
                  onPress={() => {
                    console.log('[ProfileScreen] Profile Information button pressed');
                    handleProfileInformation();
                  }}
                  activeOpacity={0.7}
                >
                  <View style={styles.settingContent}>
                    <View style={styles.settingLeft}>
                      <Ionicons name="person-outline" size={24} color={UI_COLORS.PRIMARY} />
                      <View style={styles.settingTextContainer}>
                        <Text style={styles.settingLabel}>Profile Information</Text>
                        <Text style={styles.settingNote}>Update your username and email</Text>
                      </View>
                    </View>
                    <Ionicons name="chevron-forward" size={20} color="#999" />
                  </View>
                </TouchableOpacity>

                {/* Change Password */}
                <TouchableOpacity
                  style={styles.settingItem}
                  onPress={() => {
                    console.log('[ProfileScreen] Change Password button pressed');
                    handleChangePassword();
                  }}
                  activeOpacity={0.7}
                >
                  <View style={styles.settingContent}>
                    <View style={styles.settingLeft}>
                      <Ionicons name="lock-closed-outline" size={24} color={UI_COLORS.PRIMARY} />
                      <View style={styles.settingTextContainer}>
                        <Text style={styles.settingLabel}>Change Password</Text>
                        <Text style={styles.settingNote}>Update your password</Text>
                      </View>
                    </View>
                    <Ionicons name="chevron-forward" size={20} color="#999" />
                  </View>
                </TouchableOpacity>

                {/* Notifications */}
                <TouchableOpacity
                  style={styles.settingItem}
                  onPress={handleNotifications}
                  activeOpacity={0.7}
                >
                  <View style={styles.settingContent}>
                    <View style={styles.settingLeft}>
                      <Ionicons name="notifications-outline" size={24} color={UI_COLORS.PRIMARY} />
                      <View style={styles.settingTextContainer}>
                        <Text style={styles.settingLabel}>Notifications</Text>
                        <Text style={styles.settingNote}>
                          Manage challenge alerts and daily reminders
                        </Text>
                      </View>
                    </View>
                    <Ionicons name="chevron-forward" size={20} color="#999" />
                  </View>
                </TouchableOpacity>
              </View>

              {/* Logout Button */}
              <TouchableOpacity
                style={styles.logoutButton}
                onPress={handleLogout}
                activeOpacity={0.7}
              >
                <Ionicons name="log-out-outline" size={24} color={UI_COLORS.DANGER} />
                <View style={styles.logoutTextContainer}>
                  <Text style={styles.logoutText}>Logout</Text>
                  <Text style={styles.logoutNote}>Sign out of your account</Text>
                </View>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Profile Information Modal */}
      <Modal
        visible={profileInfoModalVisible}
        transparent={true}
        animationType="slide"
        onRequestClose={() => {
          console.log('[ProfileScreen] Profile info modal onRequestClose');
          setProfileInfoModalVisible(false);
        }}
        onShow={() => console.log('[ProfileScreen] Profile info modal onShow - modal is visible!')}
      >
        <KeyboardAvoidingView
          style={styles.profileEditModalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 20}
        >
          <TouchableOpacity
            style={styles.profileEditModalBackdrop}
            activeOpacity={1}
            onPress={() => setProfileInfoModalVisible(false)}
          />
          <View style={styles.profileEditModalContent}>
            <View style={styles.profileEditModalHeader}>
              <Text style={styles.profileEditModalTitle}>Profile Information</Text>
              <TouchableOpacity
                style={styles.profileEditModalCloseButton}
                onPress={() => setProfileInfoModalVisible(false)}
                activeOpacity={0.7}
              >
                <Ionicons name="close" size={24} color={UI_COLORS.DARK} />
              </TouchableOpacity>
            </View>

            <ScrollView
              style={styles.profileEditModalScroll}
              contentContainerStyle={styles.profileEditModalScrollContent}
              showsVerticalScrollIndicator={false}
            >
              {/* Username Section */}
              <View style={styles.profileEditSection}>
                <Text style={styles.profileEditSectionTitle}>Username</Text>
                <TextInput
                  style={styles.profileEditInput}
                  value={editUsername}
                  onChangeText={setEditUsername}
                  placeholder="Enter username"
                  placeholderTextColor="#999"
                  autoCapitalize="none"
                  autoCorrect={false}
                />
                <Text style={styles.profileEditHint}>
                  3-20 characters, letters, numbers, and underscores only
                </Text>
              </View>

              {/* Email Section */}
              <View style={styles.profileEditSection}>
                <Text style={styles.profileEditSectionTitle}>Email</Text>
                <TextInput
                  style={styles.profileEditInput}
                  value={editEmail}
                  onChangeText={setEditEmail}
                  placeholder="Enter email"
                  placeholderTextColor="#999"
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                />
              </View>

              {/* Save Button */}
              <TouchableOpacity
                style={styles.profileEditSaveButton}
                onPress={handleSaveProfileInfo}
                activeOpacity={0.7}
              >
                <Text style={styles.profileEditSaveButtonText}>Save Changes</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Change Password Modal */}
      <Modal
        visible={changePasswordModalVisible}
        transparent={true}
        animationType="slide"
        onRequestClose={() => {
          console.log('[ProfileScreen] Change password modal onRequestClose');
          setChangePasswordModalVisible(false);
        }}
        onShow={() => console.log('[ProfileScreen] Change password modal onShow')}
      >
        <KeyboardAvoidingView
          style={styles.profileEditModalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 20}
        >
          <TouchableOpacity
            style={styles.profileEditModalBackdrop}
            activeOpacity={1}
            onPress={() => setChangePasswordModalVisible(false)}
          />
          <View style={styles.profileEditModalContent}>
            <View style={styles.profileEditModalHeader}>
              <Text style={styles.profileEditModalTitle}>Change Password</Text>
              <TouchableOpacity
                style={styles.profileEditModalCloseButton}
                onPress={() => setChangePasswordModalVisible(false)}
                activeOpacity={0.7}
              >
                <Ionicons name="close" size={24} color={UI_COLORS.DARK} />
              </TouchableOpacity>
            </View>

            <ScrollView
              style={styles.profileEditModalScroll}
              contentContainerStyle={styles.profileEditModalScrollContent}
              showsVerticalScrollIndicator={false}
            >
              {/* Current Password Section */}
              <View style={styles.profileEditSection}>
                <Text style={styles.profileEditSectionTitle}>Current Password</Text>
                <TextInput
                  style={styles.profileEditInput}
                  value={currentPassword}
                  onChangeText={setCurrentPassword}
                  placeholder="Enter current password"
                  placeholderTextColor="#999"
                  secureTextEntry
                  autoCapitalize="none"
                  autoCorrect={false}
                />
              </View>

              {/* New Password Section */}
              <View style={styles.profileEditSection}>
                <Text style={styles.profileEditSectionTitle}>New Password</Text>
                <TextInput
                  style={styles.profileEditInput}
                  value={newPassword}
                  onChangeText={setNewPassword}
                  placeholder="Enter new password"
                  placeholderTextColor="#999"
                  secureTextEntry
                  autoCapitalize="none"
                  autoCorrect={false}
                />
                <Text style={styles.profileEditHint}>
                  Must be at least 6 characters
                </Text>
              </View>

              {/* Confirm Password Section */}
              <View style={styles.profileEditSection}>
                <Text style={styles.profileEditSectionTitle}>Confirm New Password</Text>
                <TextInput
                  style={styles.profileEditInput}
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  placeholder="Confirm new password"
                  placeholderTextColor="#999"
                  secureTextEntry
                  autoCapitalize="none"
                  autoCorrect={false}
                />
              </View>

              {/* Save Button */}
              <TouchableOpacity
                style={styles.profileEditSaveButton}
                onPress={handleSavePassword}
                activeOpacity={0.7}
              >
                <Text style={styles.profileEditSaveButtonText}>Change Password</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Notifications Modal */}
      <Modal
        visible={notificationsModalVisible}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setNotificationsModalVisible(false)}
      >
        <View style={styles.profileEditModalOverlay}>
          <TouchableOpacity
            style={styles.profileEditModalBackdrop}
            activeOpacity={1}
            onPress={() => setNotificationsModalVisible(false)}
          />
          <View style={styles.profileEditModalContent}>
            <View style={styles.profileEditModalHeader}>
              <Text style={styles.profileEditModalTitle}>Notifications</Text>
              <TouchableOpacity
                style={styles.profileEditModalCloseButton}
                onPress={() => setNotificationsModalVisible(false)}
                activeOpacity={0.7}
              >
                <Ionicons name="close" size={24} color={UI_COLORS.DARK} />
              </TouchableOpacity>
            </View>

            <ScrollView
              style={styles.profileEditModalScroll}
              contentContainerStyle={styles.profileEditModalScrollContent}
              showsVerticalScrollIndicator={false}
            >
              {/* Challenge Notifications */}
              <View style={styles.notificationSettingItem}>
                <View style={styles.notificationSettingLeft}>
                  <Ionicons name="trophy-outline" size={24} color={UI_COLORS.PRIMARY} />
                  <View style={styles.notificationSettingText}>
                    <Text style={styles.notificationSettingLabel}>Challenges</Text>
                    <Text style={styles.notificationSettingNote}>
                      Get notified about new challenges and updates
                    </Text>
                  </View>
                </View>
                <Switch
                  value={notificationSettings.challenges}
                  onValueChange={() => toggleNotification('challenges')}
                  trackColor={{ false: '#ccc', true: UI_COLORS.PRIMARY }}
                  thumbColor="#fff"
                />
              </View>

              {/* Reminders */}
              <View style={styles.notificationSettingItem}>
                <View style={styles.notificationSettingLeft}>
                  <Ionicons name="time-outline" size={24} color={UI_COLORS.PRIMARY} />
                  <View style={styles.notificationSettingText}>
                    <Text style={styles.notificationSettingLabel}>Reminders</Text>
                    <Text style={styles.notificationSettingNote}>
                      Daily workout reminders
                    </Text>
                  </View>
                </View>
                <Switch
                  value={notificationSettings.reminders}
                  onValueChange={() => toggleNotification('reminders')}
                  trackColor={{ false: '#ccc', true: UI_COLORS.PRIMARY }}
                  thumbColor="#fff"
                />
              </View>

              {/* Achievements */}
              <View style={styles.notificationSettingItem}>
                <View style={styles.notificationSettingLeft}>
                  <Ionicons name="star-outline" size={24} color={UI_COLORS.PRIMARY} />
                  <View style={styles.notificationSettingText}>
                    <Text style={styles.notificationSettingLabel}>Achievements</Text>
                    <Text style={styles.notificationSettingNote}>
                      Notifications when you unlock achievements
                    </Text>
                  </View>
                </View>
                <Switch
                  value={notificationSettings.achievements}
                  onValueChange={() => toggleNotification('achievements')}
                  trackColor={{ false: '#ccc', true: UI_COLORS.PRIMARY }}
                  thumbColor="#fff"
                />
              </View>

              {/* Workout Complete */}
              <View style={styles.notificationSettingItem}>
                <View style={styles.notificationSettingLeft}>
                  <Ionicons name="checkmark-circle-outline" size={24} color={UI_COLORS.PRIMARY} />
                  <View style={styles.notificationSettingText}>
                    <Text style={styles.notificationSettingLabel}>Workout Complete</Text>
                    <Text style={styles.notificationSettingNote}>
                      Summary after completing workouts
                    </Text>
                  </View>
                </View>
                <Switch
                  value={notificationSettings.workoutComplete}
                  onValueChange={() => toggleNotification('workoutComplete')}
                  trackColor={{ false: '#ccc', true: UI_COLORS.PRIMARY }}
                  thumbColor="#fff"
                />
              </View>

              {/* Weekly Summary */}
              <View style={styles.notificationSettingItem}>
                <View style={styles.notificationSettingLeft}>
                  <Ionicons name="calendar-outline" size={24} color={UI_COLORS.PRIMARY} />
                  <View style={styles.notificationSettingText}>
                    <Text style={styles.notificationSettingLabel}>Weekly Summary</Text>
                    <Text style={styles.notificationSettingNote}>
                      Weekly progress and statistics
                    </Text>
                  </View>
                </View>
                <Switch
                  value={notificationSettings.weeklySummary}
                  onValueChange={() => toggleNotification('weeklySummary')}
                  trackColor={{ false: '#ccc', true: UI_COLORS.PRIMARY }}
                  thumbColor="#fff"
                />
              </View>

              {/* Friend Activity */}
              <View style={styles.notificationSettingItem}>
                <View style={styles.notificationSettingLeft}>
                  <Ionicons name="people-outline" size={24} color={UI_COLORS.PRIMARY} />
                  <View style={styles.notificationSettingText}>
                    <Text style={styles.notificationSettingLabel}>Friend Activity</Text>
                    <Text style={styles.notificationSettingNote}>
                      Updates from your friends
                    </Text>
                  </View>
                </View>
                <Switch
                  value={notificationSettings.friendActivity}
                  onValueChange={() => toggleNotification('friendActivity')}
                  trackColor={{ false: '#ccc', true: UI_COLORS.PRIMARY }}
                  thumbColor="#fff"
                />
              </View>

              {/* Save Button */}
              <TouchableOpacity
                style={styles.profileEditSaveButton}
                onPress={handleSaveNotifications}
                activeOpacity={0.7}
              >
                <Text style={styles.profileEditSaveButtonText}>Save Settings</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Edit Modal */}
      <Modal
        visible={editModalVisible}
        transparent={true}
        animationType="slide"
        onRequestClose={handleCancelEdit}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>
              Edit {editingField === 'height' ? 'Height' : editingField === 'weight' ? 'Weight' : 'Gender'}
            </Text>
            
            {editingField === 'gender' ? (
              <View style={styles.genderOptions}>
                {['Male', 'Female', 'Other'].map((option) => (
                  <TouchableOpacity
                    key={option}
                    style={[
                      styles.genderOption,
                      editValue === option && styles.genderOptionSelected,
                    ]}
                    onPress={() => setEditValue(option)}
                  >
                    <Text
                      style={[
                        styles.genderOptionText,
                        editValue === option && styles.genderOptionTextSelected,
                      ]}
                    >
                      {option}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            ) : (
              <TextInput
                style={styles.modalInput}
                value={editValue}
                onChangeText={setEditValue}
                placeholder={editingField === 'height' ? 'Enter height in cm' : 'Enter weight in kg'}
                placeholderTextColor="#999"
                keyboardType="numeric"
                autoFocus
              />
            )}

            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={[styles.modalButton, styles.modalButtonCancel]}
                onPress={handleCancelEdit}
              >
                <Text style={styles.modalButtonTextCancel}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalButton, styles.modalButtonSave]}
                onPress={handleSaveField}
              >
                <Text style={styles.modalButtonTextSave}>Save</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Longest Streak Dates Modal */}
      <Modal
        visible={showLongestStreakModal}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowLongestStreakModal(false)}
      >
        <View style={styles.modalOverlay}>
          <TouchableOpacity
            style={styles.modalBackdrop}
            activeOpacity={1}
            onPress={() => setShowLongestStreakModal(false)}
          />
          <View style={styles.modalContent}>
            <TouchableOpacity
              style={styles.modalCloseButton}
              onPress={() => setShowLongestStreakModal(false)}
            >
              <Ionicons name="close" size={24} color={UI_COLORS.DARK} />
            </TouchableOpacity>
            <Text style={styles.modalTitle}>Longest Streak</Text>
            {longestStreakDates.startDate && longestStreakDates.endDate ? (
              <View style={styles.streakDatesContainer}>
                <View style={styles.dateRow}>
                  <Text style={styles.dateLabel}>Start:</Text>
                  <Text style={styles.dateValue}>
                    {parseLocalDate(longestStreakDates.startDate).toLocaleDateString('en-US', {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                    })}
                  </Text>
                </View>
                <View style={styles.dateRow}>
                  <Text style={styles.dateLabel}>End:</Text>
                  <Text style={styles.dateValue}>
                    {parseLocalDate(longestStreakDates.endDate).toLocaleDateString('en-US', {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                    })}
                  </Text>
                </View>
              </View>
            ) : (
              <Text style={styles.noDatesText}>No streak data available</Text>
            )}
          </View>
        </View>
      </Modal>
        </SafeAreaView>
      </SwipeableScreen>
    </GradientBackground>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 10,
  },
  headerSpacer: {
    width: 40,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: UI_COLORS.DARK,
  },
  settingsButton: {
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 20,
    backgroundColor: 'white',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  content: {
    flex: 1,
  },
  scrollContent: {
    padding: 20,
  },
  profileSection: {
    marginBottom: 24,
  },
  profileHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'white',
    borderRadius: 12,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
    justifyContent: 'space-between',
  },
  profilePictureContainer: {
    marginRight: 16,
  },
  profilePicture: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: UI_COLORS.LIGHT,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 4,
    borderColor: UI_COLORS.PRIMARY,
    shadowColor: UI_COLORS.PRIMARY,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 4,
    overflow: 'hidden',
  },
  profilePictureImage: {
    width: '100%',
    height: '100%',
  },
  profileInfo: {
    flex: 1,
    gap: 8,
  },
  username: {
    fontSize: 24,
    fontWeight: 'bold',
    color: UI_COLORS.DARK,
  },
  streakContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  streakText: {
    fontSize: 16,
    fontWeight: '700',
    color: UI_COLORS.WARNING,
  },
  userDetailsCard: {
    backgroundColor: 'white',
    borderRadius: 12,
    padding: 16,
    marginTop: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
    gap: 12,
  },
  userDetailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 4,
  },
  userDetailLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: UI_COLORS.DARK,
    minWidth: 70,
  },
  userDetailValue: {
    fontSize: 14,
    color: UI_COLORS.DARK,
    opacity: 0.7,
    flex: 1,
  },
  section: {
    marginBottom: 20,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: UI_COLORS.DARK,
    marginBottom: 12,
  },
  streakCard: {
    backgroundColor: '#FFF5E6',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    shadowColor: UI_COLORS.WARNING,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: UI_COLORS.WARNING,
  },
  streakHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  streakLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: UI_COLORS.DARK,
  },
  streakValue: {
    fontSize: 20,
    fontWeight: 'bold',
    color: UI_COLORS.WARNING,
    textShadowColor: UI_COLORS.WARNING + '50',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 4,
  },
  achievementCard: {
    backgroundColor: 'white',
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    shadowColor: UI_COLORS.PRIMARY,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 3,
    borderWidth: 1,
    borderColor: UI_COLORS.LIGHT,
  },
  achievementCardCollapsed: {
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  achievementHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 0,
    borderBottomWidth: 0,
  },
  achievementHeaderExpanded: {
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E0E0E0',
  },
  exerciseName: {
    fontSize: 16,
    fontWeight: '600',
    color: UI_COLORS.DARK,
  },
  statsContainer: {
    gap: 12,
  },
  statItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
  },
  statLabel: {
    fontSize: 14,
    color: '#666',
    flex: 1,
  },
  statDate: {
    fontSize: 12,
    color: '#999',
    marginHorizontal: 12,
  },
  statValue: {
    fontSize: 16,
    fontWeight: '600',
    color: UI_COLORS.PRIMARY,
    textAlign: 'right',
  },
  highlightValue: {
    color: UI_COLORS.SUCCESS,
    fontSize: 16,
    fontWeight: '600',
  },
  emptyState: {
    backgroundColor: 'white',
    borderRadius: 12,
    padding: 40,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 20,
  },
  emptyStateText: {
    fontSize: 16,
    color: UI_COLORS.DARK,
    textAlign: 'center',
    opacity: 0.6,
    lineHeight: 24,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContent: {
    backgroundColor: 'white',
    borderRadius: 20,
    padding: 24,
    width: '85%',
    maxWidth: 400,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: UI_COLORS.DARK,
    marginBottom: 20,
    textAlign: 'center',
  },
  modalInput: {
    borderWidth: 1,
    borderColor: UI_COLORS.LIGHT,
    borderRadius: 12,
    padding: 16,
    fontSize: 16,
    color: UI_COLORS.DARK,
    backgroundColor: '#F9F9F9',
    marginBottom: 20,
  },
  genderOptions: {
    gap: 12,
    marginBottom: 20,
  },
  genderOption: {
    borderWidth: 2,
    borderColor: UI_COLORS.LIGHT,
    borderRadius: 12,
    padding: 16,
    backgroundColor: '#F9F9F9',
  },
  genderOptionSelected: {
    borderColor: UI_COLORS.PRIMARY,
    backgroundColor: UI_COLORS.PRIMARY + '10',
  },
  genderOptionText: {
    fontSize: 16,
    color: UI_COLORS.DARK,
    textAlign: 'center',
    fontWeight: '500',
  },
  genderOptionTextSelected: {
    color: UI_COLORS.PRIMARY,
    fontWeight: '600',
  },
  modalButtons: {
    flexDirection: 'row',
    gap: 12,
  },
  modalButton: {
    flex: 1,
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  modalButtonCancel: {
    backgroundColor: '#F0F0F0',
  },
  modalButtonSave: {
    backgroundColor: UI_COLORS.PRIMARY,
  },
  modalButtonTextCancel: {
    fontSize: 16,
    fontWeight: '600',
    color: UI_COLORS.DARK,
  },
  modalButtonTextSave: {
    fontSize: 16,
    fontWeight: '600',
    color: 'white',
  },
  // Profile Edit Modal Styles
  profileEditModalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  profileEditModalBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  profileEditModalKeyboardView: {
    width: '100%',
  },
  profileEditModalContent: {
    backgroundColor: 'white',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    height: Dimensions.get('window').height * 0.85,
    width: '100%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  profileEditModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#E0E0E0',
  },
  profileEditModalTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: UI_COLORS.DARK,
  },
  profileEditModalCloseButton: {
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 20,
    backgroundColor: '#F0F0F0',
  },
  profileEditModalScroll: {
    flex: 1,
  },
  profileEditModalScrollContent: {
    padding: 20,
    paddingBottom: 100, // Extra padding for keyboard
  },
  profileEditSection: {
    marginBottom: 24,
  },
  profileEditSectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  profileEditSectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: UI_COLORS.DARK,
  },
  profilePictureEditContainer: {
    alignItems: 'center',
    marginBottom: 8,
  },
  profilePictureEdit: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: UI_COLORS.LIGHT,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 4,
    borderColor: UI_COLORS.PRIMARY,
    overflow: 'hidden',
    position: 'relative',
  },
  profilePictureEditImage: {
    width: '100%',
    height: '100%',
  },
  profilePictureEditOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    paddingVertical: 8,
    alignItems: 'center',
  },
  profilePictureHint: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
  },
  unitToggleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  unitToggleLabel: {
    fontSize: 14,
    color: '#666',
    fontWeight: '500',
  },
  unitToggleLabelActive: {
    color: UI_COLORS.PRIMARY,
    fontWeight: '600',
  },
  profileEditInput: {
    borderWidth: 1,
    borderColor: UI_COLORS.LIGHT,
    borderRadius: 12,
    padding: 16,
    fontSize: 16,
    color: UI_COLORS.DARK,
    backgroundColor: '#F9F9F9',
  },
  heightInputRow: {
    flexDirection: 'row',
    gap: 12,
  },
  heightInputContainer: {
    flex: 1,
  },
  heightInputLabel: {
    fontSize: 14,
    color: '#666',
    marginBottom: 8,
    fontWeight: '500',
  },
  heightInput: {
    marginBottom: 0,
  },
  genderOptionsEdit: {
    flexDirection: 'row',
    gap: 12,
  },
  genderOptionEdit: {
    flex: 1,
    borderWidth: 2,
    borderColor: UI_COLORS.LIGHT,
    borderRadius: 12,
    padding: 16,
    backgroundColor: '#F9F9F9',
    alignItems: 'center',
  },
  genderOptionEditSelected: {
    borderColor: UI_COLORS.PRIMARY,
    backgroundColor: UI_COLORS.PRIMARY + '10',
  },
  genderOptionEditText: {
    fontSize: 16,
    color: UI_COLORS.DARK,
    fontWeight: '500',
  },
  genderOptionEditTextSelected: {
    color: UI_COLORS.PRIMARY,
    fontWeight: '600',
  },
  profileEditSaveButton: {
    backgroundColor: UI_COLORS.PRIMARY,
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    marginTop: 20,
    shadowColor: UI_COLORS.PRIMARY,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  profileEditSaveButtonText: {
    fontSize: 18,
    fontWeight: '600',
    color: 'white',
  },
  profileEditHint: {
    fontSize: 12,
    color: '#666',
    marginTop: 4,
    fontStyle: 'italic',
  },
  // Notification Settings Styles
  notificationSettingItem: {
    backgroundColor: 'white',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  notificationSettingLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 12,
  },
  notificationSettingText: {
    flex: 1,
  },
  notificationSettingLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: UI_COLORS.DARK,
    marginBottom: 4,
  },
  notificationSettingNote: {
    fontSize: 12,
    color: '#666',
    lineHeight: 16,
  },
  // Settings Modal Styles
  settingsModalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  settingsModalBackdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  settingsModalContent: {
    backgroundColor: 'white',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    height: Dimensions.get('window').height * 0.85,
    width: '100%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
    position: 'relative',
  },
  settingsModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#E0E0E0',
  },
  settingsModalTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: UI_COLORS.DARK,
  },
  settingsModalCloseButton: {
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 20,
    backgroundColor: '#F0F0F0',
  },
  settingsModalScroll: {
    flex: 1,
  },
  settingsModalScrollContent: {
    paddingBottom: 40,
    flexGrow: 1,
  },
  settingsSection: {
    padding: 20,
    paddingBottom: 0,
  },
  settingsSectionHeader: {
    fontSize: 18,
    fontWeight: 'bold',
    color: UI_COLORS.DARK,
    marginBottom: 16,
    paddingHorizontal: 4,
  },
  settingItem: {
    backgroundColor: 'white',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  settingContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  settingLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 12,
  },
  settingTextContainer: {
    flex: 1,
  },
  settingLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: UI_COLORS.DARK,
    marginBottom: 4,
  },
  settingNote: {
    fontSize: 12,
    color: '#666',
    lineHeight: 16,
  },
  anonymousSettingContainer: {
    flex: 1,
  },
  anonymousSettingText: {
    fontSize: 12,
    color: UI_COLORS.DARK,
    opacity: 0.6,
    marginTop: 2,
  },
  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'white',
    borderRadius: 12,
    padding: 16,
    margin: 20,
    marginTop: 20,
    gap: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
    borderWidth: 1,
    borderColor: UI_COLORS.DANGER + '30',
  },
  logoutTextContainer: {
    flex: 1,
  },
  logoutText: {
    fontSize: 16,
    fontWeight: '600',
    color: UI_COLORS.DANGER,
    marginBottom: 4,
  },
  logoutNote: {
    fontSize: 12,
    color: '#666',
    lineHeight: 16,
  },
  // Longest Streak Modal Styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalBackdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  modalContent: {
    backgroundColor: 'white',
    borderRadius: 20,
    padding: 24,
    width: '90%',
    maxWidth: 400,
    position: 'relative',
  },
  modalCloseButton: {
    position: 'absolute',
    top: 16,
    right: 16,
    width: 32,
    height: 32,
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: UI_COLORS.DARK,
    marginBottom: 20,
    textAlign: 'center',
  },
  streakDatesContainer: {
    gap: 16,
  },
  dateRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  dateLabel: {
    fontSize: 16,
    color: UI_COLORS.DARK,
    fontWeight: '600',
  },
  dateValue: {
    fontSize: 16,
    color: UI_COLORS.DARK,
  },
  noDatesText: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
    marginTop: 10,
  },
});

export default ProfileScreen;
