import React, { useMemo, useState, useEffect } from 'react';
import Svg, { Circle, Line, G } from 'react-native-svg';
import { Dimensions, StyleSheet, View, LayoutChangeEvent } from 'react-native';
import { POSE_CONNECTIONS, PoseLandmarkType } from '../types/pose';
import { UI_COLORS } from '../utils/constants';
import type { PoseLandmarks, Landmark } from '../types/pose';

// Skeleton color states
const SKELETON_COLORS = {
  NEUTRAL: '#808080',
  NEUTRAL_LOW_CONFIDENCE: '#505050',
  READY: '#00E676',
  READY_LOW_CONFIDENCE: '#00A54F',
  ACTIVE: '#00E5FF',
};

interface SVGPoseOverlayProps {
  landmarks: PoseLandmarks | null;
  width?: number;
  height?: number;
  orientation?: number;
  isProperStance?: boolean;
}

const SVGPoseOverlay: React.FC<SVGPoseOverlayProps> = ({
  landmarks,
  width,
  height,
  orientation = 0,
  isProperStance = false,
}) => {
  // Track actual layout dimensions
  const [layoutDimensions, setLayoutDimensions] = useState<{ width: number; height: number } | null>(null);
  
  // Get current screen dimensions as fallback
  const [screenDimensions, setScreenDimensions] = useState(Dimensions.get('window'));
  
  useEffect(() => {
    const subscription = Dimensions.addEventListener('change', ({ window }) => {
      setScreenDimensions(window);
    });
    return () => subscription?.remove();
  }, []);

  // Handle layout changes to get exact view dimensions
  const handleLayout = (event: LayoutChangeEvent) => {
    const { width: layoutWidth, height: layoutHeight } = event.nativeEvent.layout;
    setLayoutDimensions({ width: layoutWidth, height: layoutHeight });
  };

  // Priority: props > layout > screen
  const displayWidth = width ?? layoutDimensions?.width ?? screenDimensions.width;
  const displayHeight = height ?? layoutDimensions?.height ?? screenDimensions.height;

  // Determine skeleton colors based on stance
  const skeletonColor = isProperStance 
    ? SKELETON_COLORS.READY 
    : SKELETON_COLORS.NEUTRAL;
  const skeletonColorLowConfidence = isProperStance 
    ? SKELETON_COLORS.READY_LOW_CONFIDENCE 
    : SKELETON_COLORS.NEUTRAL_LOW_CONFIDENCE;

  const { landmarkCircles, connectionLines, svgWidth, svgHeight } = useMemo(() => {
    if (!landmarks || !landmarks.landmarks || landmarks.landmarks.length === 0) {
      return { landmarkCircles: [], connectionLines: [], svgWidth: displayWidth, svgHeight: displayHeight };
    }

    const points = landmarks.landmarks;
    const circles: React.ReactElement[] = [];
    const lines: React.ReactElement[] = [];

    // Coordinates are now pre-transformed in native code
    // Simple direct mapping to screen coordinates
    const transformPoint = (x: number, y: number): { x: number; y: number } => {
      return {
        x: x * displayWidth,
        y: y * displayHeight,
      };
    };
    
    // Debug logging (reduced frequency)
    if (points.length > 0 && Math.random() < 0.01) {
      const viewInfo = landmarks.viewWidth && landmarks.viewHeight 
        ? `, nativeView=${landmarks.viewWidth}x${landmarks.viewHeight}` 
        : '';
      console.log(`[SVGPoseOverlay] Display: ${displayWidth.toFixed(0)}x${displayHeight.toFixed(0)}${viewInfo}, Stance: ${isProperStance ? 'READY' : 'WAITING'}`);
    }

    // Create connection lines
    POSE_CONNECTIONS.forEach(([startIdx, endIdx], index) => {
      const startPoint = points[startIdx];
      const endPoint = points[endIdx];

      if (!startPoint || !endPoint) return;

      const startVisibility = startPoint.visibility || 0;
      const endVisibility = endPoint.visibility || 0;
      const minVisibility = Math.min(startVisibility, endVisibility);

      if (minVisibility < 0.3) return;

      const strokeColor = minVisibility > 0.5
        ? skeletonColor
        : skeletonColorLowConfidence;

      const strokeWidth = minVisibility > 0.5 ? 3 : 2;

      const start = transformPoint(startPoint.x, startPoint.y);
      const end = transformPoint(endPoint.x, endPoint.y);

      lines.push(
        <Line
          key={`connection-${index}`}
          x1={start.x}
          y1={start.y}
          x2={end.x}
          y2={end.y}
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
        />
      );
    });

    // Create landmark circles
    points.forEach((point, index) => {
      if (!point || (point.visibility || 0) < 0.3) return;

      const fillColor = (point.visibility || 0) > 0.5
        ? skeletonColor
        : skeletonColorLowConfidence;

      const radius = (point.visibility || 0) > 0.5 ? 4 : 3;

      const transformed = transformPoint(point.x, point.y);

      circles.push(
        <Circle
          key={`landmark-${index}`}
          cx={transformed.x}
          cy={transformed.y}
          r={radius}
          fill={fillColor}
          stroke="white"
          strokeWidth={1}
        />
      );
    });

    return { landmarkCircles: circles, connectionLines: lines, svgWidth: displayWidth, svgHeight: displayHeight };
  }, [landmarks, displayWidth, displayHeight, orientation, skeletonColor, skeletonColorLowConfidence, isProperStance]);

  if (!landmarks || !landmarks.landmarks) {
    return null;
  }

  return (
    <View 
      style={StyleSheet.absoluteFillObject} 
      pointerEvents="none"
      onLayout={handleLayout}
    >
      <Svg 
        width={svgWidth} 
        height={svgHeight} 
        viewBox={`0 0 ${svgWidth} ${svgHeight}`}
        style={StyleSheet.absoluteFillObject}
        preserveAspectRatio="none"
      >
        <G>
          {connectionLines}
          {landmarkCircles}
        </G>
      </Svg>
    </View>
  );
};

export default SVGPoseOverlay;