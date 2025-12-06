import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Dimensions,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { UI_COLORS } from '../../utils/constants';

const { width } = Dimensions.get('window');

// Helper function to add opacity to hex color
const addOpacity = (hex: string, opacity: string): string => {
  return `${hex}${opacity}`;
};

// Pre-compute color values to avoid issues with StyleSheet evaluation
const PRIMARY_OPACITY_15 = addOpacity(UI_COLORS.PRIMARY, '15');
const PRIMARY_OPACITY_08 = addOpacity(UI_COLORS.PRIMARY, '08');

interface ReadySlideProps {
  onGetStarted?: () => void;
}

const ReadySlide: React.FC<ReadySlideProps> = ({ onGetStarted }) => {
  return (
    <View style={styles.container}>
      <View style={styles.illustrationContainer}>
        <View style={styles.celebrationCircle}>
          <Ionicons name="rocket" size={70} color={UI_COLORS.PRIMARY} />
        </View>
        
        <View style={[styles.confetti, styles.confetti1]}>
          <Ionicons name="star" size={24} color="#FFD700" />
        </View>
        <View style={[styles.confetti, styles.confetti2]}>
          <Ionicons name="fitness" size={20} color={UI_COLORS.PRIMARY} />
        </View>
        <View style={[styles.confetti, styles.confetti3]}>
          <Ionicons name="flame" size={22} color="#FF6B6B" />
        </View>
        <View style={[styles.confetti, styles.confetti4]}>
          <Ionicons name="trophy" size={20} color="#FFD700" />
        </View>
        <View style={[styles.confetti, styles.confetti5]}>
          <Ionicons name="heart" size={18} color="#FF6B6B" />
        </View>
      </View>
      <View style={styles.content}>
        <Text style={styles.title}>You're All Set!</Text>
        <Text style={styles.subtitle}>
          Start your fitness journey today. Track your workouts, count your reps, and crush your goals.
        </Text>
        <View style={styles.statsPreview}>
          <View style={styles.statItem}>
            <View style={styles.statIconContainer}>
              <Ionicons name="barbell-outline" size={24} color={UI_COLORS.PRIMARY} />
            </View>
            <Text style={styles.statLabel}>Push-ups</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statItem}>
            <View style={styles.statIconContainer}>
              <Ionicons name="body-outline" size={24} color={UI_COLORS.PRIMARY} />
            </View>
            <Text style={styles.statLabel}>Squats</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statItem}>
            <View style={styles.statIconContainer}>
              <Ionicons name="add-circle-outline" size={24} color={UI_COLORS.PRIMARY} />
            </View>
            <Text style={styles.statLabel}>More Soon</Text>
          </View>
        </View>
        <View style={styles.motivationalContainer}>
          <Text style={styles.motivationalText}>
            "Every rep counts. Let's make them all count together."
          </Text>
        </View>
        <TouchableOpacity 
          style={styles.getStartedButton}
          onPress={onGetStarted}
          activeOpacity={0.8}
        >
          <Text style={styles.getStartedText}>Get Started</Text>
          <Ionicons name="arrow-forward" size={22} color="white" />
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 40,
  },
  illustrationContainer: {
    height: 200,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  celebrationCircle: {
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: PRIMARY_OPACITY_15,
    justifyContent: 'center',
    alignItems: 'center',
  },
  confetti: {
    position: 'absolute',
  },
  confetti1: {
    top: 20,
    left: width * 0.15,
  },
  confetti2: {
    top: 40,
    right: width * 0.12,
  },
  confetti3: {
    bottom: 40,
    left: width * 0.1,
  },
  confetti4: {
    bottom: 20,
    right: width * 0.15,
  },
  confetti5: {
    top: 70,
    left: width * 0.05,
  },
  content: {
    flex: 1,
    paddingTop: 20,
  },
  title: {
    fontSize: 36,
    fontWeight: 'bold',
    color: UI_COLORS.DARK,
    marginBottom: 12,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 17,
    color: UI_COLORS.DARK,
    opacity: 0.7,
    lineHeight: 26,
    textAlign: 'center',
    marginBottom: 32,
  },
  statsPreview: {
    flexDirection: 'row',
    backgroundColor: '#F8F9FA',
    borderRadius: 16,
    padding: 20,
    marginBottom: 24,
  },
  statItem: {
    flex: 1,
    alignItems: 'center',
  },
  statIconContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: PRIMARY_OPACITY_15,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  statLabel: {
    fontSize: 13,
    color: UI_COLORS.DARK,
    fontWeight: '500',
  },
  statDivider: {
    width: 1,
    backgroundColor: '#E0E0E0',
    marginVertical: 8,
  },
  motivationalContainer: {
    backgroundColor: PRIMARY_OPACITY_08,
    borderRadius: 12,
    padding: 16,
    marginBottom: 32,
    borderLeftWidth: 3,
    borderLeftColor: UI_COLORS.PRIMARY,
  },
  motivationalText: {
    fontSize: 15,
    color: UI_COLORS.DARK,
    fontStyle: 'italic',
    lineHeight: 22,
    textAlign: 'center',
  },
  getStartedButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: UI_COLORS.PRIMARY,
    paddingVertical: 18,
    paddingHorizontal: 40,
    borderRadius: 30,
    gap: 10,
    shadowColor: UI_COLORS.PRIMARY,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  getStartedText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: 'white',
  },
});

export default ReadySlide;

