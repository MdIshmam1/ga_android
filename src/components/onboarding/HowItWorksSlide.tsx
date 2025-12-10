import React from 'react';
import {
  View,
  Text,
  StyleSheet,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { UI_COLORS } from '../../utils/constants';

// Helper function to add opacity to hex color
const addOpacity = (hex: string, opacity: string): string => {
  return `${hex}${opacity}`;
};

// Pre-compute color values to avoid issues with StyleSheet evaluation
const PRIMARY_OPACITY_15 = addOpacity(UI_COLORS.PRIMARY, '15');
const PRIMARY_OPACITY_30 = addOpacity(UI_COLORS.PRIMARY, '30');

interface StepProps {
  number: number;
  icon: string;
  title: string;
  description: string;
}

const Step: React.FC<StepProps> = ({ number, icon, title, description }) => (
  <View style={styles.stepContainer}>
    <View style={styles.stepLeft}>
      <View style={styles.stepNumber}>
        <Text style={styles.stepNumberText}>{number}</Text>
      </View>
      {number < 3 && <View style={styles.stepLine} />}
    </View>
    <View style={styles.stepContent}>
      <View style={styles.stepIconContainer}>
        <Ionicons name={icon} size={28} color={UI_COLORS.PRIMARY} />
      </View>
      <View style={styles.stepTextContainer}>
        <Text style={styles.stepTitle}>{title}</Text>
        <Text style={styles.stepDescription}>{description}</Text>
      </View>
    </View>
  </View>
);

const HowItWorksSlide: React.FC = () => {
  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>How It Works</Text>
        <Text style={styles.subtitle}>
          Getting started is easy. Just follow these 3 simple steps.
        </Text>
      </View>
      <View style={styles.stepsContainer}>
        <Step
          number={1}
          icon="phone-portrait-outline"
          title="Set Up Your Phone"
          description="Place your phone on the floor and prop it against a wall in selfie mode so the camera can see you"
        />
        <Step
          number={2}
          icon="body-outline"
          title="Get In Frame"
          description="Position yourself so your full body is visible on screen"
        />
        <Step
          number={3}
          icon="checkmark-circle-outline"
          title="Start Exercising"
          description="We'll automatically count your reps and track your form"
        />
      </View>
      <View style={styles.illustrationContainer}>
        <View style={styles.phoneFrame}>
          <View style={styles.phoneScreen}>
            <Ionicons name="person-outline" size={40} color={UI_COLORS.PRIMARY} />
            <View style={styles.repCounter}>
              <Text style={styles.repNumber}>5</Text>
              <Text style={styles.repLabel}>reps</Text>
            </View>
          </View>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 80,
  },
  header: {
    marginBottom: 40,
  },
  title: {
    fontSize: 32,
    fontWeight: 'bold',
    color: UI_COLORS.DARK,
    marginBottom: 12,
  },
  subtitle: {
    fontSize: 17,
    color: UI_COLORS.DARK,
    opacity: 0.7,
    lineHeight: 24,
  },
  stepsContainer: {
    flex: 1,
  },
  stepContainer: {
    flexDirection: 'row',
    marginBottom: 8,
  },
  stepLeft: {
    alignItems: 'center',
    marginRight: 16,
  },
  stepNumber: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: UI_COLORS.PRIMARY,
    justifyContent: 'center',
    alignItems: 'center',
  },
  stepNumberText: {
    color: 'white',
    fontSize: 16,
    fontWeight: 'bold',
  },
  stepLine: {
    width: 2,
    flex: 1,
    backgroundColor: PRIMARY_OPACITY_30,
    marginVertical: 8,
  },
  stepContent: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#F8F9FA',
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
  },
  stepIconContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: PRIMARY_OPACITY_15,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  stepTextContainer: {
    flex: 1,
  },
  stepTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: UI_COLORS.DARK,
    marginBottom: 4,
  },
  stepDescription: {
    fontSize: 14,
    color: UI_COLORS.DARK,
    opacity: 0.7,
    lineHeight: 20,
  },
  illustrationContainer: {
    alignItems: 'center',
    paddingBottom: 20,
  },
  phoneFrame: {
    width: 100,
    height: 140,
    borderRadius: 16,
    borderWidth: 3,
    borderColor: UI_COLORS.DARK,
    padding: 4,
    backgroundColor: '#F8F9FA',
  },
  phoneScreen: {
    flex: 1,
    borderRadius: 12,
    backgroundColor: '#E8E8E8',
    justifyContent: 'center',
    alignItems: 'center',
  },
  repCounter: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginTop: 8,
  },
  repNumber: {
    fontSize: 24,
    fontWeight: 'bold',
    color: UI_COLORS.PRIMARY,
  },
  repLabel: {
    fontSize: 12,
    color: UI_COLORS.DARK,
    marginLeft: 4,
  },
});

export default HowItWorksSlide;

