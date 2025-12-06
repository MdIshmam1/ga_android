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
import Ionicons from 'react-native-vector-icons/Ionicons';
import { UI_COLORS } from '../utils/constants';

const { width: screenWidth, height: screenHeight } = Dimensions.get('window');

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
  const fireOpacity = useRef(new Animated.Value(0)).current;
  const textScale = useRef(new Animated.Value(0)).current;
  const textOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      // Reset animations
      fireScale.setValue(0);
      fireOpacity.setValue(0);
      textScale.setValue(0);
      textOpacity.setValue(0);

      // Animate fire icon
      Animated.sequence([
        Animated.parallel([
          Animated.spring(fireScale, {
            toValue: 1,
            tension: 50,
            friction: 7,
            useNativeDriver: true,
          }),
          Animated.timing(fireOpacity, {
            toValue: 1,
            duration: 300,
            useNativeDriver: true,
          }),
        ]),
        // Then animate text
        Animated.parallel([
          Animated.spring(textScale, {
            toValue: 1,
            tension: 50,
            friction: 7,
            useNativeDriver: true,
          }),
          Animated.timing(textOpacity, {
            toValue: 1,
            duration: 300,
            useNativeDriver: true,
          }),
        ]),
      ]).start();

      // Auto-dismiss after 4 seconds
      const timer = setTimeout(() => {
        onClose();
      }, 4000);

      return () => clearTimeout(timer);
    }
  }, [visible]);

  // Continuous pulsing animation for fire
  useEffect(() => {
    if (visible) {
      const pulseAnimation = Animated.loop(
        Animated.sequence([
          Animated.timing(fireScale, {
            toValue: 1.1,
            duration: 800,
            useNativeDriver: true,
          }),
          Animated.timing(fireScale, {
            toValue: 1,
            duration: 800,
            useNativeDriver: true,
          }),
        ])
      );
      pulseAnimation.start();

      return () => pulseAnimation.stop();
    }
  }, [visible]);

  return (
    <Modal
      visible={visible}
      transparent={true}
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.modalOverlay}>
        <TouchableOpacity
          style={styles.backdrop}
          activeOpacity={1}
          onPress={onClose}
        />
        <View style={styles.modalContent}>
          {/* Fire Icon with Animation */}
          <Animated.View
            style={[
              styles.fireContainer,
              {
                transform: [{ scale: fireScale }],
                opacity: fireOpacity,
              },
            ]}
          >
            <Ionicons name="flame" size={120} color={UI_COLORS.DANGER} />
          </Animated.View>

          {/* Streak Count Text */}
          <Animated.View
            style={[
              styles.textContainer,
              {
                transform: [{ scale: textScale }],
                opacity: textOpacity,
              },
            ]}
          >
            <Text style={styles.streakNumber}>{streakCount}</Text>
            <Text style={styles.streakLabel}>Day Winning Streak!</Text>
            <Text style={styles.celebrationText}>🔥 Keep it up! 🔥</Text>
          </Animated.View>

          {/* Close Button */}
          <TouchableOpacity
            onPress={onClose}
            style={styles.closeButton}
          >
            <Text style={styles.closeButtonText}>Continue</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  modalContent: {
    backgroundColor: 'white',
    borderRadius: 30,
    padding: 40,
    width: screenWidth * 0.85,
    maxWidth: 400,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.3,
    shadowRadius: 20,
    elevation: 10,
  },
  fireContainer: {
    marginBottom: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textContainer: {
    alignItems: 'center',
    marginBottom: 30,
  },
  streakNumber: {
    fontSize: 64,
    fontWeight: 'bold',
    color: UI_COLORS.DANGER,
    marginBottom: 8,
  },
  streakLabel: {
    fontSize: 28,
    fontWeight: '600',
    color: UI_COLORS.DARK,
    marginBottom: 12,
  },
  celebrationText: {
    fontSize: 18,
    color: UI_COLORS.DARK,
    textAlign: 'center',
  },
  closeButton: {
    backgroundColor: UI_COLORS.PRIMARY,
    paddingHorizontal: 40,
    paddingVertical: 16,
    borderRadius: 25,
    minWidth: 150,
    alignItems: 'center',
  },
  closeButtonText: {
    color: 'white',
    fontSize: 18,
    fontWeight: '600',
  },
});

export default StreakCelebrationModal;

