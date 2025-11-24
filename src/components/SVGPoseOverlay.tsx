import React, { useMemo, useState, useEffect } from 'react';
import Svg, { Circle, Line, G } from 'react-native-svg';
import { Dimensions, StyleSheet, View } from 'react-native';
import { POSE_CONNECTIONS, PoseLandmarkType } from '../types/pose';
import { UI_COLORS } from '../utils/constants';
import type { PoseLandmarks, Landmark } from '../types/pose';

interface SVGPoseOverlayProps {
  landmarks: PoseLandmarks | null;
  width?: number;
  height?: number;
  orientation?: number; // 0=portrait, 90=landscapeLeft, 180=upsideDown, 270=landscapeRight
}

const SVGPoseOverlay: React.FC<SVGPoseOverlayProps> = ({
  landmarks,
  width,
  height,
  orientation = 0,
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

  const { landmarkCircles, connectionLines, svgWidth, svgHeight } = useMemo(() => {
    if (!landmarks || !landmarks.landmarks || landmarks.landmarks.length === 0) {
      return { landmarkCircles: [], connectionLines: [], svgWidth: displayWidth, svgHeight: displayHeight };
    }

    // Determine actual display dimensions based on orientation
    const isLandscape = orientation === 90 || orientation === 270;
    const finalWidth = isLandscape ? displayHeight : displayWidth;
    const finalHeight = isLandscape ? displayWidth : displayHeight;

    const points = landmarks.landmarks;
    const circles: React.ReactElement[] = [];
    const lines: React.ReactElement[] = [];

    // Transform coordinates based on orientation
    const transformPoint = (x: number, y: number): { x: number; y: number } => {
      let transformedX = x;
      let transformedY = y;

      switch (orientation) {
        case 0: // Portrait (default)
          transformedX = x * finalWidth;
          transformedY = y * finalHeight;
          break;
        case 90: // Landscape Left (device rotated left)
          // Rotate 90 degrees clockwise
          transformedX = (1 - y) * finalWidth;
          transformedY = x * finalHeight;
          break;
        case 180: // Upside Down
          transformedX = (1 - x) * finalWidth;
          transformedY = (1 - y) * finalHeight;
          break;
        case 270: // Landscape Right (device rotated right)
          // Rotate 90 degrees counter-clockwise
          transformedX = y * finalWidth;
          transformedY = (1 - x) * finalHeight;
          break;
        default:
          transformedX = x * finalWidth;
          transformedY = y * finalHeight;
      }

      return { x: transformedX, y: transformedY };
    };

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
        ? UI_COLORS.SKELETON_COLOR
        : UI_COLORS.SKELETON_COLOR_LOW_CONFIDENCE;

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
        ? UI_COLORS.SKELETON_COLOR
        : UI_COLORS.SKELETON_COLOR_LOW_CONFIDENCE;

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

    return { landmarkCircles: circles, connectionLines: lines, svgWidth: finalWidth, svgHeight: finalHeight };
  }, [landmarks, displayWidth, displayHeight, orientation]);

  if (!landmarks || !landmarks.landmarks) {
    return null;
  }

  return (
    <View style={StyleSheet.absoluteFillObject} pointerEvents="none">
      <Svg width={svgWidth} height={svgHeight} style={StyleSheet.absoluteFillObject}>
        <G>
          {connectionLines}
          {landmarkCircles}
        </G>
      </Svg>
    </View>
  );
};

export default SVGPoseOverlay;