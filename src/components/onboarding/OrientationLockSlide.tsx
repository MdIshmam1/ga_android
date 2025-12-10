import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  Platform,
  Linking,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { UI_COLORS } from '../../utils/constants';

// Helper function to add opacity to hex color
const addOpacity = (hex: string, opacity: string): string => {
  return `${hex}${opacity}`;
};

// Pre-compute color values
const PRIMARY_OPACITY_15 = addOpacity(UI_COLORS.PRIMARY, '15');
const PRIMARY_OPACITY_10 = addOpacity(UI_COLORS.PRIMARY, '10');
const WARNING_COLOR = '#F59E0B';
const WARNING_OPACITY_15 = '#F59E0B26';

const OrientationLockSlide: React.FC = () => {
  return (
    <View style={styles.container}>
      <View style={styles.illustrationContainer}>
        <View style={styles.iconCircle}>
          <View style={styles.phoneIcons}>
            <View style={styles.phoneContainer}>
              <Ionicons name="phone-portrait-outline" size={50} color={UI_COLORS.PRIMARY} />
              <Text style={styles.phoneLabel}>Portrait</Text>
            </View>
            <Ionicons name="swap-horizontal" size={28} color={UI_COLORS.PRIMARY} style={styles.swapIcon} />
            <View style={styles.phoneContainer}>
              <Ionicons name="phone-landscape-outline" size={50} color={UI_COLORS.PRIMARY} />
              <Text style={styles.phoneLabel}>Landscape</Text>
            </View>
          </View>
        </View>
      </View>

      <View style={styles.content}>
        <Text style={styles.title}>Enable Screen Rotation</Text>
        
        <Text style={styles.subtitle}>
          For the best workout tracking experience, please ensure your device's rotation lock is turned off.
        </Text>

        <View style={styles.warningNote}>
          <Ionicons name="lock-open-outline" size={24} color={WARNING_COLOR} />
          <View style={styles.warningContent}>
            <Text style={styles.warningTitle}>Why This Matters</Text>
            <Text style={styles.warningText}>
              Push-ups require landscape mode while squats use portrait mode. 
              If rotation is locked, exercise detection may not work correctly.
            </Text>
          </View>
        </View>

        <View style={styles.instructionCard}>
          <Text style={styles.instructionTitle}>
            {Platform.OS === 'ios' ? 'On iPhone:' : 'On Android:'}
          </Text>
          <View style={styles.instructionSteps}>
            {Platform.OS === 'ios' ? (
              <>
                <View style={styles.step}>
                  <View style={styles.stepNumber}>
                    <Text style={styles.stepNumberText}>1</Text>
                  </View>
                  <Text style={styles.stepText}>
                    Swipe down from the top-right corner to open Control Center
                  </Text>
                </View>
                <View style={styles.step}>
                  <View style={styles.stepNumber}>
                    <Text style={styles.stepNumberText}>2</Text>
                  </View>
                  <View style={styles.stepTextContainer}>
                    <Text style={styles.stepText}>
                      Look for the lock icon with a circular arrow
                    </Text>
                    <View style={styles.lockIconDemo}>
                      <Ionicons name="lock-closed" size={16} color={UI_COLORS.DARK} />
                      <Ionicons name="refresh" size={12} color={UI_COLORS.DARK} style={styles.refreshOverlay} />
                    </View>
                  </View>
                </View>
                <View style={styles.step}>
                  <View style={styles.stepNumber}>
                    <Text style={styles.stepNumberText}>3</Text>
                  </View>
                  <Text style={styles.stepText}>
                    Tap it to turn off Portrait Orientation Lock
                  </Text>
                </View>
              </>
            ) : (
              <>
                <View style={styles.step}>
                  <View style={styles.stepNumber}>
                    <Text style={styles.stepNumberText}>1</Text>
                  </View>
                  <Text style={styles.stepText}>
                    Swipe down from the top of your screen to open Quick Settings
                  </Text>
                </View>
                <View style={styles.step}>
                  <View style={styles.stepNumber}>
                    <Text style={styles.stepNumberText}>2</Text>
                  </View>
                  <Text style={styles.stepText}>
                    Look for "Auto-rotate" or "Screen rotation" toggle
                  </Text>
                </View>
                <View style={styles.step}>
                  <View style={styles.stepNumber}>
                    <Text style={styles.stepNumberText}>3</Text>
                  </View>
                  <Text style={styles.stepText}>
                    Make sure Auto-rotate is turned ON
                  </Text>
                </View>
              </>
            )}
          </View>
        </View>

        <View style={styles.tipNote}>
          <Ionicons name="bulb-outline" size={20} color={UI_COLORS.PRIMARY} />
          <Text style={styles.tipText}>
            You can re-enable rotation lock after your workout if you prefer.
          </Text>
        </View>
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
    height: 160,
    justifyContent: 'center',
    alignItems: 'center',
  },
  iconCircle: {
    width: 200,
    height: 120,
    borderRadius: 20,
    backgroundColor: PRIMARY_OPACITY_15,
    justifyContent: 'center',
    alignItems: 'center',
  },
  phoneIcons: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  phoneContainer: {
    alignItems: 'center',
  },
  phoneLabel: {
    fontSize: 11,
    color: UI_COLORS.PRIMARY,
    marginTop: 4,
    fontWeight: '500',
  },
  swapIcon: {
    marginHorizontal: 4,
  },
  content: {
    flex: 1,
    paddingTop: 16,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: UI_COLORS.DARK,
    marginBottom: 12,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 16,
    color: UI_COLORS.DARK,
    opacity: 0.7,
    lineHeight: 24,
    textAlign: 'center',
    marginBottom: 20,
  },
  warningNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: WARNING_OPACITY_15,
    padding: 14,
    borderRadius: 12,
    marginBottom: 16,
    gap: 12,
    borderLeftWidth: 3,
    borderLeftColor: WARNING_COLOR,
  },
  warningContent: {
    flex: 1,
  },
  warningTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: UI_COLORS.DARK,
    marginBottom: 4,
  },
  warningText: {
    fontSize: 13,
    color: UI_COLORS.DARK,
    opacity: 0.8,
    lineHeight: 19,
  },
  instructionCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
  },
  instructionTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: UI_COLORS.DARK,
    marginBottom: 12,
  },
  instructionSteps: {
    gap: 12,
  },
  step: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  stepNumber: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: UI_COLORS.PRIMARY,
    justifyContent: 'center',
    alignItems: 'center',
  },
  stepNumberText: {
    color: 'white',
    fontSize: 13,
    fontWeight: '600',
  },
  stepText: {
    flex: 1,
    fontSize: 14,
    color: UI_COLORS.DARK,
    opacity: 0.8,
    lineHeight: 20,
  },
  stepTextContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
  },
  lockIconDemo: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 6,
    backgroundColor: '#E2E8F0',
    padding: 4,
    borderRadius: 4,
  },
  refreshOverlay: {
    marginLeft: -8,
    marginTop: -8,
  },
  tipNote: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: PRIMARY_OPACITY_10,
    padding: 12,
    borderRadius: 10,
    gap: 10,
  },
  tipText: {
    flex: 1,
    fontSize: 13,
    color: UI_COLORS.DARK,
    opacity: 0.8,
    lineHeight: 18,
  },
});

export default OrientationLockSlide;

