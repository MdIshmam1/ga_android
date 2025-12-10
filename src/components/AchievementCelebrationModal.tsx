import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  Animated,
  Dimensions,
  Easing,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { UI_COLORS } from '../utils/constants';
import { AchievementResult } from '../services/AchievementService';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

// Pre-computed colors
const OVERLAY_COLOR = 'rgba(0, 0, 0, 0.85)';
const MODAL_BACKGROUND = '#1C1C1E';
const CONFETTI_COLORS = ['#FFD700', '#FF6B6B', '#4ECDC4', '#45B7D1', '#96CEB4', '#FFEAA7'];

interface AchievementCelebrationModalProps {
  visible: boolean;
  achievement: AchievementResult | null;
  onDismiss: () => void;
}

interface ConfettiPiece {
  id: number;
  x: Animated.Value;
  y: Animated.Value;
  rotate: Animated.Value;
  color: string;
  size: number;
}

const AchievementCelebrationModal: React.FC<AchievementCelebrationModalProps> = ({
  visible,
  achievement,
  onDismiss,
}) => {
  const scaleAnim = useRef(new Animated.Value(0)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;
  const trophyBounce = useRef(new Animated.Value(0)).current;
  const glowAnim = useRef(new Animated.Value(0)).current;
  const [confettiPieces, setConfettiPieces] = useState<ConfettiPiece[]>([]);

  useEffect(() => {
    if (visible && achievement) {
      // Create confetti pieces
      createConfetti();

      // Entrance animation
      Animated.parallel([
        Animated.spring(scaleAnim, {
          toValue: 1,
          tension: 50,
          friction: 7,
          useNativeDriver: true,
        }),
        Animated.timing(opacityAnim, {
          toValue: 1,
          duration: 300,
          useNativeDriver: true,
        }),
      ]).start();

      // Trophy bounce animation
      Animated.loop(
        Animated.sequence([
          Animated.timing(trophyBounce, {
            toValue: -10,
            duration: 400,
            easing: Easing.ease,
            useNativeDriver: true,
          }),
          Animated.timing(trophyBounce, {
            toValue: 0,
            duration: 400,
            easing: Easing.ease,
            useNativeDriver: true,
          }),
        ])
      ).start();

      // Glow animation
      Animated.loop(
        Animated.sequence([
          Animated.timing(glowAnim, {
            toValue: 1,
            duration: 1000,
            easing: Easing.ease,
            useNativeDriver: true,
          }),
          Animated.timing(glowAnim, {
            toValue: 0,
            duration: 1000,
            easing: Easing.ease,
            useNativeDriver: true,
          }),
        ])
      ).start();
    } else {
      // Reset animations
      scaleAnim.setValue(0);
      opacityAnim.setValue(0);
      trophyBounce.setValue(0);
      glowAnim.setValue(0);
      setConfettiPieces([]);
    }
  }, [visible, achievement]);

  const createConfetti = () => {
    const pieces: ConfettiPiece[] = [];
    const numPieces = 30;

    for (let i = 0; i < numPieces; i++) {
      const startX = Math.random() * SCREEN_WIDTH;
      const piece: ConfettiPiece = {
        id: i,
        x: new Animated.Value(startX),
        y: new Animated.Value(-50),
        rotate: new Animated.Value(0),
        color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
        size: Math.random() * 10 + 6,
      };

      // Animate each piece
      const duration = 2000 + Math.random() * 1500;
      const delay = Math.random() * 500;

      Animated.parallel([
        Animated.timing(piece.y, {
          toValue: SCREEN_HEIGHT + 50,
          duration,
          delay,
          easing: Easing.linear,
          useNativeDriver: true,
        }),
        Animated.timing(piece.x, {
          toValue: startX + (Math.random() - 0.5) * 100,
          duration,
          delay,
          easing: Easing.ease,
          useNativeDriver: true,
        }),
        Animated.timing(piece.rotate, {
          toValue: 360 * (Math.random() > 0.5 ? 1 : -1),
          duration,
          delay,
          easing: Easing.linear,
          useNativeDriver: true,
        }),
      ]).start();

      pieces.push(piece);
    }

    setConfettiPieces(pieces);
  };

  const handleDismiss = () => {
    Animated.parallel([
      Animated.timing(scaleAnim, {
        toValue: 0,
        duration: 200,
        useNativeDriver: true,
      }),
      Animated.timing(opacityAnim, {
        toValue: 0,
        duration: 200,
        useNativeDriver: true,
      }),
    ]).start(() => {
      onDismiss();
    });
  };

  const getAchievementConfig = () => {
    if (!achievement) return { icon: 'trophy', title: 'Achievement!', color: '#FFD700' };

    switch (achievement.type) {
      case 'single_set_max':
        return {
          icon: 'trophy',
          title: 'NEW SINGLE SET RECORD!',
          color: '#FFD700',
          subtitle: `${achievement.exerciseName || 'Exercise'}`,
        };
      case 'daily_max':
        return {
          icon: 'flame',
          title: 'NEW DAILY RECORD!',
          color: '#FF6B6B',
          subtitle: `${achievement.exerciseName || 'Exercise'}`,
        };
      case 'longest_streak':
        return {
          icon: 'ribbon',
          title: 'NEW STREAK RECORD!',
          color: '#4ECDC4',
          subtitle: 'Daily Challenge Streak',
        };
      case 'challenge_win':
        return {
          icon: 'medal',
          title: 'CHALLENGE WON!',
          color: '#45B7D1',
          subtitle: 'Social Challenge',
        };
      default:
        return {
          icon: 'trophy',
          title: 'ACHIEVEMENT UNLOCKED!',
          color: '#FFD700',
          subtitle: '',
        };
    }
  };

  const config = getAchievementConfig();
  const glowOpacity = glowAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.3, 0.7],
  });

  if (!visible || !achievement) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={handleDismiss}
    >
      <View style={styles.overlay}>
        {/* Confetti */}
        {confettiPieces.map((piece) => (
          <Animated.View
            key={piece.id}
            style={[
              styles.confettiPiece,
              {
                backgroundColor: piece.color,
                width: piece.size,
                height: piece.size * 1.5,
                transform: [
                  { translateX: piece.x },
                  { translateY: piece.y },
                  {
                    rotate: piece.rotate.interpolate({
                      inputRange: [0, 360],
                      outputRange: ['0deg', '360deg'],
                    }),
                  },
                ],
              },
            ]}
          />
        ))}

        {/* Modal Content */}
        <Animated.View
          style={[
            styles.modalContainer,
            {
              opacity: opacityAnim,
              transform: [{ scale: scaleAnim }],
            },
          ]}
        >
          {/* Glow effect behind trophy */}
          <Animated.View
            style={[
              styles.glowCircle,
              {
                backgroundColor: config.color,
                opacity: glowOpacity,
              },
            ]}
          />

          {/* Trophy/Icon */}
          <Animated.View
            style={[
              styles.iconContainer,
              {
                transform: [{ translateY: trophyBounce }],
              },
            ]}
          >
            <View style={[styles.iconCircle, { backgroundColor: config.color + '30' }]}>
              <Ionicons name={config.icon as any} size={64} color={config.color} />
            </View>
          </Animated.View>

          {/* Title */}
          <Text style={styles.title}>{config.title}</Text>

          {/* Subtitle */}
          {config.subtitle && <Text style={styles.subtitle}>{config.subtitle}</Text>}

          {/* Value comparison */}
          <View style={styles.valueContainer}>
            {achievement.previousValue !== null && (
              <View style={styles.valueRow}>
                <Text style={styles.valueLabel}>Previous</Text>
                <Text style={styles.previousValue}>{achievement.previousValue}</Text>
              </View>
            )}
            <View style={styles.newValueContainer}>
              <Text style={styles.newValueLabel}>NEW RECORD</Text>
              <Text style={[styles.newValue, { color: config.color }]}>
                {achievement.newValue}
                {achievement.type === 'longest_streak' && (
                  <Text style={styles.valueUnit}> days</Text>
                )}
                {(achievement.type === 'single_set_max' || achievement.type === 'daily_max') && (
                  <Text style={styles.valueUnit}> reps</Text>
                )}
                {achievement.type === 'challenge_win' && (
                  <Text style={styles.valueUnit}> wins</Text>
                )}
              </Text>
            </View>
          </View>

          {/* Dismiss button */}
          <TouchableOpacity
            style={[styles.button, { backgroundColor: config.color }]}
            onPress={handleDismiss}
            activeOpacity={0.8}
          >
            <Text style={styles.buttonText}>Keep Going! 💪</Text>
          </TouchableOpacity>
        </Animated.View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: OVERLAY_COLOR,
    justifyContent: 'center',
    alignItems: 'center',
  },
  confettiPiece: {
    position: 'absolute',
    borderRadius: 2,
  },
  modalContainer: {
    backgroundColor: MODAL_BACKGROUND,
    borderRadius: 24,
    padding: 32,
    alignItems: 'center',
    width: SCREEN_WIDTH * 0.85,
    maxWidth: 360,
  },
  glowCircle: {
    position: 'absolute',
    top: -40,
    width: 200,
    height: 200,
    borderRadius: 100,
    transform: [{ scaleX: 1.5 }],
  },
  iconContainer: {
    marginBottom: 24,
    zIndex: 1,
  },
  iconCircle: {
    width: 120,
    height: 120,
    borderRadius: 60,
    justifyContent: 'center',
    alignItems: 'center',
  },
  title: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#FFFFFF',
    textAlign: 'center',
    marginBottom: 8,
    letterSpacing: 1,
  },
  subtitle: {
    fontSize: 16,
    color: 'rgba(255, 255, 255, 0.7)',
    textAlign: 'center',
    marginBottom: 24,
  },
  valueContainer: {
    alignItems: 'center',
    marginBottom: 32,
    width: '100%',
  },
  valueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  valueLabel: {
    fontSize: 14,
    color: 'rgba(255, 255, 255, 0.5)',
    marginRight: 8,
  },
  previousValue: {
    fontSize: 18,
    color: 'rgba(255, 255, 255, 0.5)',
    textDecorationLine: 'line-through',
  },
  newValueContainer: {
    alignItems: 'center',
  },
  newValueLabel: {
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.6)',
    letterSpacing: 2,
    marginBottom: 4,
  },
  newValue: {
    fontSize: 48,
    fontWeight: 'bold',
  },
  valueUnit: {
    fontSize: 20,
    fontWeight: 'normal',
  },
  button: {
    paddingVertical: 16,
    paddingHorizontal: 48,
    borderRadius: 30,
  },
  buttonText: {
    fontSize: 18,
    fontWeight: '600',
    color: '#000000',
  },
});

export default AchievementCelebrationModal;

