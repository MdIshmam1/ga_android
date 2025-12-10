import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  Animated,
  Dimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { UI_COLORS } from '../utils/constants';
import { soundService } from '../services/SoundService';

const { width: screenWidth, height: screenHeight } = Dimensions.get('window');

// Fire/flame orange color for the streak celebration
const FIRE_COLOR = '#FF6B35';

interface StreakCelebrationModalProps {
  visible: boolean;
  onClose: () => void;
  streakCount: number;
}

const StreakCelebrationModal: React.FC<StreakCelebrationModalProps> = ({
  visible,
  onClose,
  streakCount,
}) => {
  const fireScale = useRef(new Animated.Value(0)).current;
  const contentOpacity = useRef(new Animated.Value(0)).current;
  const numberScale = useRef(new Animated.Value(0.5)).current;

  useEffect(() => {
    if (visible) {
      // Play victory sound when modal appears
      soundService.playVictorySound()
        .then(() => console.log('[StreakCelebration] Victory sound played'))
        .catch((error) => console.error('[StreakCelebration] Error playing victory sound:', error));

      // Reset animations
      fireScale.setValue(0);
      contentOpacity.setValue(0);
      numberScale.setValue(0.5);

      // Animate everything in parallel for reliability
      Animated.parallel([
        // Fire icon scales in
        Animated.spring(fireScale, {
          toValue: 1,
          tension: 50,
          friction: 7,
          useNativeDriver: true,
        }),
        // Content fades in
        Animated.timing(contentOpacity, {
          toValue: 1,
          duration: 400,
          useNativeDriver: true,
        }),
        // Number scales in with bounce (slight delay via timing)
        Animated.sequence([
          Animated.delay(200),
          Animated.spring(numberScale, {
            toValue: 1,
            tension: 60,
            friction: 6,
            useNativeDriver: true,
          }),
        ]),
      ]).start();

      // Start pulsing animation after initial animation
      const pulseTimer = setTimeout(() => {
        startPulseAnimation();
      }, 1000);

      return () => clearTimeout(pulseTimer);
    }
  }, [visible, fireScale, contentOpacity, numberScale]);

  const startPulseAnimation = () => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(fireScale, {
          toValue: 1.1,
          duration: 1000,
          useNativeDriver: true,
        }),
        Animated.timing(fireScale, {
          toValue: 1,
          duration: 1000,
          useNativeDriver: true,
        }),
      ])
    ).start();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <SafeAreaView style={styles.container}>
        <Animated.View style={[styles.content, { opacity: contentOpacity }]}>
          {/* Fire Icon */}
          <Animated.View
            style={[
              styles.iconContainer,
              { transform: [{ scale: fireScale }] },
            ]}
          >
            <Ionicons name="flame" size={100} color={FIRE_COLOR} />
          </Animated.View>

          {/* Streak Number - Hero Element */}
          <Animated.View
            style={[
              styles.numberContainer,
              { transform: [{ scale: numberScale }] },
            ]}
          >
            <Text style={styles.streakNumber}>{streakCount}</Text>
          </Animated.View>

          {/* Title */}
          <Text style={styles.title}>DAY WINNING STREAK!</Text>

          {/* Subtitle */}
          <Text style={styles.subtitle}>
            You're building discipline and strength one day at a time. Keep the fire burning!
          </Text>

          {/* Continue Button */}
          <TouchableOpacity
            style={styles.continueButton}
            onPress={onClose}
            activeOpacity={0.8}
          >
            <Text style={styles.continueButtonText}>Continue</Text>
            <Ionicons name="arrow-forward" size={24} color="white" />
          </TouchableOpacity>
        </Animated.View>
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.95)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  content: {
    alignItems: 'center',
    paddingHorizontal: 40,
  },
  iconContainer: {
    marginBottom: 20,
  },
  numberContainer: {
    marginBottom: 10,
  },
  streakNumber: {
    fontSize: 120,
    fontWeight: 'bold',
    color: FIRE_COLOR,
    textAlign: 'center',
    textShadowColor: FIRE_COLOR + '80',
    textShadowOffset: { width: 0, height: 4 },
    textShadowRadius: 12,
  },
  title: {
    fontSize: 32,
    fontWeight: 'bold',
    color: FIRE_COLOR,
    textAlign: 'center',
    marginBottom: 20,
    textShadowColor: FIRE_COLOR + '60',
    textShadowOffset: { width: 0, height: 3 },
    textShadowRadius: 8,
  },
  subtitle: {
    fontSize: 18,
    color: 'white',
    textAlign: 'center',
    marginBottom: 40,
    opacity: 0.9,
    lineHeight: 26,
    paddingHorizontal: 10,
  },
  continueButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: UI_COLORS.PRIMARY,
    paddingVertical: 18,
    paddingHorizontal: 50,
    borderRadius: 30,
    gap: 10,
    shadowColor: UI_COLORS.PRIMARY,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 6,
  },
  continueButtonText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: 'white',
  },
});

export default StreakCelebrationModal;

