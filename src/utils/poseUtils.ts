import { Landmark, PoseLandmarkType } from '../types/pose';

/**
 * Calculate angle between three points
 */
export function calculateAngle(
  pointA: Landmark,
  pointB: Landmark,
  pointC: Landmark
): number {
  const radians = Math.atan2(pointC.y - pointB.y, pointC.x - pointB.x) -
                  Math.atan2(pointA.y - pointB.y, pointA.x - pointB.x);
  let degrees = Math.abs((radians * 180) / Math.PI);

  if (degrees > 180) {
    degrees = 360 - degrees;
  }

  return degrees;
}

/**
 * Calculate distance between two landmarks
 */
export function calculateDistance(
  pointA: Landmark,
  pointB: Landmark,
  useZ: boolean = false
): number {
  const dx = pointB.x - pointA.x;
  const dy = pointB.y - pointA.y;

  if (useZ && pointA.z !== undefined && pointB.z !== undefined) {
    const dz = pointB.z - pointA.z;
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
  }

  return Math.sqrt(dx * dx + dy * dy);
}

/**
 * Check if landmark is visible and reliable
 */
export function isLandmarkVisible(
  landmark: Landmark,
  minVisibility: number = 0.5,
  minPresence: number = 0.5
): boolean {
  const visibility = landmark.visibility ?? 1;
  const presence = landmark.presence ?? 1;

  return visibility >= minVisibility && presence >= minPresence;
}

/**
 * Normalize landmarks to 0-1 range based on image dimensions
 */
export function normalizeLandmarks(
  landmarks: Landmark[],
  width: number,
  height: number
): Landmark[] {
  return landmarks.map(landmark => ({
    ...landmark,
    x: landmark.x / width,
    y: landmark.y / height,
  }));
}

/**
 * Convert normalized landmarks to screen coordinates
 */
export function denormalizeLandmarks(
  landmarks: Landmark[],
  width: number,
  height: number
): Landmark[] {
  return landmarks.map(landmark => ({
    ...landmark,
    x: landmark.x * width,
    y: landmark.y * height,
  }));
}

/**
 * Calculate the angle of a specific joint
 */
export function getJointAngle(
  landmarks: Landmark[],
  joint: 'elbow' | 'shoulder' | 'hip' | 'knee' | 'ankle',
  side: 'left' | 'right'
): number | null {
  const prefix = side === 'left' ? 'LEFT' : 'RIGHT';

  let pointA: PoseLandmarkType;
  let pointB: PoseLandmarkType;
  let pointC: PoseLandmarkType;

  switch (joint) {
    case 'elbow':
      pointA = PoseLandmarkType[`${prefix}_SHOULDER` as keyof typeof PoseLandmarkType];
      pointB = PoseLandmarkType[`${prefix}_ELBOW` as keyof typeof PoseLandmarkType];
      pointC = PoseLandmarkType[`${prefix}_WRIST` as keyof typeof PoseLandmarkType];
      break;
    case 'shoulder':
      pointA = PoseLandmarkType[`${prefix}_ELBOW` as keyof typeof PoseLandmarkType];
      pointB = PoseLandmarkType[`${prefix}_SHOULDER` as keyof typeof PoseLandmarkType];
      pointC = PoseLandmarkType[`${prefix}_HIP` as keyof typeof PoseLandmarkType];
      break;
    case 'hip':
      pointA = PoseLandmarkType[`${prefix}_KNEE` as keyof typeof PoseLandmarkType];
      pointB = PoseLandmarkType[`${prefix}_HIP` as keyof typeof PoseLandmarkType];
      pointC = PoseLandmarkType[`${prefix}_SHOULDER` as keyof typeof PoseLandmarkType];
      break;
    case 'knee':
      pointA = PoseLandmarkType[`${prefix}_HIP` as keyof typeof PoseLandmarkType];
      pointB = PoseLandmarkType[`${prefix}_KNEE` as keyof typeof PoseLandmarkType];
      pointC = PoseLandmarkType[`${prefix}_ANKLE` as keyof typeof PoseLandmarkType];
      break;
    case 'ankle':
      pointA = PoseLandmarkType[`${prefix}_KNEE` as keyof typeof PoseLandmarkType];
      pointB = PoseLandmarkType[`${prefix}_ANKLE` as keyof typeof PoseLandmarkType];
      pointC = PoseLandmarkType[`${prefix}_FOOT_INDEX` as keyof typeof PoseLandmarkType];
      break;
    default:
      return null;
  }

  if (!landmarks[pointA] || !landmarks[pointB] || !landmarks[pointC]) {
    return null;
  }

  if (!isLandmarkVisible(landmarks[pointA]) ||
      !isLandmarkVisible(landmarks[pointB]) ||
      !isLandmarkVisible(landmarks[pointC])) {
    return null;
  }

  return calculateAngle(landmarks[pointA], landmarks[pointB], landmarks[pointC]);
}

