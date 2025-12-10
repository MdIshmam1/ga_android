import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Dimensions,
  TouchableOpacity,
  FlatList,
  Animated,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
// Using MMKV instead of AsyncStorage since it's already installed
import { createMMKV } from 'react-native-mmkv';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../App';

type OnboardingRouteProp = RouteProp<RootStackParamList, 'Onboarding'>;
import Ionicons from 'react-native-vector-icons/Ionicons';
import { UI_COLORS } from '../utils/constants';
import { tutorialService } from '../services/TutorialService';
import WelcomeSlide from '../components/onboarding/WelcomeSlide';
import HowItWorksSlide from '../components/onboarding/HowItWorksSlide';
import PhonePlacementSlide from '../components/onboarding/PhonePlacementSlide';
import OrientationLockSlide from '../components/onboarding/OrientationLockSlide';
import CameraPermissionSlide from '../components/onboarding/CameraPermissionSlide';
import ReadySlide from '../components/onboarding/ReadySlide';

const { width, height } = Dimensions.get('window');

// Initialize MMKV storage
const storage = createMMKV({ id: 'onboarding' });

type OnboardingNavigationProp = NativeStackNavigationProp<RootStackParamList>;

export const ONBOARDING_COMPLETE_KEY = 'onboarding_complete';

export const isOnboardingComplete = (): boolean => {
  try {
    return storage.getBoolean(ONBOARDING_COMPLETE_KEY) ?? false;
  } catch {
    return false;
  }
};

export const setOnboardingComplete = (): void => {
  try {
    storage.set(ONBOARDING_COMPLETE_KEY, true);
  } catch (error) {
    console.error('[Onboarding] Error saving completion status:', error);
  }
};

export const resetOnboarding = (): void => {
  try {
    storage.delete(ONBOARDING_COMPLETE_KEY);
  } catch (error) {
    console.error('[Onboarding] Error resetting:', error);
  }
};

interface SlideData {
  id: string;
  component: React.ComponentType<any>;
  props?: Record<string, any>;
}

const slides: SlideData[] = [
  { id: 'welcome', component: WelcomeSlide },
  { id: 'how-it-works', component: HowItWorksSlide },
  { 
    id: 'phone-placement-pushups', 
    component: PhonePlacementSlide,
    props: { exerciseType: 'pushups' }
  },
  { 
    id: 'phone-placement-squats', 
    component: PhonePlacementSlide,
    props: { exerciseType: 'squats' }
  },
  { id: 'orientation-lock', component: OrientationLockSlide },
  { id: 'camera-permission', component: CameraPermissionSlide },
  { id: 'ready', component: ReadySlide },
];

