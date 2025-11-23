import { Landmark, Exercise, FormFeedback, PoseLandmarkType } from '../types/pose';
import { calculateAngle, calculateDistance, getJointAngle, isLandmarkVisible } from '../utils/poseUtils';
import { FORM_THRESHOLDS } from '../utils/constants';

/**
 * Service for analyzing exercise form and providing feedback
 */
export class FormAnalyzer {
  private formHistory: FormFeedback[] = [];
  private historySize = 30; // Keep 1 second of history at 30fps

  /**
   * Analyze form for current exercise and landmarks
   */
  analyzeForm(landmarks: Landmark[], exercise: Exercise | null): FormFeedback {
    if (!exercise || !landmarks || landmarks.length === 0) {
      return this.createEmptyFeedback();
    }

    let feedback: FormFeedback;

    switch (exercise.id) {
      case 'squat':
        feedback = this.analyzeSquatForm(landmarks);
        break;
      case 'pushup':
        feedback = this.analyzePushupForm(landmarks);
        break;
      case 'lunge':
        feedback = this.analyzeLungeForm(landmarks);
        break;
      case 'jumping_jack':
        feedback = this.analyzeJumpingJackForm(landmarks);
        break;
      case 'plank':
        feedback = this.analyzePlankForm(landmarks);
        break;
      default:
        feedback = this.createEmptyFeedback();
    }

    // Add to history
    this.formHistory.push(feedback);
    if (this.formHistory.length > this.historySize) {
      this.formHistory.shift();
    }

    return feedback;
  }

  /**
   * Create empty feedback object
   */
  private createEmptyFeedback(): FormFeedback {
    return {
      isCorrect: false,
      score: 0,
      messages: ['Exercise not detected'],
      corrections: [],
    };
  }

