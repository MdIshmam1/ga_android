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

interface PhonePlacementSlideProps {
  exerciseType: 'pushups' | 'squats';
}

const TipItem: React.FC<{ icon: string; text: string }> = ({ icon, text }) => (
  <View style={styles.tipItem}>
    <Ionicons name={icon} size={18} color={UI_COLORS.PRIMARY} />
    <Text style={styles.tipText}>{text}</Text>
  </View>
);

const PushupPlacementDiagram: React.FC = () => (
  <View style={styles.diagramContainer}>
    <View style={styles.floorLine} />
    <View style={styles.wall}>
      <Text style={styles.wallLabel}>Wall</Text>
    </View>
    <View style={styles.phoneOnGround}>
      <View style={styles.phoneBody}>
        <Ionicons name="camera" size={12} color="#666" />
      </View>
      <Text style={styles.phoneLabel}>Phone</Text>
    </View>
    <View style={styles.pushupFigure}>
      <View style={styles.figureHead} />
      <View style={styles.pushupBody} />
      <View style={styles.pushupArm} />
      <View style={styles.pushupLegs} />
      <Text style={styles.figureLabel}>You</Text>
    </View>
    <View style={styles.distanceIndicator}>
      <View style={styles.distanceLine} />
      <Text style={styles.distanceText}>~4-6 ft</Text>
    </View>
  </View>
);

const SquatPlacementDiagram: React.FC = () => (
  <View style={styles.diagramContainer}>
    <View style={styles.floorLine} />
    <View style={[styles.wall, styles.wallSquat]}>
      <Text style={styles.wallLabel}>Wall</Text>
    </View>
    <View style={styles.phoneUpright}>
      <View style={styles.phoneBodyUpright}>
        <Ionicons name="camera" size={12} color="#666" />
      </View>
      <Text style={styles.phoneLabel}>Phone</Text>
    </View>
    <View style={styles.squatFigure}>
      <View style={styles.figureHead} />
      <View style={styles.standingBody} />
      <View style={styles.standingLegs} />
      <Text style={styles.figureLabel}>You</Text>
    </View>
    <View style={styles.angleIndicator}>
      <Text style={styles.angleText}>45°</Text>
      <View style={styles.angleLine} />
    </View>
    <View style={[styles.distanceIndicator, styles.distanceIndicatorSquat]}>
      <View style={styles.distanceLine} />
      <Text style={styles.distanceText}>~6 ft</Text>
    </View>
  </View>
);

