import React, { useState, useEffect, useRef } from 'react';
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
  FlatList,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { UI_COLORS } from '../utils/constants';
import { socialService } from '../services/SocialService';
import { useAuth } from '../contexts/AuthContext';

const { height: screenHeight, width: screenWidth } = Dimensions.get('window');

interface ChallengeDetailModalProps {
  visible: boolean;
  onClose: () => void;
  challengeId?: string | null; // Keep for backward compatibility
  challengeIds?: string[]; // New: array of challenge IDs for horizontal scrolling
  friendId?: string;
  friendName?: string;
  groupId?: string;
  groupName?: string;
  onChallengeUpdate?: () => void; // Callback to refresh parent data after actions
}

const ChallengeDetailModal: React.FC<ChallengeDetailModalProps> = ({
  visible,
  onClose,
  challengeId,
  challengeIds,
  friendId,
  friendName,
  groupId,
  groupName,
  onChallengeUpdate,
}) => {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<{ [key: string]: boolean }>({});
  const [challenges, setChallenges] = useState<Array<{
    challenge: any;
    progress: Array<{
      user_id: string;
      username: string | null;
      reps_completed: number;
      status: 'in_progress' | 'completed' | 'failed';
    }>;
    currentUserProgress: {
      reps_completed: number;
      status: string;
    } | null;
    otherUserProgress: {
      user_id: string;
      username: string | null;
      reps_completed: number;
      status: string;
    } | null;
  }>>([]);
  const [currentPageIndex, setCurrentPageIndex] = useState(0);
  const flatListRef = useRef<FlatList>(null);

  // Convert challengeId (backward compatibility) or use challengeIds array
  const challengeIdsArray = challengeIds || (challengeId ? [challengeId] : []);

  useEffect(() => {
    if (visible) {
      if (challengeIdsArray.length > 0) {
        loadAllChallengeDetails();
      } else {
        // Reset loading state if no challenges
        setLoading(false);
      }
    } else {
      // Reset state when modal closes
      setChallenges([]);
      setCurrentPageIndex(0);
    }
  }, [visible, challengeIdsArray.join(',')]);

  const loadAllChallengeDetails = async () => {
    if (challengeIdsArray.length === 0) return;
    
    setLoading(true);
    try {
      if (user?.id) {
        await socialService.initialize(user.id);
      }

      // Remove duplicate challenge IDs
      const uniqueChallengeIds = Array.from(new Set(challengeIdsArray));

      const challengesData = await Promise.all(
        uniqueChallengeIds.map(async (id) => {
          const { challenge: challengeData, progress: progressData } = await socialService.getChallengeProgress(id);
          
          if (!challengeData) return null;

          // Find current user's progress
          const currentProgress = progressData.find(p => p.user_id === user?.id);
          const currentUserProgress = currentProgress ? {
            reps_completed: currentProgress.reps_completed,
            status: currentProgress.status,
          } : null;

          // Find other user's progress (friend or first other participant)
          let otherUserProgress = null;
          if (friendId) {
            const friendProgress = progressData.find(p => p.user_id === friendId);
            if (friendProgress) {
              otherUserProgress = friendProgress;
            }
          } else if (progressData.length > 0) {
            // For groups or if no specific friend, show first other participant
            const otherProgress = progressData.find(p => p.user_id !== user?.id);
            if (otherProgress) {
              otherUserProgress = otherProgress;
            }
          }

          return {
            challenge: challengeData,
            progress: progressData,
            currentUserProgress,
            otherUserProgress,
          };
        })
      );

      // Filter out nulls and ensure no duplicate challenge IDs
      const validChallenges = challengesData.filter(c => c !== null) as typeof challenges;
      const seenIds = new Set<string>();
      const uniqueChallenges = validChallenges.filter(c => {
        if (seenIds.has(c.challenge.id)) {
          return false;
        }
        seenIds.add(c.challenge.id);
        return true;
      });

      setChallenges(uniqueChallenges);
    } catch (error) {
      console.error('[ChallengeDetailModal] Error loading challenge details:', error);
    } finally {
      setLoading(false);
    }
  };

  const loadChallengeDetails = async (challengeId: string) => {
    // Reload a specific challenge after action
    try {
      if (user?.id) {
        await socialService.initialize(user.id);
      }

      const { challenge: challengeData, progress: progressData } = await socialService.getChallengeProgress(challengeId);
      
      if (challengeData) {
        // Find current user's progress
        const currentProgress = progressData.find(p => p.user_id === user?.id);
        const currentUserProgress = currentProgress ? {
          reps_completed: currentProgress.reps_completed,
          status: currentProgress.status,
        } : null;

        // Find other user's progress
        let otherUserProgress = null;
        if (friendId) {
          const friendProgress = progressData.find(p => p.user_id === friendId);
          if (friendProgress) {
            otherUserProgress = friendProgress;
          }
        } else if (progressData.length > 0) {
          const otherProgress = progressData.find(p => p.user_id !== user?.id);
          if (otherProgress) {
            otherUserProgress = otherProgress;
          }
        }

        // Update the specific challenge in the array
        setChallenges(prev => prev.map(c => 
          c.challenge.id === challengeId 
            ? {
                challenge: challengeData,
                progress: progressData,
                currentUserProgress,
                otherUserProgress,
              }
            : c
        ));
      }
    } catch (error) {
      console.error('[ChallengeDetailModal] Error reloading challenge details:', error);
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

  const handleScroll = (event: any) => {
    const contentOffsetX = event.nativeEvent.contentOffset.x;
    const pageIndex = Math.round(contentOffsetX / (screenWidth * 0.9));
    setCurrentPageIndex(pageIndex);
  };

  const renderChallengeCard = ({ item, index }: { item: typeof challenges[0]; index: number }) => {
    const { challenge, progress, currentUserProgress, otherUserProgress } = item;
    
    // Handle both 'exercise' (singular) and 'exercises' (plural) from Supabase
    const exerciseData = (challenge as any)?.exercises;
    const exercise = (challenge as any)?.exercise || 
      (Array.isArray(exerciseData) ? exerciseData[0] : exerciseData) || 
      null;
    const exerciseName = exercise?.name || 'Unknown Exercise';
    const challengeMode = challenge?.mode || 'vs';
    const targetReps = challenge?.target_reps;
    const isVS = challengeMode === 'vs';
    const challengeId = challenge.id;
    const isLoadingAction = actionLoading[challengeId] || false;

    return (
      <View style={{ width: screenWidth * 0.9 }}>
        <ScrollView 
          style={styles.challengeCardScroll}
          contentContainerStyle={styles.challengeCardContent}
          showsVerticalScrollIndicator={true}
        >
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
          <Text style={styles.sectionTitle}>
            Participants {groupId && `(${progress.length})`}
          </Text>
          
          {/* Acceptance Status for Pending Group Challenges */}
          {challenge?.status === 'pending' && groupId && progress.length > 0 && (
            <View style={styles.acceptanceStatusContainer}>
              <Ionicons name="people-outline" size={18} color={UI_COLORS.WARNING} />
              <Text style={styles.acceptanceStatusText}>
                Waiting for responses...
              </Text>
            </View>
          )}

          {/* For group challenges: Show all participants sorted by reps (leaderboard style) */}
          {groupId ? (
            <>
              {progress
                .sort((a, b) => b.reps_completed - a.reps_completed)
                .map((participant, pIndex) => {
                  const isCurrentUser = participant.user_id === user?.id;
                  const isLeader = pIndex === 0 && participant.reps_completed > 0 && isVS;
                  
                  return (
                    <View key={participant.user_id} style={[
                      styles.participantCard,
                      isCurrentUser && styles.currentUserCard
                    ]}>
                      <View style={styles.participantHeader}>
                        <View style={styles.participantInfo}>
                          {isVS && (
                            <View style={styles.rankBadge}>
                              <Text style={styles.rankText}>#{pIndex + 1}</Text>
                            </View>
                          )}
                          <Ionicons 
                            name="person-circle" 
                            size={32} 
                            color={isCurrentUser ? UI_COLORS.PRIMARY : isLeader ? UI_COLORS.WARNING : '#666'} 
                          />
                          <View style={styles.participantDetails}>
                            <Text style={[styles.participantName, isCurrentUser && styles.currentUserName]}>
                              {isCurrentUser ? 'You' : (participant.username || 'Participant')}
                              {isLeader && ' 👑'}
                            </Text>
                            <Text style={styles.participantStatus}>
                              {participant.status === 'completed' ? '✓ Completed' :
                               participant.status === 'failed' ? '✗ Failed' :
                               'In Progress'}
                            </Text>
                          </View>
                        </View>
                        <View style={styles.repCountContainer}>
                          <Text style={[styles.repCount, isCurrentUser && { color: UI_COLORS.PRIMARY }]}>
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
                                backgroundColor: isCurrentUser ? UI_COLORS.PRIMARY : isLeader ? UI_COLORS.WARNING : UI_COLORS.SUCCESS,
                              },
                            ]}
                          />
                        </View>
                      )}
                    </View>
                  );
                })}
            </>
          ) : (
            <>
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

              {/* Other User (Friend) */}
              {otherUserProgress && (
                <View style={styles.participantCard}>
                  <View style={styles.participantHeader}>
                    <View style={styles.participantInfo}>
                      <Ionicons name="person-circle" size={32} color={UI_COLORS.SUCCESS} />
                      <View style={styles.participantDetails}>
                        <Text style={styles.participantName}>
                          {otherUserProgress.username || friendName || 'Participant'}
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
            </>
          )}
        </View>

        {/* Challenge Status Indicator */}
        {challenge?.status === 'pending' ? (
          <View style={styles.pendingStatusCard}>
            <Ionicons name="time-outline" size={24} color={UI_COLORS.WARNING} />
            <Text style={styles.pendingStatusText}>
              {groupId 
                ? `Pending - Waiting for ${challengeMode === 'coop' ? 'all members' : '50%+ members'} to accept`
                : 'Pending'}
            </Text>
          </View>
        ) : challenge?.status === 'completed' && isVS ? (
          <View style={[styles.winnerCard, !challenge.winner_id && styles.tieCard]}>
            <Ionicons
              name={challenge.winner_id ? "trophy" : "ribbon-outline"}
              size={24}
              color={
                challenge.winner_id === user?.id
                  ? UI_COLORS.PRIMARY
                  : challenge.winner_id
                  ? UI_COLORS.SUCCESS
                  : '#999'
              }
            />
            <Text style={styles.winnerText}>
              {!challenge.winner_id 
                ? "It's a tie - No winner!" 
                : challenge.winner_id === user?.id
                  ? '🎉 You won!'
                  : `${progress.find(p => p.user_id === challenge.winner_id)?.username || 'Opponent'} won!`}
            </Text>
          </View>
        ) : isVS && progress.length > 0 && (
          (() => {
            const sortedProgress = [...progress].sort((a, b) => b.reps_completed - a.reps_completed);
            const leader = sortedProgress[0];
            const isCurrentUserLeading = leader?.user_id === user?.id;
            const topReps = leader?.reps_completed || 0;
            const tiedForFirst = sortedProgress.filter(p => p.reps_completed === topReps).length > 1;
            
            return (
              <View style={styles.winnerCard}>
                <Ionicons
                  name="trophy"
                  size={24}
                  color={
                    tiedForFirst ? '#999' :
                    isCurrentUserLeading ? UI_COLORS.PRIMARY : UI_COLORS.SUCCESS
                  }
                />
                <Text style={styles.winnerText}>
                  {tiedForFirst && topReps > 0
                    ? `It's a tie at ${topReps} reps!`
                    : topReps === 0
                    ? 'No reps recorded yet'
                    : isCurrentUserLeading
                    ? 'You are leading!'
                    : `${leader?.username || 'Someone'} is leading!`}
                </Text>
              </View>
            );
          })()
        )}
        
        {/* Action Buttons for Pending Challenges */}
        {challenge?.status === 'pending' && (
          <View style={styles.actionButtonsContainer}>
            {challenge.created_by === user?.id ? (
              <TouchableOpacity
                style={styles.cancelInviteButton}
                onPress={() => {
                  Alert.alert(
                    'Cancel Challenge Invite?',
                    'Are you sure you want to cancel this challenge? The other participant will be notified.',
                    [
                      { text: 'No', style: 'cancel' },
                      {
                        text: 'Yes, Cancel',
                        style: 'destructive',
                        onPress: async () => {
                          setActionLoading(prev => ({ ...prev, [challengeId]: true }));
                          try {
                            await socialService.initialize();
                            const result = await socialService.cancelChallenge(challengeId);
                            if (result.success) {
                              Alert.alert('Success', 'Challenge invite cancelled');
                              onChallengeUpdate?.();
                              onClose();
                            } else {
                              Alert.alert('Error', result.error || 'Failed to cancel challenge');
                            }
                          } catch (error: any) {
                            Alert.alert('Error', 'Failed to cancel challenge');
                          } finally {
                            setActionLoading(prev => ({ ...prev, [challengeId]: false }));
                          }
                        },
                      },
                    ]
                  );
                }}
                disabled={isLoadingAction}
                activeOpacity={0.7}
              >
                {isLoadingAction ? (
                  <ActivityIndicator size="small" color={UI_COLORS.DANGER} />
                ) : (
                  <>
                    <Ionicons name="close-circle-outline" size={20} color={UI_COLORS.DANGER} />
                    <Text style={styles.cancelInviteButtonText}>Cancel Challenge Invite</Text>
                  </>
                )}
              </TouchableOpacity>
            ) : (
              <View style={styles.acceptDeclineContainer}>
                <TouchableOpacity
                  style={styles.acceptButton}
                  onPress={async () => {
                    setActionLoading(prev => ({ ...prev, [challengeId]: true }));
                    try {
                      await socialService.initialize();
                      const result = await socialService.acceptChallenge(challengeId);
                      if (result.success) {
                        Alert.alert('Success', 'Challenge accepted! Let the competition begin!');
                        onChallengeUpdate?.();
                        await loadChallengeDetails(challengeId);
                      } else {
                        Alert.alert('Error', result.error || 'Failed to accept challenge');
                      }
                    } catch (error: any) {
                      Alert.alert('Error', 'Failed to accept challenge');
                    } finally {
                      setActionLoading(prev => ({ ...prev, [challengeId]: false }));
                    }
                  }}
                  disabled={isLoadingAction}
                  activeOpacity={0.7}
                >
                  {isLoadingAction ? (
                    <ActivityIndicator size="small" color="white" />
                  ) : (
                    <>
                      <Ionicons name="checkmark-circle-outline" size={20} color="white" />
                      <Text style={styles.acceptButtonText}>Accept</Text>
                    </>
                  )}
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.declineButton}
                  onPress={() => {
                    Alert.alert(
                      'Decline Challenge?',
                      'Are you sure you want to decline this challenge?',
                      [
                        { text: 'No', style: 'cancel' },
                        {
                          text: 'Yes, Decline',
                          style: 'destructive',
                          onPress: async () => {
                            setActionLoading(prev => ({ ...prev, [challengeId]: true }));
                            try {
                              await socialService.initialize();
                              const result = await socialService.declineChallenge(challengeId);
                              if (result.success) {
                                Alert.alert('Declined', 'Challenge declined');
                                onChallengeUpdate?.();
                                onClose();
                              } else {
                                Alert.alert('Error', result.error || 'Failed to decline challenge');
                              }
                            } catch (error: any) {
                              Alert.alert('Error', 'Failed to decline challenge');
                            } finally {
                              setActionLoading(prev => ({ ...prev, [challengeId]: false }));
                            }
                          },
                        },
                      ]
                    );
                  }}
                  disabled={isLoadingAction}
                  activeOpacity={0.7}
                >
                  <Ionicons name="close-circle-outline" size={20} color={UI_COLORS.DANGER} />
                  <Text style={styles.declineButtonText}>Decline</Text>
                </TouchableOpacity>
              </View>
            )}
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
      </ScrollView>
      </View>
    );
  };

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

          {challengeIdsArray.length === 0 ? (
            <View style={styles.errorContainer}>
              <Ionicons name="alert-circle-outline" size={48} color={UI_COLORS.DARK} />
              <Text style={styles.errorText}>No challenge selected</Text>
            </View>
          ) : loading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color={UI_COLORS.PRIMARY} />
              <Text style={styles.loadingText}>Loading challenge{challengeIdsArray.length > 1 ? 's' : ''}...</Text>
            </View>
          ) : challenges.length === 0 ? (
            <View style={styles.errorContainer}>
              <Ionicons name="alert-circle-outline" size={48} color={UI_COLORS.DARK} />
              <Text style={styles.errorText}>Challenge not found</Text>
            </View>
          ) : (
            <View style={styles.horizontalScrollContainer}>
              <FlatList
                ref={flatListRef}
                data={challenges}
                renderItem={renderChallengeCard}
                keyExtractor={(item) => item.challenge.id}
                horizontal
                pagingEnabled
                showsHorizontalScrollIndicator={false}
                onMomentumScrollEnd={handleScroll}
                contentContainerStyle={{ width: screenWidth * 0.9 * challenges.length }}
                getItemLayout={(data, index) => ({
                  length: screenWidth * 0.9,
                  offset: screenWidth * 0.9 * index,
                  index,
                })}
              />
              
              {/* Pagination Dots */}
              {challenges.length > 1 && (
                <View style={styles.paginationDotsContainer}>
                  {challenges.map((item, index) => (
                    <View
                      key={`dot-${item.challenge.id}`}
                      style={[
                        styles.paginationDot,
                        index === currentPageIndex && styles.paginationDotActive,
                      ]}
                    />
                  ))}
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
    overflow: 'hidden',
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
    minHeight: 200,
  },
  contentContainer: {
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
  pendingStatusCard: {
    backgroundColor: UI_COLORS.WARNING + '15',
    borderRadius: 16,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: UI_COLORS.WARNING + '40',
  },
  pendingStatusText: {
    fontSize: 16,
    fontWeight: '600',
    color: UI_COLORS.WARNING,
    marginLeft: 8,
  },
  actionButtonsContainer: {
    marginTop: 16,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: '#E0E0E0',
  },
  cancelInviteButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 14,
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.3)',
  },
  cancelInviteButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: UI_COLORS.DANGER,
  },
  acceptDeclineContainer: {
    flexDirection: 'row',
    gap: 12,
  },
  acceptButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 14,
    backgroundColor: UI_COLORS.SUCCESS,
    borderRadius: 12,
  },
  acceptButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: 'white',
  },
  declineButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 14,
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.3)',
  },
  declineButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: UI_COLORS.DANGER,
  },
  // Group challenge styles
  acceptanceStatusContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    backgroundColor: UI_COLORS.WARNING + '15',
    borderRadius: 10,
    marginBottom: 16,
  },
  acceptanceStatusText: {
    flex: 1,
    fontSize: 13,
    color: UI_COLORS.WARNING,
    fontWeight: '500',
  },
  currentUserCard: {
    borderWidth: 2,
    borderColor: UI_COLORS.PRIMARY + '40',
    backgroundColor: UI_COLORS.PRIMARY + '05',
  },
  currentUserName: {
    color: UI_COLORS.PRIMARY,
    fontWeight: '700',
  },
  rankBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: UI_COLORS.LIGHT,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 8,
  },
  rankText: {
    fontSize: 12,
    fontWeight: '700',
    color: UI_COLORS.DARK,
  },
  tieCard: {
    backgroundColor: '#F5F5F5',
    borderColor: '#999',
  },
  horizontalScrollContainer: {
    width: '100%',
    position: 'relative',
  },
  challengeCardScroll: {
    width: '100%',
  },
  challengeCardContent: {
    padding: 20,
    paddingTop: 50,
    paddingBottom: 20,
  },
  paginationDotsContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 16,
    gap: 8,
  },
  paginationDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#D1D5DB',
  },
  paginationDotActive: {
    backgroundColor: UI_COLORS.PRIMARY,
    width: 24,
  },
});

export default ChallengeDetailModal;

