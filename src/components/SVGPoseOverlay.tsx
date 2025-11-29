import React, { useMemo, useState, useEffect } from 'react';
import Svg, { Circle, Line, G } from 'react-native-svg';
import { Dimensions, StyleSheet, View } from 'react-native';
import { POSE_CONNECTIONS, PoseLandmarkType } from '../types/pose';
import { UI_COLORS } from '../utils/constants';
import type { PoseLandmarks, Landmark } from '../types/pose';

// Skeleton color states
const SKELETON_COLORS = {
  // Waiting for proper stance - neutral grey
  NEUTRAL: '#808080',
  NEUTRAL_LOW_CONFIDENCE: '#505050',
  
  // Proper stance achieved - ready green
  READY: '#00E676',  // Vibrant green
  READY_LOW_CONFIDENCE: '#00A54F',
  
  // Active exercise detection (future use)
  ACTIVE: '#00E5FF',  // Cyan for active tracking
};

interface SVGPoseOverlayProps {
  landmarks: PoseLandmarks | null;
  width?: number;
  height?: number;
  orientation?: number; // 0=portrait, 90=landscapeLeft, 180=upsideDown, 270=landscapeRight
  isProperStance?: boolean; // New prop for stance-based coloring
}

const SVGPoseOverlay: React.FC<SVGPoseOverlayProps> = ({
  landmarks,
  width,
  height,
  orientation = 0,
  isProperStance = false,
}) => {
  // Get current screen dimensions (they update with orientation)
  const [dimensions, setDimensions] = useState(Dimensions.get('window'));
  
  useEffect(() => {
    const subscription = Dimensions.addEventListener('change', ({ window }) => {
      setDimensions(window);
    });
    return () => subscription?.remove();
  }, []);

  const displayWidth = width ?? dimensions.width;
  const displayHeight = height ?? dimensions.height;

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

    // MediaPipe coordinates are normalized (0-1) relative to pixel buffer
    // Pixel buffer is always portrait (e.g., 720x1280)
    // Camera preview rotates, but MediaPipe coordinates stay in portrait space
    // We need to transform coordinates to match the rotated preview
    
    const points = landmarks.landmarks;
    const circles: React.ReactElement[] = [];
    const lines: React.ReactElement[] = [];

    // Transform coordinates: rotate from portrait space to current screen orientation
    // Note: Camera preview uses .resizeAspectFill, so it may crop, but we'll use full screen dimensions
    const transformPoint = (x: number, y: number): { x: number; y: number } => {
      let transformedX: number;
      let transformedY: number;

      switch (orientation) {
        case 0: // Portrait - direct mapping
          transformedX = x * displayWidth;
          transformedY = y * displayHeight;
          break;
        case 90: // Landscape Left - rotate 90° clockwise
          // MediaPipe coordinates are in portrait space (0-1)
          // Rotate 90° clockwise: (x, y) -> (1-y, x)
          // Then scale to landscape screen
          transformedX = (1 - y) * displayWidth;
          transformedY = x * displayHeight;
          break;
        case 180: // Upside Down
          transformedX = (1 - x) * displayWidth;
          transformedY = (1 - y) * displayHeight;
          break;
        case 270: // Landscape Right - rotate 90° counter-clockwise
          // Rotate 90° counter-clockwise: (x, y) -> (y, 1-x)
          // Then scale to landscape screen
          transformedX = y * displayWidth;
          transformedY = (1 - x) * displayHeight;
          break;
        default:
          transformedX = x * displayWidth;
          transformedY = y * displayHeight;
      }

      return { x: transformedX, y: transformedY };
    };
    
    // Debug: Log first landmark transformation occasionally
    if (points.length > 0 && Math.random() < 0.01) {
      console.log(`[SVGPoseOverlay] Orientation: ${orientation}°, Original: (${points[0].x.toFixed(3)}, ${points[0].y.toFixed(3)}), Transformed: (${transformPoint(points[0].x, points[0].y).x.toFixed(1)}, ${transformPoint(points[0].x, points[0].y).y.toFixed(1)}), Screen: ${displayWidth}x${displayHeight}, Stance: ${isProperStance ? 'READY' : 'WAITING'}`);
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

      // Use stance-aware colors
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

      // Use stance-aware colors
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
    <View style={StyleSheet.absoluteFillObject} pointerEvents="none">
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