/**
 * Smooth landmarks over time to reduce jitter
 */
export class LandmarkSmoother {
  private history: Landmark[][] = [];
  private maxHistorySize: number;
  private alpha: number;

  constructor(maxHistorySize: number = 5, alpha: number = 0.7) {
    this.maxHistorySize = maxHistorySize;
    this.alpha = alpha;
  }

  smooth(landmarks: Landmark[]): Landmark[] {
    this.history.push(landmarks);

    if (this.history.length > this.maxHistorySize) {
      this.history.shift();
    }

    if (this.history.length === 1) {
      return landmarks;
    }

    // Exponential moving average
    return landmarks.map((landmark, index) => {
      let smoothedX = landmark.x;
      let smoothedY = landmark.y;
      let smoothedZ = landmark.z;

      for (let i = this.history.length - 2; i >= 0; i--) {
        const histLandmark = this.history[i][index];
        const weight = Math.pow(this.alpha, this.history.length - 1 - i);

        smoothedX = smoothedX * (1 - weight) + histLandmark.x * weight;
        smoothedY = smoothedY * (1 - weight) + histLandmark.y * weight;

        if (smoothedZ !== undefined && histLandmark.z !== undefined) {
          smoothedZ = smoothedZ * (1 - weight) + histLandmark.z * weight;
        }
      }

      return {
        ...landmark,
        x: smoothedX,
        y: smoothedY,
        z: smoothedZ,
      };
    });
  }

  reset() {
    this.history = [];
  }
}

/**
 * Check if person is in frame based on key landmarks
 */
export function isPersonInFrame(landmarks: Landmark[]): boolean {
  const keyPoints = [
    PoseLandmarkType.LEFT_SHOULDER,
    PoseLandmarkType.RIGHT_SHOULDER,
    PoseLandmarkType.LEFT_HIP,
    PoseLandmarkType.RIGHT_HIP,
  ];

  const visibleKeyPoints = keyPoints.filter(point =>
    landmarks[point] && isLandmarkVisible(landmarks[point])
  );

  return visibleKeyPoints.length >= 3;
}

/**
 * Detect body orientation: standing (vertical) vs horizontal (lying down)
 * Used to distinguish between exercises like squats (standing) and push-ups (horizontal)
 * 
 * Key insight: Check both vertical (Y-axis) and horizontal (X-axis) shoulder-to-ankle spans.
 * - Standing: Vertical span (shoulder Y to ankle Y) > Horizontal span (shoulder X to ankle X)
 * - Horizontal: Horizontal span >= Vertical span (body is lying down horizontally)
 * 
 * Uses hip fallback when ankles aren't visible for faster detection.
 * 
 * @param landmarks - Array of pose landmarks
 * @returns 'standing' if person is upright, 'horizontal' if lying down, 'unknown' if unclear
 */