  /**
   * Analyze squat form
   */
  private analyzeSquatForm(landmarks: Landmark[]): FormFeedback {
    const feedback: FormFeedback = {
      isCorrect: true,
      score: 100,
      messages: [],
      corrections: [],
    };

    // Check knee angles
    const leftKneeAngle = getJointAngle(landmarks, 'knee', 'left');
    const rightKneeAngle = getJointAngle(landmarks, 'knee', 'right');

    if (leftKneeAngle && rightKneeAngle) {
      const avgKneeAngle = (leftKneeAngle + rightKneeAngle) / 2;

      // Check if knees are bent enough in down position
      if (avgKneeAngle < FORM_THRESHOLDS.SQUAT_MIN_KNEE_ANGLE) {
        feedback.score -= 20;
        feedback.corrections.push({
          landmark: PoseLandmarkType.LEFT_KNEE,
          message: 'Don\'t go too low - maintain control',
          severity: 'medium',
        });
      }

      // Check knee symmetry
      const kneeAngleDiff = Math.abs(leftKneeAngle - rightKneeAngle);
      if (kneeAngleDiff > FORM_THRESHOLDS.SQUAT_KNEE_ALIGNMENT_TOLERANCE) {
        feedback.score -= 15;
        feedback.corrections.push({
          landmark: PoseLandmarkType.LEFT_KNEE,
          message: 'Keep knees aligned - avoid favoring one side',
          severity: 'medium',
        });
      }
    }

    // Check knee tracking over toes
    const leftKnee = landmarks[PoseLandmarkType.LEFT_KNEE];
    const rightKnee = landmarks[PoseLandmarkType.RIGHT_KNEE];
    const leftAnkle = landmarks[PoseLandmarkType.LEFT_ANKLE];
    const rightAnkle = landmarks[PoseLandmarkType.RIGHT_ANKLE];

    if (leftKnee && rightKnee && leftAnkle && rightAnkle) {
      // Check if knees are going too far forward
      const leftKneeForward = leftKnee.x - leftAnkle.x;
      const rightKneeForward = rightKnee.x - rightAnkle.x;

      if (Math.abs(leftKneeForward) > 0.1 || Math.abs(rightKneeForward) > 0.1) {
        feedback.score -= 15;
        feedback.corrections.push({
          landmark: PoseLandmarkType.LEFT_KNEE,
          message: 'Keep knees behind toes',
          severity: 'high',
        });
      }
    }

    // Check back straightness
    const leftShoulder = landmarks[PoseLandmarkType.LEFT_SHOULDER];
    const rightShoulder = landmarks[PoseLandmarkType.RIGHT_SHOULDER];
    const leftHip = landmarks[PoseLandmarkType.LEFT_HIP];
    const rightHip = landmarks[PoseLandmarkType.RIGHT_HIP];

    if (leftShoulder && rightShoulder && leftHip && rightHip) {
      const shoulderCenter = {
        x: (leftShoulder.x + rightShoulder.x) / 2,
        y: (leftShoulder.y + rightShoulder.y) / 2,
      };
      const hipCenter = {
        x: (leftHip.x + rightHip.x) / 2,
        y: (leftHip.y + rightHip.y) / 2,
      };

      // Check if back is too rounded
      const backAngle = Math.atan2(
        shoulderCenter.y - hipCenter.y,
        shoulderCenter.x - hipCenter.x
      ) * 180 / Math.PI;

      if (Math.abs(backAngle - 90) > 30) {
        feedback.score -= 20;
        feedback.corrections.push({
          landmark: PoseLandmarkType.LEFT_SHOULDER,
          message: 'Keep back straight - chest up',
          severity: 'high',
        });
      }
    }

    // Check feet width
    if (leftAnkle && rightAnkle && leftShoulder && rightShoulder) {
      const ankleDistance = Math.abs(rightAnkle.x - leftAnkle.x);
      const shoulderDistance = Math.abs(rightShoulder.x - leftShoulder.x);
      const ratio = ankleDistance / shoulderDistance;

      if (ratio < 0.8) {
        feedback.score -= 10;
        feedback.corrections.push({
          landmark: PoseLandmarkType.LEFT_ANKLE,
          message: 'Widen stance to shoulder width',
          severity: 'low',
        });
      } else if (ratio > 1.5) {
        feedback.score -= 10;
        feedback.corrections.push({
          landmark: PoseLandmarkType.LEFT_ANKLE,
          message: 'Narrow stance - feet too wide',
          severity: 'low',
        });
      }
    }

    // Set overall correctness
    feedback.isCorrect = feedback.score >= 70;

    // Add summary message
    if (feedback.score >= 90) {
      feedback.messages.push('Excellent form!');
    } else if (feedback.score >= 70) {
      feedback.messages.push('Good form, minor adjustments needed');
    } else {
      feedback.messages.push('Focus on form corrections');
    }

    return feedback;
  }

