import React from 'react';
import {
  View,
  Text,
  StyleSheet,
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
const PRIMARY_OPACITY_10 = addOpacity(UI_COLORS.PRIMARY, '10');

const WelcomeSlide: React.FC = () => {
  return (
    <View style={styles.container}>
      <View style={styles.illustrationContainer}>
        <View style={styles.iconCircle}>
          <Ionicons name="fitness" size={80} color={UI_COLORS.PRIMARY} />
        </View>
        <View style={[styles.decorCircle, styles.decorCircle1]} />
        <View style={[styles.decorCircle, styles.decorCircle2]} />
        <View style={[styles.decorCircle, styles.decorCircle3]} />
      </View>
      <View style={styles.content}>
        <Text style={styles.title}>Welcome to{'\n'}Workout Tracker</Text>
        <Text style={styles.subtitle}>
          15 minutes a day can change your life.{'\n\n'}Set a daily challenge that you will commit to, and then stick to it. You might just become unrecognizable.
        </Text>
        <View style={styles.features}>
          <View style={styles.featureItem}>
            <Ionicons name="eye-outline" size={24} color={UI_COLORS.PRIMARY} />
            <Text style={styles.featureText}>AI Vision Tracking</Text>
          </View>
          <View style={styles.featureItem}>
            <Ionicons name="analytics-outline" size={24} color={UI_COLORS.PRIMARY} />
            <Text style={styles.featureText}>Automatic Rep Counting</Text>
          </View>
          <View style={styles.featureItem}>
            <Ionicons name="flame-outline" size={24} color={UI_COLORS.PRIMARY} />
            <Text style={styles.featureText}>Track Your Progress</Text>
          </View>
          <View style={styles.featureItem}>
            <Ionicons name="shield-outline" size={24} color={UI_COLORS.PRIMARY} />
            <Text style={styles.featureText}>Build Discipline and Strength</Text>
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
    paddingTop: 20,
  },
  illustrationContainer: {
    height: 150,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  iconCircle: {
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: PRIMARY_OPACITY_15,
    justifyContent: 'center',
    alignItems: 'center',
  },
  decorCircle: {
    position: 'absolute',
    borderRadius: 100,
    backgroundColor: PRIMARY_OPACITY_10,
  },
  decorCircle1: {
    width: 60,
    height: 60,
    top: 20,
    left: width * 0.15,
  },
  decorCircle2: {
    width: 40,
    height: 40,
    bottom: 30,
    right: width * 0.1,
  },
  decorCircle3: {
    width: 25,
    height: 25,
    top: 60,
    right: width * 0.2,
  },
  content: {
    flex: 1,
    paddingTop: 10,
  },
  title: {
    fontSize: 36,
    fontWeight: 'bold',
    color: UI_COLORS.DARK,
    marginBottom: 20,
    lineHeight: 44,
  },
  subtitle: {
    fontSize: 17,
    color: UI_COLORS.DARK,
    opacity: 0.7,
    lineHeight: 26,
    marginBottom: 32,
  },
  features: {
    gap: 16,
  },
  featureItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#F8F9FA',
    padding: 16,
    borderRadius: 12,
  },
  featureText: {
    fontSize: 16,
    color: UI_COLORS.DARK,
    fontWeight: '500',
  },
});

export default WelcomeSlide;

