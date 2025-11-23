import React, { useMemo } from 'react';
import Svg, { Circle, Line, G } from 'react-native-svg';
import { Dimensions, StyleSheet, View } from 'react-native';
import { POSE_CONNECTIONS, PoseLandmarkType } from '../types/pose';
import { UI_COLORS } from '../utils/constants';
import type { PoseLandmarks, Landmark } from '../types/pose';

const { width: screenWidth, height: screenHeight } = Dimensions.get('window');

interface SVGPoseOverlayProps {
  landmarks: PoseLandmarks | null;
  width?: number;
  height?: number;
}

const SVGPoseOverlay: React.FC<SVGPoseOverlayProps> = ({
  landmarks,
  width = screenWidth,
  height = screenHeight,
}) => {
  const { landmarkCircles, connectionLines } = useMemo(() => {
    if (!landmarks || !landmarks.landmarks || landmarks.landmarks.length === 0) {
      return { landmarkCircles: [], connectionLines: [] };
    }

    const points = landmarks.landmarks;
    const circles: JSX.Element[] = [];
    const lines: JSX.Element[] = [];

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

      lines.push(
        <Line
          key={`connection-${index}`}
          x1={startPoint.x * width}
          y1={startPoint.y * height}
          x2={endPoint.x * width}
          y2={endPoint.y * height}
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

      circles.push(
        <Circle
          key={`landmark-${index}`}
          cx={point.x * width}
          cy={point.y * height}
          r={radius}
          fill={fillColor}
          stroke="white"
          strokeWidth={1}
        />
      );
    });

    return { landmarkCircles: circles, connectionLines: lines };
  }, [landmarks, width, height]);

  if (!landmarks || !landmarks.landmarks) {
    return null;
  }

  return (
    <View style={StyleSheet.absoluteFillObject} pointerEvents="none">
      <Svg width={width} height={height} style={StyleSheet.absoluteFillObject}>
        <G>
          {connectionLines}
          {landmarkCircles}
        </G>
      </Svg>
    </View>
  );
};

export default SVGPoseOverlay;