  /**
   * Analyze push-up form
   */
  private analyzePushupForm(landmarks: Landmark[]): FormFeedback {
    const feedback: FormFeedback = {
      isCorrect: true,
      score: 100,
      messages: [],
      corrections: [],
    };

    // Check elbow angles
    const leftElbowAngle = getJointAngle(landmarks, 'elbow', 'left');
    const rightElbowAngle = getJointAngle(landmarks, 'elbow', 'right');

    if (leftElbowAngle && rightElbowAngle) {
      const avgElbowAngle = (leftElbowAngle + rightElbowAngle) / 2;

      // Check elbow depth in down position
      if (avgElbowAngle < FORM_THRESHOLDS.PUSHUP_MIN_ELBOW_ANGLE) {
        feedback.score -= 20;
        feedback.corrections.push({
          landmark: PoseLandmarkType.LEFT_ELBOW,
          message: 'Lower your body more',
          severity: 'medium',
        });
      } else if (avgElbowAngle > FORM_THRESHOLDS.PUSHUP_MAX_ELBOW_ANGLE) {
        feedback.score -= 20;
        feedback.corrections.push({
          landmark: PoseLandmarkType.LEFT_ELBOW,
          message: 'Don\'t lock out elbows completely',
          severity: 'low',
        });
      }
    }

    // Check body alignment
    const leftShoulder = landmarks[PoseLandmarkType.LEFT_SHOULDER];
    const rightShoulder = landmarks[PoseLandmarkType.RIGHT_SHOULDER];
    const leftHip = landmarks[PoseLandmarkType.LEFT_HIP];
    const rightHip = landmarks[PoseLandmarkType.RIGHT_HIP];
    const leftAnkle = landmarks[PoseLandmarkType.LEFT_ANKLE];
    const rightAnkle = landmarks[PoseLandmarkType.RIGHT_ANKLE];

    if (leftShoulder && rightShoulder && leftHip && rightHip && leftAnkle && rightAnkle) {
      const shoulderY = (leftShoulder.y + rightShoulder.y) / 2;
      const hipY = (leftHip.y + rightHip.y) / 2;
      const ankleY = (leftAnkle.y + rightAnkle.y) / 2;

      // Check for sagging hips
      if (hipY > shoulderY + 0.1) {
        feedback.score -= 25;
        feedback.corrections.push({
          landmark: PoseLandmarkType.LEFT_HIP,
          message: 'Keep hips aligned - avoid sagging',
          severity: 'high',
        });
      }

      // Check for raised hips
      if (hipY < shoulderY - 0.1) {
        feedback.score -= 20;
        feedback.corrections.push({
          landmark: PoseLandmarkType.LEFT_HIP,
          message: 'Lower hips - maintain straight line',
          severity: 'medium',
        });
      }
    }

    // Check hand position
    const leftWrist = landmarks[PoseLandmarkType.LEFT_WRIST];
    const rightWrist = landmarks[PoseLandmarkType.RIGHT_WRIST];

    if (leftWrist && rightWrist && leftShoulder && rightShoulder) {
      const wristDistance = Math.abs(rightWrist.x - leftWrist.x);
      const shoulderDistance = Math.abs(rightShoulder.x - leftShoulder.x);
      const ratio = wristDistance / shoulderDistance;

      if (ratio < 1.2) {
        feedback.score -= 15;
        feedback.corrections.push({
          landmark: PoseLandmarkType.LEFT_WRIST,
          message: 'Place hands slightly wider than shoulders',
          severity: 'low',
        });
      }
    }

    // Set overall correctness
    feedback.isCorrect = feedback.score >= 70;

    // Add summary message
    if (feedback.score >= 90) {
      feedback.messages.push('Perfect push-up form!');
    } else if (feedback.score >= 70) {
      feedback.messages.push('Good form, focus on body alignment');
    } else {
      feedback.messages.push('Work on maintaining proper alignment');
    }

    return feedback;
  }

