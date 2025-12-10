import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Dimensions,
  Alert,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { UI_COLORS } from '../utils/constants';
import { socialService } from '../services/SocialService';
import { useAuth } from '../contexts/AuthContext';

const { height: screenHeight } = Dimensions.get('window');

interface ChallengeDetailModalProps {
  visible: boolean;
  onClose: () => void;
  challengeId: string | null;
  friendId?: string;
  friendName?: string;
  groupId?: string;
  groupName?: string;
}

const ChallengeDetailModal: React.FC<ChallengeDetailModalProps> = ({
  visible,
  onClose,
  challengeId,
  friendId,
  friendName,
  groupId,
  groupName,
}) => {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [challenge, setChallenge] = useState<any>(null);
  const [progress, setProgress] = useState<Array<{
    user_id: string;
    username: string | null;
    reps_completed: number;
    status: 'in_progress' | 'completed' | 'failed';
  }>>([]);
  const [currentUserProgress, setCurrentUserProgress] = useState<{
    reps_completed: number;
    status: string;
  } | null>(null);
  const [otherUserProgress, setOtherUserProgress] = useState<{
    user_id: string;
    username: string | null;
    reps_completed: number;
    status: string;
  } | null>(null);

  useEffect(() => {
    console.log('[ChallengeDetailModal] useEffect triggered', { visible, challengeId });
    if (visible && challengeId) {
      loadChallengeDetails();
    } else {
      // Reset state when modal closes
      setChallenge(null);
      setProgress([]);
      setCurrentUserProgress(null);
      setOtherUserProgress(null);
    }
  }, [visible, challengeId]);

  const loadChallengeDetails = async () => {
    if (!challengeId) return;
    
    setLoading(true);
    try {
      if (user?.id) {
        await socialService.initialize(user.id);
      }

      const { challenge: challengeData, progress: progressData } = await socialService.getChallengeProgress(challengeId);
      
      if (challengeData) {
        setChallenge(challengeData);
        setProgress(progressData);

        // Find current user's progress
        const currentProgress = progressData.find(p => p.user_id === user?.id);
        if (currentProgress) {
          setCurrentUserProgress({
            reps_completed: currentProgress.reps_completed,
            status: currentProgress.status,
          });
        }

        // Find other user's progress (friend or first other participant)
        if (friendId) {
          const friendProgress = progressData.find(p => p.user_id === friendId);
          if (friendProgress) {
            setOtherUserProgress(friendProgress);
          }
        } else if (progressData.length > 0) {
          // For groups or if no specific friend, show first other participant
          const otherProgress = progressData.find(p => p.user_id !== user?.id);
          if (otherProgress) {
            setOtherUserProgress(otherProgress);
          }
        }
      }
    } catch (error) {
      console.error('[ChallengeDetailModal] Error loading challenge details:', error);
    } finally {
      setLoading(false);
    }
  };


  const formatDateTime = (dateString: string | null) => {
    if (!dateString) return 'Not set';
    const date = new Date(dateString);
    return date.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  };

  const formatDeadline = (deadline: string | null) => {
    if (!deadline) return 'No deadline';
    return formatDateTime(deadline);
  };

  const getProgressPercent = (reps: number, target: number | null) => {
    if (!target || target === 0) return 0;
    return Math.min((reps / target) * 100, 100);
  };

  // Don't render modal if not visible
  if (!visible) {
    return null;
  }

  // Handle both 'exercise' (singular) and 'exercises' (plural) from Supabase
  const exercise = (challenge as any)?.exercise || ((challenge as any)?.exercises && (challenge as any)?.exercises[0]) || null;
  const exerciseName = exercise?.name || 'Unknown Exercise';
  const challengeMode = challenge?.mode || 'vs';
  const targetReps = challenge?.target_reps;
  const isVS = challengeMode === 'vs';

  return (
    <Modal
      visible={visible}
      transparent={true}
      animationType="none"
      onRequestClose={onClose}
    >
      <View style={styles.modalOverlay}>
        <TouchableOpacity
          style={styles.modalBackdrop}
          activeOpacity={1}
          onPress={onClose}
        />
        <View style={styles.modalContent}>
          {/* Close button in top right corner */}
          <TouchableOpacity
            onPress={onClose}
            style={styles.closeButtonTopRight}
          >
            <Ionicons name="close" size={24} color={UI_COLORS.DARK} />
          </TouchableOpacity>

          {!challengeId ? (
            <View style={styles.errorContainer}>
              <Ionicons name="alert-circle-outline" size={48} color={UI_COLORS.DARK} />
              <Text style={styles.errorText}>No challenge selected</Text>
            </View>
          ) : loading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color={UI_COLORS.PRIMARY} />
              <Text style={styles.loadingText}>Loading challenge...</Text>
            </View>
          ) : !challenge ? (
            <View style={styles.errorContainer}>
              <Ionicons name="alert-circle-outline" size={48} color={UI_COLORS.DARK} />
              <Text style={styles.errorText}>Challenge not found</Text>
            </View>
          ) : (
            <View style={styles.content}>
              {/* Challenge Info Card */}
              <View style={styles.challengeInfoCard}>
                <View style={styles.challengeInfoHeader}>
                  <Ionicons
                    name={isVS ? "trophy-outline" : "people-outline"}
                    size={32}
                    color={UI_COLORS.PRIMARY}
                  />
                  <View style={styles.challengeInfoText}>
                    <Text style={styles.challengeMode}>
                      {isVS ? 'VS Mode' : 'Co-op Mode'}
                    </Text>
                    <Text style={styles.challengeExercise}>Exercise: {exerciseName}</Text>
                  </View>
                </View>
                
                {targetReps && (
                  <View style={styles.targetRepsContainer}>
                    <Text style={styles.targetRepsLabel}>Target Reps:</Text>
                    <Text style={styles.targetRepsValue}>{targetReps}</Text>
                  </View>
                )}

                {/* Challenge Date/Time Info */}
                <View style={styles.dateTimeInfoContainer}>
                  {challenge.start_date && (
                    <View style={styles.dateTimeRow}>
                      <Ionicons name="play-circle-outline" size={16} color={UI_COLORS.PRIMARY} />
                      <Text style={styles.dateTimeLabel}>Starts: </Text>
                      <Text style={styles.dateTimeText}>{formatDateTime(challenge.start_date)}</Text>
                    </View>
                  )}
                  {challenge.deadline && (
                    <View style={styles.dateTimeRow}>
                      <Ionicons name="stop-circle-outline" size={16} color={UI_COLORS.DANGER} />
                      <Text style={styles.dateTimeLabel}>Ends: </Text>
                      <Text style={styles.dateTimeText}>{formatDeadline(challenge.deadline)}</Text>
                    </View>
                  )}
                  {challenge.is_recurring && (
                    <View style={styles.recurringBadge}>
                      <Ionicons name="repeat-outline" size={16} color={UI_COLORS.PRIMARY} />
                      <Text style={styles.recurringText}>Recurring Challenge</Text>
                    </View>
                  )}
                </View>
              </View>

              {/* Participants Section */}
              <View style={styles.participantsSection}>
                <Text style={styles.sectionTitle}>Participants</Text>

                {/* Current User */}
                {currentUserProgress && (
                  <View style={styles.participantCard}>
                    <View style={styles.participantHeader}>
                      <View style={styles.participantInfo}>
                        <Ionicons name="person-circle" size={32} color={UI_COLORS.PRIMARY} />
                        <View style={styles.participantDetails}>
                          <Text style={styles.participantName}>
                            {user?.username || user?.email?.split('@')[0] || 'You'}
                          </Text>
                          <Text style={styles.participantStatus}>
                            {currentUserProgress.status === 'completed' ? '✓ Completed' :
                             currentUserProgress.status === 'failed' ? '✗ Failed' :
                             'In Progress'}
                          </Text>
                        </View>
                      </View>
                      <View style={styles.repCountContainer}>
                        <Text style={styles.repCount}>
                          {currentUserProgress.reps_completed}
                        </Text>
                        <Text style={styles.repLabel}>reps</Text>
                      </View>
                    </View>
                    {targetReps && (
                      <View style={styles.progressBarContainer}>
                        <View
                          style={[
                            styles.progressBar,
                            {
                              width: `${getProgressPercent(currentUserProgress.reps_completed, targetReps)}%`,
                            },
                          ]}
                        />
                      </View>
                    )}
                  </View>
                )}

                {/* Other User (Friend or Group Member) */}
                {otherUserProgress && (
                  <View style={styles.participantCard}>
                    <View style={styles.participantHeader}>
                      <View style={styles.participantInfo}>
                        <Ionicons name="person-circle" size={32} color={UI_COLORS.SUCCESS} />
                        <View style={styles.participantDetails}>
                          <Text style={styles.participantName}>
                            {otherUserProgress.username || friendName || groupName || 'Participant'}
                          </Text>
                          <Text style={styles.participantStatus}>
                            {otherUserProgress.status === 'completed' ? '✓ Completed' :
                             otherUserProgress.status === 'failed' ? '✗ Failed' :
                             'In Progress'}
                          </Text>
                        </View>
                      </View>
                      <View style={styles.repCountContainer}>
                        <Text style={styles.repCount}>
                          {otherUserProgress.reps_completed}
                        </Text>
                        <Text style={styles.repLabel}>reps</Text>
                      </View>
                    </View>
                    {targetReps && (
                      <View style={styles.progressBarContainer}>
                        <View
                          style={[
                            styles.progressBar,
                            {
                              width: `${getProgressPercent(otherUserProgress.reps_completed, targetReps)}%`,
                              backgroundColor: UI_COLORS.SUCCESS,
                            },
                          ]}
                        />
                      </View>
                    )}
                  </View>
                )}

                {/* Show all participants if it's a group challenge */}
                {!friendId && !groupId && progress.length > 2 && (
                  <>
                    {progress
                      .filter(p => p.user_id !== user?.id && p.user_id !== otherUserProgress?.user_id)
                      .map((participant) => (
                        <View key={participant.user_id} style={styles.participantCard}>
                          <View style={styles.participantHeader}>
                            <View style={styles.participantInfo}>
                              <Ionicons name="person-circle" size={32} color="#999" />
                              <View style={styles.participantDetails}>
                                <Text style={styles.participantName}>
                                  {participant.username || 'Participant'}
                                </Text>
                                <Text style={styles.participantStatus}>
                                  {participant.status === 'completed' ? '✓ Completed' :
                                   participant.status === 'failed' ? '✗ Failed' :
                                   'In Progress'}
                                </Text>
                              </View>
                            </View>
                            <View style={styles.repCountContainer}>
                              <Text style={styles.repCount}>
                                {participant.reps_completed}
                              </Text>
                              <Text style={styles.repLabel}>reps</Text>
                            </View>
                          </View>
                          {targetReps && (
                            <View style={styles.progressBarContainer}>
                              <View
                                style={[
                                  styles.progressBar,
                                  {
                                    width: `${getProgressPercent(participant.reps_completed, targetReps)}%`,
                                    backgroundColor: '#999',
                                  },
                                ]}
                              />
                            </View>
                          )}
                        </View>
                      ))}
                  </>
                )}
              </View>

              {/* VS Mode Winner Indicator */}
              {isVS && currentUserProgress && otherUserProgress && (
                <View style={styles.winnerCard}>
                  <Ionicons
                    name="trophy"
                    size={24}
                    color={
                      currentUserProgress.reps_completed > otherUserProgress.reps_completed
                        ? UI_COLORS.PRIMARY
                        : currentUserProgress.reps_completed < otherUserProgress.reps_completed
                        ? UI_COLORS.SUCCESS
                        : '#999'
                    }
                  />
                  <Text style={styles.winnerText}>
                    {currentUserProgress.reps_completed > otherUserProgress.reps_completed
                      ? 'You are winning!'
                      : currentUserProgress.reps_completed < otherUserProgress.reps_completed
                      ? `${otherUserProgress.username || 'Opponent'} is winning!`
                      : "It's a tie!"}
                  </Text>
                </View>
              )}

              {/* Resignation Status Messages */}
              {challenge?.status === 'resigned' && (
                <View style={styles.resignationStatusCard}>
                  <Ionicons 
                    name="flag" 
                    size={24} 
                    color={challenge.resigned_by === user?.id ? UI_COLORS.DANGER : UI_COLORS.WARNING} 
                  />
                  <View style={styles.resignationStatusText}>
                    {challenge.resigned_by === user?.id ? (
                      <Text style={styles.resignationStatusTitle}>You Resigned</Text>
                    ) : challenge.mode === 'vs' ? (
                      <>
                        <Text style={styles.resignationStatusTitle}>Opponent Resigned - You Win!</Text>
                        <Text style={styles.resignationStatusSubtitle}>
                          {otherUserProgress?.username || 'Your opponent'} resigned from this challenge.
                        </Text>
                      </>
                    ) : (
                      <>
                        <Text style={styles.resignationStatusTitle}>Challenge Resigned</Text>
                        <Text style={styles.resignationStatusSubtitle}>
                          A participant resigned from this challenge.
                        </Text>
                      </>
                    )}
                  </View>
                </View>
              )}
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalBackdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  modalContent: {
    backgroundColor: 'white',
    borderRadius: 20,
    width: '90%',
    maxWidth: 500,
    maxHeight: screenHeight * 0.85,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 10,
  },
  closeButtonTopRight: {
    position: 'absolute',
    top: 12,
    right: 12,
    zIndex: 10,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 5,
  },
  loadingContainer: {
    padding: 40,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 200,
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: UI_COLORS.DARK,
  },
  errorContainer: {
    padding: 40,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 200,
  },
  errorText: {
    marginTop: 16,
    fontSize: 16,
    color: UI_COLORS.DARK,
    textAlign: 'center',
  },
  content: {
    padding: 20,
    paddingTop: 50,
    paddingBottom: 20,
  },
  challengeInfoCard: {
    backgroundColor: 'white',
    borderRadius: 16,
    padding: 20,
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 3,
    borderWidth: 1,
    borderColor: '#E0E0E0',
  },
  challengeInfoHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  challengeInfoText: {
    marginLeft: 12,
    flex: 1,
  },
  challengeMode: {
    fontSize: 18,
    fontWeight: '600',
    color: UI_COLORS.DARK,
    marginBottom: 4,
  },
  challengeExercise: {
    fontSize: 16,
    color: '#666',
  },
  targetRepsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#E0E0E0',
  },
  targetRepsLabel: {
    fontSize: 14,
    color: '#666',
    marginRight: 8,
  },
  targetRepsValue: {
    fontSize: 18,
    fontWeight: '600',
    color: UI_COLORS.PRIMARY,
  },
  dateTimeInfoContainer: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#E0E0E0',
    gap: 8,
  },
  dateTimeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    padding: 8,
    backgroundColor: UI_COLORS.LIGHT,
    borderRadius: 8,
  },
  dateTimeLabel: {
    fontSize: 12,
    color: UI_COLORS.DARK,
    opacity: 0.7,
    fontWeight: '500',
  },
  dateTimeText: {
    fontSize: 12,
    color: UI_COLORS.DARK,
    fontWeight: '600',
  },
  recurringBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    padding: 8,
    backgroundColor: UI_COLORS.PRIMARY + '20',
    borderRadius: 8,
    alignSelf: 'flex-start',
  },
  recurringText: {
    fontSize: 12,
    color: UI_COLORS.PRIMARY,
    fontWeight: '600',
  },
  participantsSection: {
    marginBottom: 20,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: UI_COLORS.DARK,
    marginBottom: 16,
  },
  participantCard: {
    backgroundColor: 'white',
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 3,
    borderWidth: 1,
    borderColor: '#E0E0E0',
  },
  participantHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  participantInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  participantDetails: {
    marginLeft: 12,
    flex: 1,
  },
  participantName: {
    fontSize: 16,
    fontWeight: '600',
    color: UI_COLORS.DARK,
    marginBottom: 4,
  },
  participantStatus: {
    fontSize: 14,
    color: '#666',
  },
  repCountContainer: {
    alignItems: 'flex-end',
  },
  repCount: {
    fontSize: 24,
    fontWeight: '700',
    color: UI_COLORS.PRIMARY,
  },
  repLabel: {
    fontSize: 12,
    color: '#666',
    marginTop: 2,
  },
  progressBarContainer: {
    height: 8,
    backgroundColor: '#E0E0E0',
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressBar: {
    height: '100%',
    backgroundColor: UI_COLORS.PRIMARY,
    borderRadius: 4,
  },
  winnerCard: {
    backgroundColor: 'white',
    borderRadius: 16,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 3,
    borderWidth: 1,
    borderColor: '#E0E0E0',
  },
  winnerText: {
    fontSize: 16,
    fontWeight: '600',
    color: UI_COLORS.DARK,
    marginLeft: 8,
  },
  resignationStatusCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: UI_COLORS.WARNING + '15',
    borderRadius: 12,
    padding: 16,
    marginTop: 20,
    borderWidth: 2,
    borderColor: UI_COLORS.WARNING + '40',
  },
  resignationStatusText: {
    flex: 1,
    marginLeft: 12,
  },
  resignationStatusTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: UI_COLORS.DARK,
    marginBottom: 4,
  },
  resignationStatusSubtitle: {
    fontSize: 14,
    color: '#666',
  },
});

export default ChallengeDetailModal;

