import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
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
import Ionicons from 'react-native-vector-icons/Ionicons';
import * as ImagePicker from 'react-native-image-picker';
import type { ImagePickerResponse, MediaType } from 'react-native-image-picker';
import ImagePickerLib from 'react-native-image-crop-picker';
import { UI_COLORS, EXERCISES } from '../utils/constants';
import { supabaseWorkoutService } from '../services/SupabaseWorkoutService';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../services/supabase';
import { useNavigation, useRoute, useFocusEffect } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../App';

interface AchievementStats {
  exerciseId: string;
  exerciseName: string;
  runningTotal: number;
  oneSetMax: number;
  singleDayMax: number;
  lastUpdated: number;
}
import GradientBackground from '../components/GradientBackground';
import SwipeableScreen from '../components/SwipeableScreen';
import { authService } from '../services/AuthService';

type ProfileScreenNavigationProp = NativeStackNavigationProp<RootStackParamList>;

const ProfileScreen: React.FC = () => {
  const navigation = useNavigation<ProfileScreenNavigationProp>();
  const route = useRoute();
  const { user, signOut, refreshUser } = useAuth();
  const [achievements, setAchievements] = useState<AchievementStats[]>([]);
  const [dailyStreak, setDailyStreak] = useState<number>(0);
  const [longestStreak, setLongestStreak] = useState<number>(0);
  const [refreshing, setRefreshing] = useState(false);
  const [expandedAchievements, setExpandedAchievements] = useState<Set<string>>(new Set());
  const [expandedChallengeSections, setExpandedChallengeSections] = useState<Set<string>>(new Set(['social'])); // Social expanded by default
  const [activeChallenges, setActiveChallenges] = useState<Array<{
    id: string;
    exerciseName: string;
    mode: 'coop' | 'vs' | 'daily';
    targetReps: number | null;
    progress: number;
    status: string;
    isDaily: boolean;
    isPending?: boolean;
    creatorName?: string;
  }>>([]);
  
  // Track if we should reopen settings modal when returning from sub-screens
  const [shouldReopenSettings, setShouldReopenSettings] = useState(false);
  
  // Listen for when screen comes into focus to reopen settings if needed
  useFocusEffect(
    React.useCallback(() => {
      if (shouldReopenSettings) {
        setSettingsModalVisible(true);
        setShouldReopenSettings(false);
      }
    }, [shouldReopenSettings])
  );
  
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

  // Load profile data when component mounts or user changes
  useEffect(() => {
    if (user?.id) {
      loadProfileData();
    }
  }, [user?.id]); // Only depend on user ID, not the entire user object

  // Also reload when screen comes into focus (in case data wasn't loaded on mount)
  useFocusEffect(
    React.useCallback(() => {
      if (user?.id) {
        loadProfileData();
      }
    }, [user?.id])
  );

  const loadProfileData = async () => {
    try {
      // Load user profile data - use user from context or get from authService
      const userId = user?.id || authService.getCurrentUser()?.id;
      
      if (userId) {
        // Fetch full user profile from Supabase directly
        const { supabase } = await import('../services/supabase');
        const { data, error } = await supabase
          .from('users')
          .select('height, weight, gender, age, avatar_url')
          .eq('id', userId)
          .single();
        
        if (error) {
          console.error('[ProfileScreen] Error loading profile data:', error);
        }
        
        if (data) {
          // Load height (stored in cm in database) - convert to user's preferred unit
          if (data.height) {
            if (heightUnit === 'cm') {
              // Display in cm
              setHeight(data.height.toFixed(1));
              setHeightFeet('');
              setHeightInches('');
            } else {
              // Display in ft/in - convert from cm
              const totalInches = data.height / 2.54;
              const feet = Math.floor(totalInches / 12);
              const inches = Math.round(totalInches % 12);
              setHeight(''); // Clear cm value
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
            // Convert from kg to the current unit preference
            const weightInPreferredUnit = weightUnit === 'lbs' 
              ? (data.weight / 0.453592).toFixed(1) 
              : data.weight.toFixed(1);
            setWeight(weightInPreferredUnit);
          } else {
            setWeight('');
          }
          
          // Load gender
          setGender(data.gender || '');
          
          // Load age
          if (data.age) {
            setAge(`${data.age}`);
          } else {
            setAge('');
          }
          
          // Load profile image
          setProfileImageUri(data.avatar_url || null);
        } else {
          // No data found - clear all fields
          setHeight('');
          setWeight('');
          setGender('');
          setAge('');
          setHeightFeet('');
          setHeightInches('');
          setProfileImageUri(null);
        }
      }

      // Load achievements, streaks, and active challenges
      await supabaseWorkoutService.initialize();
      const { socialService } = await import('../services/SocialService');
      await socialService.initialize();
      
      // Loading challenges (logging removed for cleaner console)
      const [stats, streak, longest, challenges] = await Promise.all([
        supabaseWorkoutService.getAchievements(),
        supabaseWorkoutService.getDailyStreak(),
        supabaseWorkoutService.getLongestStreak(),
        socialService.getActiveChallengesForUser(),
      ]);
      
      // Challenges loaded (logging removed for cleaner console)
      
      setAchievements(stats);
      setDailyStreak(streak);
      setLongestStreak(longest);
      
      // Deduplicate challenges by ID (in case same challenge appears in multiple lists)
      const uniqueChallenges = challenges.filter((challenge, index, self) =>
        index === self.findIndex(c => c.id === challenge.id)
      );
      
      // Filter out challenges where user has declined (check participation status from challenge_participants)
      const challengesWithoutDeclined = await Promise.all(
        uniqueChallenges.map(async (challenge) => {
          // For non-daily challenges, check if user has declined
          if (!challenge.id?.startsWith('daily_') && user?.id) {
            try {
              const { supabase } = await import('../services/supabase');
              const { data: participation } = await supabase
                .from('challenge_participants')
                .select('status')
                .eq('challenge_id', challenge.id)
                .eq('user_id', user.id)
                .maybeSingle();
              
              // If user has declined, exclude this challenge
              if (participation?.status === 'declined') {
                return null;
              }
            } catch (error) {
              // If error checking, include the challenge (better to show than hide)
              console.error('[ProfileScreen] Error checking participation status:', error);
            }
          }
          return challenge;
        })
      );
      
      // Filter out null values (declined challenges)
      const filteredChallenges = challengesWithoutDeclined.filter(c => c !== null) as typeof uniqueChallenges;
      
      // Process challenges to get progress
      const challengesWithProgress = await Promise.all(
        filteredChallenges.map(async (challenge) => {
          const isDaily = challenge.id?.startsWith('daily_') || false;
          const isPending = challenge.status === 'pending';
          let progress = 0;
          
          if (isDaily) {
            // For daily challenge, get today's reps
            const today = new Date();
            const workouts = await supabaseWorkoutService.getWorkoutsForDate(today);
            const exerciseSlug = challenge.exercise?.slug || '';
            progress = workouts
              .filter(w => w.exerciseId === exerciseSlug)
              .reduce((sum, w) => sum + w.value, 0);
          } else if (!isPending) {
            // For active friend challenges, get progress from challenge_progress table
            const progressData = await socialService.getChallengeProgress(challenge.id);
            const userProgress = progressData.progress.find(p => p.user_id === user?.id);
            progress = userProgress?.reps_completed || 0;
          }
          
          // Get creator info for pending challenges
          let creatorName = 'Unknown';
          if (isPending && challenge.creator) {
            creatorName = challenge.creator.username || challenge.creator.email?.split('@')[0] || 'Unknown';
          }
          
          return {
            id: challenge.id,
            exerciseName: challenge.exercise?.name || 'Unknown',
            mode: (isDaily ? 'daily' : challenge.mode) as 'coop' | 'vs' | 'daily',
            targetReps: challenge.target_reps,
            progress,
            status: challenge.status || 'active',
            isDaily,
            isPending,
            creatorName,
          };
        })
      );
      
      setActiveChallenges(challengesWithProgress);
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
        throw new Error('User not authenticated');
      }

      // Check if it's a local file URI
      if (imageUri.startsWith('file://')) {
        // For React Native, read file using react-native-fs and convert to ArrayBuffer
        const RNFS = require('react-native-fs');
        
        const fileExt = imageUri.split('.').pop()?.toLowerCase() || 'jpg';
        const fileName = `${authUser.id}-${Date.now()}.${fileExt}`;
        const filePath = fileName; // Store directly in bucket root

        // Determine content type
        const contentType = fileExt === 'png' ? 'image/png' : 'image/jpeg';

        // Read file as base64
        const base64Data = await RNFS.readFile(imageUri, 'base64');
        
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

        // Get public URL
        const { data: urlData } = supabase.storage
          .from('avatars')
          .getPublicUrl(filePath);

        return urlData.publicUrl;
      } else {
        // If it's already a URL (from previous upload), just return it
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
        <SafeAreaView style={styles.container}>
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

        {/* Active Challenges Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Active Challenges</Text>
          
          {activeChallenges.length === 0 ? (
            <View style={styles.emptyState}>
              <Ionicons name="trophy-outline" size={48} color={UI_COLORS.LIGHT} />
              <Text style={styles.emptyStateText}>
                No active challenges{'\n'}
                Start a challenge from the Home or Friends page
              </Text>
            </View>
          ) : (
            <>
              {/* Social Challenges */}
              <TouchableOpacity
                style={styles.challengeSectionHeader}
                onPress={() => {
                  setExpandedChallengeSections(prev => {
                    const newSet = new Set(prev);
                    if (newSet.has('social')) {
                      newSet.delete('social');
                    } else {
                      newSet.add('social');
                    }
                    return newSet;
                  });
                }}
                activeOpacity={0.7}
              >
                <View style={styles.challengeSectionHeaderLeft}>
                  <Ionicons 
                    name={expandedChallengeSections.has('social') ? "chevron-down" : "chevron-forward"} 
                    size={20} 
                    color={UI_COLORS.DARK} 
                  />
                  <Ionicons name="people-outline" size={20} color={UI_COLORS.SECONDARY} style={styles.challengeSectionIcon} />
                  <Text style={styles.challengeSectionTitle}>
                    Social Challenges
                  </Text>
                  <Text style={styles.challengeSectionCount}>
                    ({activeChallenges.filter(c => !c.isDaily).length})
                  </Text>
                </View>
              </TouchableOpacity>
              
              {expandedChallengeSections.has('social') && (
                <View style={styles.challengeSectionContent}>
                  {activeChallenges.filter(c => !c.isDaily).length === 0 ? (
                    <View style={styles.emptyChallengeState}>
                      <Text style={styles.emptyChallengeText}>No social challenges</Text>
                    </View>
                  ) : (
                    activeChallenges.filter(c => !c.isDaily).map((challenge) => {
                      const progressPercent = challenge.targetReps 
                        ? Math.min(100, (challenge.progress / challenge.targetReps) * 100)
                        : 0;
                      const isCompleted = challenge.targetReps && challenge.progress >= challenge.targetReps;
                      
                      // Pending challenges need acceptance
                      if (challenge.isPending) {
                return (
                  <View key={`${challenge.id}-pending`} style={[styles.challengeCard, styles.pendingChallengeCard]}>
                    <View style={styles.challengeHeader}>
                      <View style={styles.challengeInfo}>
                        <Ionicons 
                          name="mail-outline" 
                          size={20} 
                          color={UI_COLORS.WARNING} 
                        />
                        <View style={styles.challengeInfoText}>
                          <Text style={styles.challengeName}>
                            {challenge.mode === 'coop' ? 'Co-op' : 'VS'} Challenge - {challenge.exerciseName}
                          </Text>
                          <Text style={styles.challengeCreator}>
                            From: {challenge.creatorName}
                          </Text>
                        </View>
                      </View>
                    </View>
                    <View style={styles.pendingChallengeActions}>
                      <TouchableOpacity
                        style={[styles.challengeActionButton, styles.acceptButton]}
                        onPress={async () => {
                          try {
                            const { socialService } = await import('../services/SocialService');
                            await socialService.initialize();
                            const result = await socialService.acceptChallenge(challenge.id);
                            if (result.success) {
                              Alert.alert('Success', 'Challenge accepted!');
                              await loadProfileData(); // Reload to refresh challenges
                            } else {
                              Alert.alert('Error', result.error || 'Failed to accept challenge');
                            }
                          } catch (error) {
                            console.error('[ProfileScreen] Error accepting challenge:', error);
                            Alert.alert('Error', 'Failed to accept challenge');
                          }
                        }}
                      >
                        <Ionicons name="checkmark" size={18} color="white" />
                        <Text style={styles.challengeActionButtonText}>Accept</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.challengeActionButton, styles.declineButton]}
                        onPress={async () => {
                          try {
                            const { socialService } = await import('../services/SocialService');
                            await socialService.initialize();
                            const result = await socialService.declineChallenge(challenge.id);
                            if (result.success) {
                              // Immediately remove the declined challenge from the UI
                              setActiveChallenges(prev => prev.filter(c => c.id !== challenge.id));
                              Alert.alert('Success', 'Challenge declined');
                              // Reload to ensure everything is in sync
                              await loadProfileData();
                            } else {
                              Alert.alert('Error', result.error || 'Failed to decline challenge');
                            }
                          } catch (error) {
                            console.error('[ProfileScreen] Error declining challenge:', error);
                            Alert.alert('Error', 'Failed to decline challenge');
                          }
                        }}
                      >
                        <Ionicons name="close" size={18} color="white" />
                        <Text style={styles.challengeActionButtonText}>Decline</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              }
              
              // Active challenges show progress
              return (
                <View key={`${challenge.id}-${challenge.status || 'active'}`} style={styles.challengeCard}>
                  <View style={styles.challengeHeader}>
                    <View style={styles.challengeInfo}>
                      <Ionicons 
                        name={challenge.isDaily ? "calendar-outline" : challenge.mode === 'coop' ? "people-outline" : "trophy-outline"} 
                        size={20} 
                        color={UI_COLORS.PRIMARY} 
                      />
                      <Text style={styles.challengeName}>
                        {challenge.isDaily ? 'Daily Challenge' : challenge.mode === 'coop' ? 'Co-op' : 'VS'} - {challenge.exerciseName}
                      </Text>
                    </View>
                    {isCompleted && (
                      <Ionicons name="checkmark-circle" size={24} color={UI_COLORS.SUCCESS} />
                    )}
                  </View>
                  <View style={styles.challengeProgress}>
                    <View style={styles.progressBarContainer}>
                      <View style={[styles.progressBar, { width: `${progressPercent}%` }]} />
                    </View>
                    <Text style={styles.progressText}>
                      {challenge.progress} / {challenge.targetReps || '∞'} reps
                    </Text>
                  </View>
                </View>
                      );
                    })
                  )}
                </View>
              )}
            </>
          )}
        </View>

        {/* Achievements Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Achievements</Text>
          
          {/* Longest Streak */}
          <View style={styles.streakCard}>
            <View style={styles.streakHeader}>
              <Ionicons name="flame" size={24} color={UI_COLORS.DANGER} />
              <Text style={styles.streakLabel}>Longest Streak</Text>
            </View>
            <Text style={styles.streakValue}>{longestStreak} days</Text>
          </View>

          {/* Running Totals */}
          <View style={styles.achievementCard}>
            <TouchableOpacity
              style={styles.achievementHeader}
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
          <View style={styles.achievementCard}>
            <TouchableOpacity
              style={styles.achievementHeader}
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
                  return (
                    <View key={exerciseId} style={styles.statItem}>
                      <Text style={styles.statLabel}>
                        {exerciseId === 'pushup' ? 'Push-up' : 'Squat'}
                      </Text>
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
          <View style={styles.achievementCard}>
            <TouchableOpacity
              style={styles.achievementHeader}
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
                  return (
                    <View key={exerciseId} style={styles.statItem}>
                      <Text style={styles.statLabel}>
                        {exerciseId === 'pushup' ? 'Push-up' : 'Squat'}
                      </Text>
                      <Text style={[styles.statValue, value > 0 && styles.highlightValue]}>
                        {formatValue(exerciseId, value)}
                      </Text>
                    </View>
                  );
                })}
              </View>
            )}
          </View>

          {achievements.length === 0 && (
            <View style={styles.emptyState}>
              <Text style={styles.emptyStateText}>
                No achievements yet{'\n'}
                Complete workouts to see your stats here
              </Text>
            </View>
          )}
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
  achievementHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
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
  challengeSectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 4,
    marginBottom: 8,
    borderRadius: 8,
    backgroundColor: '#F9F9F9',
  },
  challengeSectionHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  challengeSectionIcon: {
    marginLeft: 4,
  },
  challengeSectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: UI_COLORS.DARK,
    flex: 1,
  },
  challengeSectionCount: {
    fontSize: 14,
    fontWeight: '500',
    color: '#666',
    marginRight: 8,
  },
  challengeSectionContent: {
    marginLeft: 12,
    marginBottom: 12,
  },
  emptyChallengeState: {
    paddingVertical: 16,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  emptyChallengeText: {
    fontSize: 14,
    color: '#999',
    fontStyle: 'italic',
  },
  challengeCard: {
    backgroundColor: 'white',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  challengeHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  challengeInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  challengeName: {
    fontSize: 16,
    fontWeight: '600',
    color: UI_COLORS.DARK,
    flex: 1,
  },
  challengeProgress: {
    gap: 8,
  },
  progressBarContainer: {
    height: 8,
    backgroundColor: UI_COLORS.LIGHT,
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressBar: {
    height: '100%',
    backgroundColor: UI_COLORS.PRIMARY,
    borderRadius: 4,
  },
  progressText: {
    fontSize: 14,
    color: UI_COLORS.DARK,
    fontWeight: '500',
  },
  pendingChallengeCard: {
    borderWidth: 2,
    borderColor: UI_COLORS.WARNING,
    backgroundColor: UI_COLORS.WARNING + '10',
  },
  challengeInfoText: {
    flex: 1,
  },
  challengeCreator: {
    fontSize: 12,
    color: UI_COLORS.DARK,
    opacity: 0.6,
    marginTop: 4,
  },
  pendingChallengeActions: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 12,
  },
  challengeActionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
    gap: 8,
  },
  acceptButton: {
    backgroundColor: UI_COLORS.SUCCESS,
  },
  declineButton: {
    backgroundColor: UI_COLORS.DANGER,
  },
  challengeActionButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: 'white',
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
});

export default ProfileScreen;