  /**
   * Analyze lunge form
   */
  private analyzeLungeForm(landmarks: Landmark[]): FormFeedback {
    const feedback: FormFeedback = {
      isCorrect: true,
      score: 100,
      messages: [],
      corrections: [],
    };

    // Check knee angles
    const leftKneeAngle = getJointAngle(landmarks, 'knee', 'left');
    const rightKneeAngle = getJointAngle(landmarks, 'knee', 'right');

    if (leftKneeAngle && rightKneeAngle) {
      // Determine which leg is front
      const leftKnee = landmarks[PoseLandmarkType.LEFT_KNEE];
      const rightKnee = landmarks[PoseLandmarkType.RIGHT_KNEE];

      if (leftKnee && rightKnee) {
        const frontKneeAngle = leftKnee.y < rightKnee.y ? leftKneeAngle : rightKneeAngle;
        const backKneeAngle = leftKnee.y < rightKnee.y ? rightKneeAngle : leftKneeAngle;

        // Check front knee angle (should be around 90 degrees)
        if (Math.abs(frontKneeAngle - FORM_THRESHOLDS.LUNGE_FRONT_KNEE_ANGLE) > FORM_THRESHOLDS.LUNGE_ANGLE_TOLERANCE) {
          feedback.score -= 20;
          feedback.corrections.push({
            landmark: PoseLandmarkType.LEFT_KNEE,
            message: 'Front knee should be at 90 degrees',
            severity: 'medium',
          });
        }

        // Check back knee angle
        if (Math.abs(backKneeAngle - FORM_THRESHOLDS.LUNGE_BACK_KNEE_ANGLE) > FORM_THRESHOLDS.LUNGE_ANGLE_TOLERANCE * 2) {
          feedback.score -= 15;
          feedback.corrections.push({
            landmark: PoseLandmarkType.RIGHT_KNEE,
            message: 'Lower back knee toward ground',
            severity: 'medium',
          });
        }
      }
    }

    // Check torso upright
    const leftShoulder = landmarks[PoseLandmarkType.LEFT_SHOULDER];
    const rightShoulder = landmarks[PoseLandmarkType.RIGHT_SHOULDER];
    const leftHip = landmarks[PoseLandmarkType.LEFT_HIP];
    const rightHip = landmarks[PoseLandmarkType.RIGHT_HIP];

    if (leftShoulder && rightShoulder && leftHip && rightHip) {
      const shoulderCenter = {
        x: (leftShoulder.x + rightShoulder.x) / 2,
        y: (leftShoulder.y + rightShoulder.y) / 2,
      };
      const hipCenter = {
        x: (leftHip.x + rightHip.x) / 2,
        y: (leftHip.y + rightHip.y) / 2,
      };

      // Check if torso is upright
      const torsoAngle = Math.atan2(
        shoulderCenter.y - hipCenter.y,
        shoulderCenter.x - hipCenter.x
      ) * 180 / Math.PI;

      if (Math.abs(torsoAngle - 90) > 20) {
        feedback.score -= 20;
        feedback.corrections.push({
          landmark: PoseLandmarkType.LEFT_SHOULDER,
          message: 'Keep torso upright',
          severity: 'high',
        });
      }
    }

    // Set overall correctness
    feedback.isCorrect = feedback.score >= 70;

    // Add summary message
    if (feedback.score >= 90) {
      feedback.messages.push('Excellent lunge form!');
    } else if (feedback.score >= 70) {
      feedback.messages.push('Good lunge, minor adjustments');
    } else {
      feedback.messages.push('Focus on knee angles and balance');
    }

    return feedback;
  }

  /**
   * Analyze jumping jack form
   */
  private analyzeJumpingJackForm(landmarks: Landmark[]): FormFeedback {
    const feedback: FormFeedback = {
      isCorrect: true,
      score: 100,
      messages: [],
      corrections: [],
    };

    const leftWrist = landmarks[PoseLandmarkType.LEFT_WRIST];
    const rightWrist = landmarks[PoseLandmarkType.RIGHT_WRIST];
    const leftAnkle = landmarks[PoseLandmarkType.LEFT_ANKLE];
    const rightAnkle = landmarks[PoseLandmarkType.RIGHT_ANKLE];
    const leftShoulder = landmarks[PoseLandmarkType.LEFT_SHOULDER];
    const rightShoulder = landmarks[PoseLandmarkType.RIGHT_SHOULDER];

    if (leftWrist && rightWrist && leftShoulder && rightShoulder) {
      // Check arm extension
      const avgWristY = (leftWrist.y + rightWrist.y) / 2;
      const avgShoulderY = (leftShoulder.y + rightShoulder.y) / 2;

      if (avgWristY > avgShoulderY - 0.1) {
        feedback.score -= 20;
        feedback.corrections.push({
          landmark: PoseLandmarkType.LEFT_WRIST,
          message: 'Raise arms higher',
          severity: 'medium',
        });
      }

      // Check arm symmetry
      const armHeightDiff = Math.abs(leftWrist.y - rightWrist.y);
      if (armHeightDiff > 0.1) {
        feedback.score -= 15;
        feedback.corrections.push({
          landmark: PoseLandmarkType.LEFT_WRIST,
          message: 'Keep arms at equal height',
          severity: 'low',
        });
      }
    }

    if (leftAnkle && rightAnkle) {
      // Check leg spread
      const ankleDistance = Math.abs(rightAnkle.x - leftAnkle.x);

      if (ankleDistance < 0.3) {
        feedback.score -= 15;
        feedback.corrections.push({
          landmark: PoseLandmarkType.LEFT_ANKLE,
          message: 'Spread legs wider',
          severity: 'low',
        });
      }
    }

    // Set overall correctness
    feedback.isCorrect = feedback.score >= 70;

    // Add summary message
    if (feedback.score >= 90) {
      feedback.messages.push('Great jumping jack form!');
    } else if (feedback.score >= 70) {
      feedback.messages.push('Good form, maintain rhythm');
    } else {
      feedback.messages.push('Focus on full range of motion');
    }

    return feedback;
  }

