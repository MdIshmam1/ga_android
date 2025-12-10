import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  TouchableOpacity,
  Dimensions,
  Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { UI_COLORS } from '../utils/constants';

const { width, height } = Dimensions.get('window');

interface TutorialOverlayProps {
  visible: boolean;
  message: string;
  position?: 'top' | 'center' | 'bottom' | 'custom';
  customPosition?: { top?: number; bottom?: number; left?: number; right?: number };
  targetElement?: 'notification' | 'streak' | 'daily_challenges' | 'diary_tab' | 'friends_tab';
  showMarker?: boolean;
  markerPosition?: { x: number; y: number };
  onContinue?: () => void;
  showContinueButton?: boolean;
  continueButtonText?: string;
}

const TutorialOverlay: React.FC<TutorialOverlayProps> = ({
  visible,
  message,
  position = 'center',
  customPosition,
  targetElement,
  showMarker = false,
  markerPosition,
  onContinue,
  showContinueButton = true,
  continueButtonText = 'Continue',
}) => {
  const flashAnimation = useRef(new Animated.Value(1)).current;
  const pulseAnimation = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (visible && showMarker) {
      // Flashing animation for markers
      const flash = Animated.loop(
        Animated.sequence([
          Animated.timing(flashAnimation, {
            toValue: 0.3,
            duration: 500,
            useNativeDriver: true,
          }),
          Animated.timing(flashAnimation, {
            toValue: 1,
            duration: 500,
            useNativeDriver: true,
          }),
        ])
      );
      flash.start();

      // Pulse animation for message
      const pulse = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnimation, {
            toValue: 1.05,
            duration: 1000,
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnimation, {
            toValue: 1,
            duration: 1000,
            useNativeDriver: true,
          }),
        ])
      );
      pulse.start();

      return () => {
        flash.stop();
        pulse.stop();
      };
    }
  }, [visible, showMarker]);

  if (!visible) return null;

  const getPositionStyle = () => {
    if (customPosition) {
      return customPosition;
    }

    switch (position) {
      case 'top':
        return { top: 100, left: 20, right: 20 };
      case 'bottom':
        return { bottom: 100, left: 20, right: 20 };
      case 'center':
        return { top: '50%', left: 20, right: 20, marginTop: -50 };
      default:
        return { top: '50%', left: 20, right: 20, marginTop: -50 };
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={() => {}}
    >
      <View style={styles.overlay}>
        {showMarker && markerPosition && (
          <Animated.View
            style={[
              styles.marker,
              {
                left: markerPosition.x,
                top: markerPosition.y,
                opacity: flashAnimation,
              },
            ]}
          >
            <Ionicons name="arrow-down" size={40} color={UI_COLORS.PRIMARY} />
          </Animated.View>
        )}

        <Animated.View
          style={[
            styles.messageContainer,
            getPositionStyle(),
            { transform: [{ scale: pulseAnimation }] },
          ]}
        >
          <View style={styles.messageBox}>
            <Text style={styles.messageText}>{message}</Text>
            {showContinueButton && onContinue && (
              <TouchableOpacity
                style={styles.continueButton}
                onPress={onContinue}
                activeOpacity={0.8}
              >
                <Text style={styles.continueButtonText}>{continueButtonText}</Text>
                <Ionicons name="arrow-forward" size={20} color="white" />
              </TouchableOpacity>
            )}
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
  },
  marker: {
    position: 'absolute',
    zIndex: 1000,
  },
  messageContainer: {
    position: 'absolute',
    zIndex: 999,
  },
  messageBox: {
    backgroundColor: 'white',
    borderRadius: 16,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
    maxWidth: width - 40,
  },
  messageText: {
    fontSize: 16,
    color: UI_COLORS.DARK,
    lineHeight: 24,
    marginBottom: 16,
  },
  continueButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: UI_COLORS.PRIMARY,
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 25,
    gap: 8,
  },
  continueButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: 'white',
  },
});

export default TutorialOverlay;

