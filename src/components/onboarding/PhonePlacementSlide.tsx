import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  Dimensions,
  Image,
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
    <View style={styles.pushupInstructionIndicator}>
      <Text style={styles.pushupInstructionText}>Side profile facing the camera</Text>
    </View>
    <View style={styles.pushupFigure}>
      <Image 
        source={require('../../assets/images/pushup-stick-figure.png')}
        style={styles.pushupFigureImage}
        resizeMode="contain"
      />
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
    <View style={styles.angleIndicator}>
      <Text style={styles.angleInstructionText}>Rotate 45° away from the camera</Text>
    </View>
    <View style={styles.squatFigure}>
      <Image 
        source={require('../../assets/images/squat-stick-figure.png')}
        style={styles.squatFigureImage}
        resizeMode="contain"
      />
      <Text style={styles.figureLabel}>You</Text>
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
        <Text style={styles.title}>
          {isPushups ? 'Push-Ups Phone Placement' : 'Squats Phone Placement'}
        </Text>
        <Text style={styles.subtitle}>
          {isPushups 
            ? 'Position your phone sideways (landscape) and in selfie mode, so that you can see yourself on your screen. Record with your side profile facing the camera.'
            : 'Place your phone upright (portrait) and in selfie mode, so that you can see yourself on your screen'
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
              <TipItem icon="phone-landscape-outline" text="Phone on its side, on the ground, leaning against a wall" />
              <TipItem icon="resize-outline" text="Do push ups with your side profile facing the camera" />
              <TipItem icon="sunny-outline" text="Make sure there's good lighting" />
              <TipItem icon="eye-outline" text="Your full body should be visible" />
            </>
          ) : (
            <>
              <TipItem icon="phone-portrait-outline" text="Phone upright, leaning against wall" />
              <TipItem icon="navigate-outline" text="Stand in front of the camera, and rotate your body 45° (half way between a front view and side view)." />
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
    paddingTop: 20,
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
    minWidth: 40,
    textAlign: 'left',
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
  pushupInstructionIndicator: {
    position: 'absolute',
    right: 40,
    bottom: 140,
    alignItems: 'center',
  },
  pushupInstructionText: {
    fontSize: 11,
    fontWeight: '500',
    color: UI_COLORS.DARK,
    opacity: 0.8,
  },
  pushupFigure: {
    position: 'absolute',
    right: 40,
    bottom: 50,
    alignItems: 'center',
  },
  pushupFigureImage: {
    width: 120,
    height: 60,
  },
  squatFigure: {
    position: 'absolute',
    right: 60,
    bottom: 42,
    alignItems: 'center',
  },
  squatFigureImage: {
    width: 80,
    height: 100,
  },
  figureHead: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: UI_COLORS.PRIMARY,
  },
  pushupBody: {
    width: 70,
    height: 8,
    backgroundColor: UI_COLORS.PRIMARY,
    borderRadius: 4,
    position: 'absolute',
    top: 18,
    left: 10,
  },
  pushupArm: {
    width: 6,
    height: 22,
    backgroundColor: UI_COLORS.PRIMARY,
    borderRadius: 3,
    position: 'absolute',
    top: 26,
    left: 12,
  },
  pushupLegs: {
    width: 60,
    height: 6,
    backgroundColor: UI_COLORS.PRIMARY,
    borderRadius: 3,
    position: 'absolute',
    top: 18,
    left: 80,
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
    bottom: 160,
    left: width * 0.35,
    alignItems: 'center',
  },
  angleInstructionText: {
    fontSize: 11,
    fontWeight: '500',
    color: UI_COLORS.DARK,
    marginBottom: 4,
    opacity: 0.8,
  },
  angleText: {
    fontSize: 14,
    fontWeight: '600',
    color: UI_COLORS.PRIMARY,
  },
  angleArc: {
    width: 40,
    height: 40,
    borderTopWidth: 2,
    borderRightWidth: 2,
    borderTopRightRadius: 40,
    borderColor: UI_COLORS.PRIMARY,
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