  /**
   * Analyze plank form
   */
  private analyzePlankForm(landmarks: Landmark[]): FormFeedback {
    const feedback: FormFeedback = {
      isCorrect: true,
      score: 100,
      messages: [],
      corrections: [],
    };

    const leftShoulder = landmarks[PoseLandmarkType.LEFT_SHOULDER];
    const rightShoulder = landmarks[PoseLandmarkType.RIGHT_SHOULDER];
    const leftHip = landmarks[PoseLandmarkType.LEFT_HIP];
    const rightHip = landmarks[PoseLandmarkType.RIGHT_HIP];
    const leftAnkle = landmarks[PoseLandmarkType.LEFT_ANKLE];
    const rightAnkle = landmarks[PoseLandmarkType.RIGHT_ANKLE];

    if (leftShoulder && rightShoulder && leftHip && rightHip && leftAnkle && rightAnkle) {
      const shoulderCenter = {
        x: (leftShoulder.x + rightShoulder.x) / 2,
        y: (leftShoulder.y + rightShoulder.y) / 2,
      };
      const hipCenter = {
        x: (leftHip.x + rightHip.x) / 2,
        y: (leftHip.y + rightHip.y) / 2,
      };
      const ankleCenter = {
        x: (leftAnkle.x + rightAnkle.x) / 2,
        y: (leftAnkle.y + rightAnkle.y) / 2,
      };

      // Check body alignment
      const bodyAngle = calculateAngle(
        shoulderCenter as Landmark,
        hipCenter as Landmark,
        ankleCenter as Landmark
      );

      // Body should be straight (angle close to 180)
      const alignmentError = Math.abs(bodyAngle - 180);
      if (alignmentError > 30) {
        feedback.score -= 30;
        feedback.corrections.push({
          landmark: PoseLandmarkType.LEFT_HIP,
          message: alignmentError < 180 ? 'Raise hips - avoid sagging' : 'Lower hips - avoid pike position',
          severity: 'high',
        });
      } else if (alignmentError > 15) {
        feedback.score -= 15;
        feedback.corrections.push({
          landmark: PoseLandmarkType.LEFT_HIP,
          message: 'Maintain straight line from head to heels',
          severity: 'medium',
        });
      }
    }

    // Set overall correctness
    feedback.isCorrect = feedback.score >= 70;

    // Add summary message
    if (feedback.score >= 90) {
      feedback.messages.push('Perfect plank position!');
    } else if (feedback.score >= 70) {
      feedback.messages.push('Good plank, maintain alignment');
    } else {
      feedback.messages.push('Focus on keeping body straight');
    }

    return feedback;
  }

  /**
   * Get average form score over recent frames
   */
  getAverageScore(): number {
    if (this.formHistory.length === 0) {
      return 0;
    }

    const totalScore = this.formHistory.reduce((sum, feedback) => sum + feedback.score, 0);
    return totalScore / this.formHistory.length;
  }

  /**
   * Get most common corrections
   */
  getCommonCorrections(): Array<{ message: string; frequency: number }> {
    const correctionCounts = new Map<string, number>();

    this.formHistory.forEach(feedback => {
      feedback.corrections.forEach(correction => {
        const count = correctionCounts.get(correction.message) || 0;
        correctionCounts.set(correction.message, count + 1);
      });
    });

    return Array.from(correctionCounts.entries())
      .map(([message, frequency]) => ({ message, frequency }))
      .sort((a, b) => b.frequency - a.frequency)
      .slice(0, 3); // Return top 3 corrections
  }

  /**
   * Reset analyzer
   */
  reset() {
    this.formHistory = [];
  }
}