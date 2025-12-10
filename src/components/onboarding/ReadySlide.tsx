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
      <View style={styles.content}>
        <Text style={styles.title}>Record Your First Workout</Text>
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
            "Action is the fundamental key behind all success"
          </Text>
        </View>
        <TouchableOpacity 
          style={styles.getStartedButton}
          onPress={onGetStarted}
          activeOpacity={0.8}
        >
          <Text style={styles.getStartedText}>DO IT NOW</Text>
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
  content: {
    flex: 1,
    paddingTop: 60,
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
    paddingVertical: 20,
    paddingHorizontal: 50,
    borderRadius: 30,
    gap: 10,
    shadowColor: UI_COLORS.PRIMARY,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.4,
    shadowRadius: 10,
    elevation: 6,
  },
  getStartedText: {
    fontSize: 20,
    fontWeight: 'bold',
    color: 'white',
    letterSpacing: 1,
  },
});

export default ReadySlide;