const PhonePlacementSlide: React.FC<PhonePlacementSlideProps> = ({ exerciseType }) => {
  const isPushups = exerciseType === 'pushups';

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.exerciseBadge}>
          <Ionicons 
            name={isPushups ? "fitness-outline" : "body-outline"} 
            size={20} 
            color={UI_COLORS.PRIMARY} 
          />
          <Text style={styles.exerciseBadgeText}>
            {isPushups ? 'Push-ups' : 'Squats'}
          </Text>
        </View>
        <Text style={styles.title}>Phone Placement</Text>
        <Text style={styles.subtitle}>
          {isPushups 
            ? 'Position your phone to the side for the best tracking accuracy'
            : 'Position your phone at an angle in front of you'
          }
        </Text>
      </View>
      <View style={styles.illustrationContainer}>
        {isPushups ? <PushupPlacementDiagram /> : <SquatPlacementDiagram />}
      </View>
      <View style={styles.tipsContainer}>
        <Text style={styles.tipsTitle}>Tips for best results:</Text>
        <View style={styles.tipsList}>
          {isPushups ? (
            <>
              <TipItem icon="phone-landscape-outline" text="Phone on its side, on the ground" />
              <TipItem icon="resize-outline" text="Lean against a wall or stable object" />
              <TipItem icon="sunny-outline" text="Make sure there's good lighting" />
              <TipItem icon="eye-outline" text="Your full body should be visible" />
            </>
          ) : (
            <>
              <TipItem icon="phone-portrait-outline" text="Phone upright, leaning against wall" />
              <TipItem icon="navigate-outline" text="Stand at a 45° angle to camera" />
              <TipItem icon="expand-outline" text="Step back ~6 feet from phone" />
              <TipItem icon="eye-outline" text="Full body from head to feet visible" />
            </>
          )}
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
    marginBottom: 24,
  },
  exerciseBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: PRIMARY_OPACITY_15,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    marginBottom: 16,
    gap: 6,
  },
  exerciseBadgeText: {
    fontSize: 14,
    fontWeight: '600',
    color: UI_COLORS.PRIMARY,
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
  illustrationContainer: {
    flex: 1,
    minHeight: 200,
    marginBottom: 24,
  },
  diagramContainer: {
    flex: 1,
    backgroundColor: '#F8F9FA',
    borderRadius: 20,
    padding: 20,
    position: 'relative',
    overflow: 'hidden',
  },
  floorLine: {
    position: 'absolute',
    bottom: 40,
    left: 20,
    right: 20,
    height: 2,
    backgroundColor: '#DDD',
  },
  wall: {
    position: 'absolute',
    left: 20,
    bottom: 40,
    width: 8,
    height: 100,
    backgroundColor: '#CCC',
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
  },
  wallSquat: {
    left: 30,
  },
  wallLabel: {
    position: 'absolute',
    top: -20,
    left: -8,
    fontSize: 10,
    color: '#999',
  },
  phoneOnGround: {
    position: 'absolute',
    left: 35,
    bottom: 42,
    alignItems: 'center',
  },
  phoneBody: {
    width: 30,
    height: 16,
    backgroundColor: '#333',
    borderRadius: 3,
    justifyContent: 'center',
    alignItems: 'center',
  },
  phoneLabel: {
    fontSize: 10,
    color: '#666',
    marginTop: 4,
  },
  phoneUpright: {
    position: 'absolute',
    left: 45,
    bottom: 42,
    alignItems: 'center',
  },
  phoneBodyUpright: {
    width: 20,
    height: 36,
    backgroundColor: '#333',
    borderRadius: 4,
    justifyContent: 'center',
    alignItems: 'center',
  },
  pushupFigure: {
    position: 'absolute',
    right: 40,
    bottom: 50,
    alignItems: 'center',
  },
  squatFigure: {
    position: 'absolute',
    right: 60,
    bottom: 42,
    alignItems: 'center',
  },
  figureHead: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: UI_COLORS.PRIMARY,
    marginBottom: 4,
  },
  pushupBody: {
    width: 60,
    height: 8,
    backgroundColor: UI_COLORS.PRIMARY,
    borderRadius: 4,
    position: 'absolute',
    top: 22,
    left: -20,
  },
  pushupArm: {
    width: 6,
    height: 20,
    backgroundColor: UI_COLORS.PRIMARY,
    borderRadius: 3,
    position: 'absolute',
    top: 28,
    left: -18,
  },
  pushupLegs: {
    width: 50,
    height: 6,
    backgroundColor: UI_COLORS.PRIMARY,
    borderRadius: 3,
    position: 'absolute',
    top: 22,
    right: -30,
  },
  standingBody: {
    width: 8,
    height: 40,
    backgroundColor: UI_COLORS.PRIMARY,
    borderRadius: 4,
  },
  standingLegs: {
    width: 8,
    height: 35,
    backgroundColor: UI_COLORS.PRIMARY,
    borderRadius: 4,
    marginTop: -2,
  },
  figureLabel: {
    fontSize: 10,
    color: '#666',
    marginTop: 4,
  },
  distanceIndicator: {
    position: 'absolute',
    bottom: 20,
    left: 70,
    right: 70,
    alignItems: 'center',
  },
  distanceIndicatorSquat: {
    left: 80,
    right: 80,
  },
  distanceLine: {
    width: '100%',
    height: 1,
    backgroundColor: '#999',
    marginBottom: 4,
  },
  distanceText: {
    fontSize: 11,
    color: '#666',
  },
  angleIndicator: {
    position: 'absolute',
    bottom: 100,
    left: width * 0.35,
    alignItems: 'center',
  },
  angleText: {
    fontSize: 14,
    fontWeight: '600',
    color: UI_COLORS.PRIMARY,
  },
  angleLine: {
    width: 40,
    height: 1,
    backgroundColor: UI_COLORS.PRIMARY,
    marginTop: 4,
    transform: [{ rotate: '-45deg' }],
  },
  tipsContainer: {
    backgroundColor: '#F8F9FA',
    borderRadius: 16,
    padding: 16,
    marginBottom: 20,
  },
  tipsTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: UI_COLORS.DARK,
    marginBottom: 12,
  },
  tipsList: {
    gap: 10,
  },
  tipItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  tipText: {
    fontSize: 14,
    color: UI_COLORS.DARK,
    opacity: 0.8,
    flex: 1,
  },
});

export default PhonePlacementSlide;