const OnboardingScreen: React.FC = () => {
  const navigation = useNavigation<OnboardingNavigationProp>();
  const route = useRoute<OnboardingRouteProp>();
  const initialSlideIndex = route.params?.initialSlideIndex ?? 0;
  const [currentIndex, setCurrentIndex] = useState(initialSlideIndex);
  const flatListRef = useRef<FlatList>(null);
  const scrollX = useRef(new Animated.Value(initialSlideIndex * width)).current;

  // Scroll to initial slide if specified (for returning from tutorial)
  useEffect(() => {
    if (initialSlideIndex > 0) {
      // Small delay to ensure FlatList is ready
      const timer = setTimeout(() => {
        flatListRef.current?.scrollToIndex({
          index: initialSlideIndex,
          animated: false,
        });
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [initialSlideIndex]);

  // Check if tutorial is in progress on mount - if so, navigate directly to FirstWorkoutTutorial
  useEffect(() => {
    // Only auto-navigate if we're not returning from tutorial (initialSlideIndex would be > 0)
    if (initialSlideIndex === 0 && tutorialService.isTutorialInProgress()) {
      const timer = setTimeout(() => {
        completeOnboarding();
      }, 500);
      return () => clearTimeout(timer);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleNext = () => {
    if (currentIndex < slides.length - 1) {
      flatListRef.current?.scrollToIndex({
        index: currentIndex + 1,
        animated: true,
      });
    }
  };

  const handleBack = () => {
    if (currentIndex > 0) {
      flatListRef.current?.scrollToIndex({
        index: currentIndex - 1,
        animated: true,
      });
    }
  };

  const completeOnboarding = () => {
    setOnboardingComplete();
    // Check if tutorial is in progress - if so, resume from FirstWorkoutTutorial
    // Otherwise, navigate to FirstWorkoutTutorial to start fresh
    if (tutorialService.isTutorialInProgress()) {
      navigation.reset({
        index: 0,
        routes: [{ name: 'FirstWorkoutTutorial' }],
      });
    } else {
      // Navigate to FirstWorkoutTutorial instead of Login
      navigation.reset({
        index: 0,
        routes: [{ name: 'FirstWorkoutTutorial' }],
      });
    }
  };

  const handleGetStarted = () => {
    completeOnboarding();
  };

  const onViewableItemsChanged = useRef(({ viewableItems }: any) => {
    if (viewableItems.length > 0) {
      setCurrentIndex(viewableItems[0].index || 0);
    }
  }).current;

  const viewabilityConfig = useRef({
    itemVisiblePercentThreshold: 50,
  }).current;

  const renderSlide = ({ item, index }: { item: SlideData; index: number }) => {
    const SlideComponent = item.component;

    return (
      <View style={styles.slide}>
        <SlideComponent 
          {...item.props}
          onGetStarted={index === slides.length - 1 ? handleGetStarted : undefined}
        />
      </View>
    );
  };

  const renderPaginationDots = () => {
    return (
      <View style={styles.pagination}>
        {slides.map((_, index) => {
          const inputRange = [
            (index - 1) * width,
            index * width,
            (index + 1) * width,
          ];

          const dotWidth = scrollX.interpolate({
            inputRange,
            outputRange: [8, 24, 8],
            extrapolate: 'clamp',
          });

          const opacity = scrollX.interpolate({
            inputRange,
            outputRange: [0.4, 1, 0.4],
            extrapolate: 'clamp',
          });

          return (
            <Animated.View
              key={index}
              style={[
                styles.dot,
                {
                  width: dotWidth,
                  opacity,
                  backgroundColor: UI_COLORS.PRIMARY,
                },
              ]}
            />
          );
        })}
      </View>
    );
  };

  const isLastSlide = currentIndex === slides.length - 1;
  const isFirstSlide = currentIndex === 0;

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <Animated.FlatList
        ref={flatListRef}
        data={slides}
        renderItem={renderSlide}
        keyExtractor={(item) => item.id}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        bounces={false}
        onScroll={Animated.event(
          [{ nativeEvent: { contentOffset: { x: scrollX } } }],
          { useNativeDriver: false }
        )}
        onViewableItemsChanged={onViewableItemsChanged}
        viewabilityConfig={viewabilityConfig}
        scrollEventThrottle={16}
      />
      <View style={styles.bottomContainer}>
        {renderPaginationDots()}
        <View style={styles.buttonContainer}>
          {!isFirstSlide && (
            <TouchableOpacity style={styles.backButton} onPress={handleBack}>
              <Ionicons name="arrow-back" size={24} color={UI_COLORS.DARK} />
            </TouchableOpacity>
          )}
          {isFirstSlide && <View style={styles.backButton} />}
          {!isLastSlide && (
            <TouchableOpacity style={styles.nextButton} onPress={handleNext}>
              <Text style={styles.nextButtonText}>Next</Text>
              <Ionicons name="arrow-forward" size={20} color="white" />
            </TouchableOpacity>
          )}
        </View>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  slide: {
    width,
    flex: 1,
  },
  bottomContainer: {
    paddingHorizontal: 24,
    paddingBottom: Platform.OS === 'ios' ? 20 : 30,
  },
  pagination: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 24,
  },
  dot: {
    height: 8,
    borderRadius: 4,
    marginHorizontal: 4,
  },
  buttonContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  backButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#F5F5F5',
    justifyContent: 'center',
    alignItems: 'center',
  },
  nextButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: UI_COLORS.PRIMARY,
    paddingVertical: 14,
    paddingHorizontal: 28,
    borderRadius: 30,
    gap: 8,
  },
  nextButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: 'white',
  },
});

export default OnboardingScreen;