export function detectBodyOrientation(landmarks: Landmark[]): 'standing' | 'horizontal' | 'unknown' {
  const leftShoulder = landmarks[PoseLandmarkType.LEFT_SHOULDER];
  const rightShoulder = landmarks[PoseLandmarkType.RIGHT_SHOULDER];
  const leftHip = landmarks[PoseLandmarkType.LEFT_HIP];
  const rightHip = landmarks[PoseLandmarkType.RIGHT_HIP];
  const leftAnkle = landmarks[PoseLandmarkType.LEFT_ANKLE];
  const rightAnkle = landmarks[PoseLandmarkType.RIGHT_ANKLE];
  
  // Use lower visibility threshold (0.3 instead of 0.5) for faster orientation detection
  const minVis = 0.3;
  
  const shoulderVisible = isLandmarkVisible(leftShoulder, minVis) && isLandmarkVisible(rightShoulder, minVis);
  const hipVisible = isLandmarkVisible(leftHip, minVis) && isLandmarkVisible(rightHip, minVis);
  const ankleVisible = isLandmarkVisible(leftAnkle, minVis) && isLandmarkVisible(rightAnkle, minVis);
  
  // Must have shoulders
  if (!shoulderVisible) {
    return 'unknown';
  }
  
  // Calculate average shoulder position
  const shoulderX = (leftShoulder.x + rightShoulder.x) / 2;
  const shoulderY = (leftShoulder.y + rightShoulder.y) / 2;
  
  // Try ankles first, fall back to hips for faster detection
  let lowerX: number;
  let lowerY: number;
  let usingFallback = false;
  
  if (ankleVisible) {
    lowerX = (leftAnkle.x + rightAnkle.x) / 2;
    lowerY = (leftAnkle.y + rightAnkle.y) / 2;
  } else if (hipVisible) {
    // Fallback to hips - still works for orientation detection
    lowerX = (leftHip.x + rightHip.x) / 2;
    lowerY = (leftHip.y + rightHip.y) / 2;
    usingFallback = true;
  } else {
    return 'unknown';
  }
  
  // Calculate spans
  const verticalSpan = Math.abs(shoulderY - lowerY);
  const horizontalSpan = Math.abs(shoulderX - lowerX);
  
  // Guard against invalid measurements
  if (verticalSpan <= 0.01 && horizontalSpan <= 0.01) {
    return 'unknown';
  }
  
  // Debug logging (occasionally to avoid spam)
  if (Math.random() < 0.02) {
    console.log(`[detectBodyOrientation] vSpan: ${verticalSpan.toFixed(3)}, hSpan: ${horizontalSpan.toFixed(3)}, using: ${usingFallback ? 'HIPS' : 'ankles'}`);
  }
  
  // Standing: Vertical span > Horizontal span (taller than wide)
  // Horizontal: Horizontal span >= Vertical span (wider than tall)
  if (verticalSpan > horizontalSpan) {
    return 'standing';
  } else {
    return 'horizontal';
  }
}

/**
 * Transform landmark coordinates based on device orientation
 * MediaPipe returns coordinates relative to image buffer, which may not match screen orientation
 * @param landmarks - Array of landmarks to transform
 * @param orientation - Device orientation: 0=portrait, 90=landscapeLeft, 180=upsideDown, 270=landscapeRight
 * @returns Transformed landmarks array
 */
export function transformLandmarksForOrientation(
  landmarks: Landmark[],
  orientation: number
): Landmark[] {
  if (orientation === 0) {
    // Portrait - no transformation needed
    return landmarks;
  }

  return landmarks.map(landmark => {
    let transformedX = landmark.x;
    let transformedY = landmark.y;

    switch (orientation) {
      case 90: // Landscape Left (device rotated left)
        // Rotate 90 degrees clockwise: (x, y) -> (1-y, x)
        transformedX = 1 - landmark.y;
        transformedY = landmark.x;
        break;
      case 180: // Upside Down
        // Rotate 180 degrees: (x, y) -> (1-x, 1-y)
        transformedX = 1 - landmark.x;
        transformedY = 1 - landmark.y;
        break;
      case 270: // Landscape Right (device rotated right)
        // Rotate 90 degrees counter-clockwise: (x, y) -> (y, 1-x)
        transformedX = landmark.y;
        transformedY = 1 - landmark.x;
        break;
      default:
        // No transformation
        transformedX = landmark.x;
        transformedY = landmark.y;
    }

    return {
      ...landmark,
      x: transformedX,
      y: transformedY,
    };
  });
}

/**
 * Calculate body orientation (facing camera, sideways, etc.)
 */
export function getBodyOrientation(landmarks: Landmark[]): 'front' | 'side' | 'back' | 'unknown' {
  const leftShoulder = landmarks[PoseLandmarkType.LEFT_SHOULDER];
  const rightShoulder = landmarks[PoseLandmarkType.RIGHT_SHOULDER];
  const nose = landmarks[PoseLandmarkType.NOSE];

  if (!leftShoulder || !rightShoulder || !nose) {
    return 'unknown';
  }

  if (!isLandmarkVisible(leftShoulder) || !isLandmarkVisible(rightShoulder)) {
    return 'unknown';
  }

  const shoulderDistance = calculateDistance(leftShoulder, rightShoulder);
  const shoulderMidpoint = {
    x: (leftShoulder.x + rightShoulder.x) / 2,
    y: (leftShoulder.y + rightShoulder.y) / 2,
    z: leftShoulder.z && rightShoulder.z ? (leftShoulder.z + rightShoulder.z) / 2 : undefined,
  };

  const noseToMidpointDistance = calculateDistance(nose, shoulderMidpoint as Landmark);
  const ratio = noseToMidpointDistance / shoulderDistance;

  // Thresholds for determining orientation
  if (ratio < 0.3) {
    return 'front';
  } else if (ratio > 0.7) {
    return 'side';
  } else {
    return 'front'; // Default to front for intermediate values
  }
}