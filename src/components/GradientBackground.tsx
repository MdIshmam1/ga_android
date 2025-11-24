import React, { useMemo } from 'react';
import { View, StyleSheet, Dimensions } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';

interface GradientBackgroundProps {
  children: React.ReactNode;
}

const GradientBackground: React.FC<GradientBackgroundProps> = ({ children }) => {
  const { width, height } = Dimensions.get('window');

  // Generate polka dots
  const polkaDots = useMemo(() => {
    const dots: Array<{ x: number; y: number; size: number }> = [];
    const dotSize = 4; // Size of each dot
    const spacing = 60; // Spacing between dots
    const density = 0.15; // Density of dots (15% of grid positions)
    const opacity = 0.3; // Opacity of dots

    // Create a grid of potential dot positions
    for (let y = spacing; y < height; y += spacing) {
      for (let x = spacing; x < width; x += spacing) {
        // Randomly place dots based on density
        if (Math.random() < density) {
          dots.push({
            x: x + (Math.random() - 0.5) * spacing * 0.5, // Add slight randomness
            y: y + (Math.random() - 0.5) * spacing * 0.5,
            size: dotSize + Math.random() * 2, // Slight size variation
          });
        }
      }
    }

    return dots;
  }, [width, height]);

  return (
    <View style={styles.container}>
      <LinearGradient
        colors={['#E0F2FE', '#7DD3FC']} // Very light blue to sky blue
        start={{ x: 0, y: 0 }}
        end={{ x: 0, y: 1 }}
        style={styles.gradient}
      >
        {/* Polka dots overlay */}
        <View style={styles.polkaContainer} pointerEvents="none">
          {polkaDots.map((dot, index) => (
            <View
              key={index}
              style={[
                styles.polkaDot,
                {
                  left: dot.x,
                  top: dot.y,
                  width: dot.size,
                  height: dot.size,
                  borderRadius: dot.size / 2,
                },
              ]}
            />
          ))}
        </View>
        {children}
      </LinearGradient>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  gradient: {
    flex: 1,
  },
  polkaContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  polkaDot: {
    position: 'absolute',
    backgroundColor: 'white',
    opacity: 0.3,
  },
});

export default GradientBackground;

