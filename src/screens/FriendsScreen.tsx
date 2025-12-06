import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  StatusBar,
  ScrollView,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../App';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { UI_COLORS } from '../utils/constants';
import GradientBackground from '../components/GradientBackground';
import SwipeableScreen from '../components/SwipeableScreen';
import { socialService } from '../services/SocialService';
import { useAuth } from '../contexts/AuthContext';
import AddFriendModal from '../components/AddFriendModal';
import CreateGroupModal from '../components/CreateGroupModal';
import ChallengeDetailModal from '../components/ChallengeDetailModal';
import { supabase } from '../services/supabase';

// Debug queries removed - no longer needed

interface Friend {
  id: string;
  name: string;
  isOnline: boolean;
  streak: number;
  userId: string;
}

interface Group {
  id: string;
  name: string;
  memberCount: number;
}

type FriendsScreenNavigationProp = NativeStackNavigationProp<RootStackParamList>;

const FriendsScreen: React.FC = () => {
  const navigation = useNavigation<FriendsScreenNavigationProp>();
  const { user } = useAuth();
  const [searchQuery, setSearchQuery] = useState('');
  const [friends, setFriends] = useState<Friend[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showAddFriendModal, setShowAddFriendModal] = useState(false);
  const [showCreateGroupModal, setShowCreateGroupModal] = useState(false);
  const [pendingRequests, setPendingRequests] = useState<Array<{
    id: string;
    requester: { id: string; username: string | null; email: string | null };
  }>>([]);
  const [activeChallenges, setActiveChallenges] = useState<Map<string, {
    id: string;
    mode: 'coop' | 'vs';
    exerciseName: string;
    status?: string;
  }>>(new Map());
  const [showChallengeDetailModal, setShowChallengeDetailModal] = useState(false);
  const [selectedChallengeId, setSelectedChallengeId] = useState<string | null>(null);
  const [selectedFriendId, setSelectedFriendId] = useState<string | undefined>(undefined);
  const [selectedFriendName, setSelectedFriendName] = useState<string | undefined>(undefined);

  useEffect(() => {
    let mounted = true;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    
    const loadData = async () => {
      if (user) {
        await loadFriendsAndGroups();
      } else {
        // If no user, still clear loading state
        if (mounted) {
          setIsLoading(false);
          setFriends([]);
          setGroups([]);
          setPendingRequests([]);
        }
      }
      
      // Clear timeout if data loaded successfully
      if (mounted && timeoutId) {
        clearTimeout(timeoutId);
        timeoutId = null;
      }
    };
    
    loadData();
    
    // Fallback timeout to ensure loading is cleared (in case of hanging requests)
    timeoutId = setTimeout(() => {
      if (mounted) {
        setIsLoading(false);
      }
    }, 10000); // 10 second fallback
    
    return () => {
      mounted = false;
      if (timeoutId) {
        clearTimeout(timeoutId);
      }
    };
  }, [user?.id]); // Only re-run if user ID changes, not on every user object change

  const loadFriendsAndGroups = async () => {
    setIsLoading(true);
    try {
      // Initialize service first - pass user ID directly to avoid getUser() timeout
      if (user?.id) {
        try {
          await socialService.initialize(user.id);
        } catch (initError) {
          // Continue anyway - might still work if already initialized
          if (__DEV__) {
            console.error('[FriendsScreen] Error initializing service:', initError);
          }
        }
      }
      
      // Load data with individual error handling
      const friendsPromise = socialService.getFriends()
        .catch((err) => {
          console.error('[FriendsScreen] Error getting friends:', err);
          return [];
        });
      
      const groupsPromise = socialService.getMyGroups()
        .catch((err) => {
          console.error('[FriendsScreen] Error getting groups:', err);
          return [];
        });
      
      const pendingPromise = socialService.getPendingFriendRequests()
        .catch((err) => {
          console.error('[FriendsScreen] Error getting pending requests:', err);
          return [];
        });
      
      // Use Promise.allSettled to ensure all queries complete (even if one fails)
      const results = await Promise.allSettled([
        friendsPromise,
        groupsPromise,
        pendingPromise,
      ]);
      
      // Extract data from results
      const friendsData = results[0].status === 'fulfilled' ? results[0].value : [];
      const groupsData = results[1].status === 'fulfilled' ? results[1].value : [];
      const pendingData = results[2].status === 'fulfilled' ? results[2].value : [];
      
      setFriends((friendsData as any) || []);
      setGroups((groupsData as any) || []);
      setPendingRequests((pendingData as any) || []);

      // Load active challenges for friends and groups
      await loadActiveChallenges((friendsData as any) || [], (groupsData as any) || []);
    } catch (error) {
      console.error('[FriendsScreen] Error loading friends and groups:', error);
      setFriends([]);
      setGroups([]);
      setPendingRequests([]);
    } finally {
      setIsLoading(false);
    }
  };

  // Filter friends and groups based on search query
  const filteredFriends = friends.filter(friend =>
    friend.name.toLowerCase().includes(searchQuery.toLowerCase().trim())
  );

  const filteredGroups = groups.filter(group =>
    group.name.toLowerCase().includes(searchQuery.toLowerCase().trim())
  );

  // Show empty state message based on whether we're searching or not
  const hasSearchQuery = searchQuery.trim().length > 0;
  const hasNoResults = hasSearchQuery && filteredFriends.length === 0 && filteredGroups.length === 0;

  const handleGroupCreated = async (groupName: string, selectedFriendIds: string[]) => {
    try {
      // Create group in database
      const result = await socialService.createGroup(groupName, selectedFriendIds);
      
      if (result.success && result.groupId) {
        // Reload groups from database to get the real data
        await loadFriendsAndGroups();
      } else {
        Alert.alert('Error', result.error || 'Failed to create group');
      }
    } catch (error) {
      console.error('[FriendsScreen] Error creating group:', error);
      Alert.alert('Error', 'Failed to create group. Please try again.');
    }
  };

  const loadActiveChallenges = async (friendsList: Friend[], groupsList: Group[]) => {
    try {
      const activeChallengesMap = new Map();
      
      // Get all active challenges for current user
      const allChallenges = await socialService.getActiveChallenges();
      
      // Get pending challenges too
      const pendingChallenges = await socialService.getPendingChallenges();
      const allChallengesIncludingPending = [...allChallenges, ...pendingChallenges];
      
      // For each challenge, check if it involves any of our friends or groups
      for (const challenge of allChallengesIncludingPending) {
        // Get participants for this challenge
        const progressData = await socialService.getChallengeProgress(challenge.id);
        
        // Check if any friend is a participant
        for (const friend of friendsList) {
          const isParticipant = progressData.progress.some(p => p.user_id === friend.userId);
          // Also check if friend is the creator (for challenges we created)
          const isCreator = challenge.created_by === friend.userId;
          
          if (isParticipant || isCreator) {
            // Handle both 'exercise' (singular) and 'exercises' (plural) from Supabase
            const exercise = (challenge as any).exercise || ((challenge as any).exercises && (challenge as any).exercises[0]) || null;
            const exerciseName = exercise?.name || 'Unknown';
            
            activeChallengesMap.set(friend.userId, {
              id: challenge.id,
              mode: challenge.mode,
              exerciseName: exerciseName,
              status: challenge.status,
            });
          }
        }
        
        // TODO: Check groups (would need to get group members and check if any are participants)
      }
      
      setActiveChallenges(activeChallengesMap);
    } catch (error) {
      console.error('[FriendsScreen] Error loading active challenges:', error);
    }
  };

  // Render UI (logging removed for cleaner console)

  return (
    <GradientBackground>
      <SwipeableScreen currentTab="Friends">
        <SafeAreaView style={styles.container}>
        <StatusBar barStyle="light-content" backgroundColor={UI_COLORS.PRIMARY} />
        
        <ScrollView style={styles.content} contentContainerStyle={styles.scrollContent}>
          {/* Search Bar */}
          <View style={styles.searchContainer}>
            <Ionicons name="search-outline" size={20} color={UI_COLORS.DARK} style={styles.searchIcon} />
            <TextInput
              style={styles.searchInput}
              placeholder="Search friends and groups..."
              placeholderTextColor="#999"
              value={searchQuery}
              onChangeText={setSearchQuery}
              autoCapitalize="none"
              autoCorrect={false}
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity
                onPress={() => setSearchQuery('')}
                style={styles.clearButton}
                activeOpacity={0.7}
              >
                <Ionicons name="close-circle" size={20} color="#999" />
              </TouchableOpacity>
            )}
          </View>

          {/* Action Buttons */}
          <View style={styles.actionButtons}>
            <TouchableOpacity
              style={styles.actionButton}
              onPress={() => setShowAddFriendModal(true)}
              activeOpacity={0.8}
            >
              <Ionicons name="person-add-outline" size={20} color={UI_COLORS.PRIMARY} />
              <Text style={styles.actionButtonText}>Add Friend</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.actionButton}
              onPress={() => setShowCreateGroupModal(true)}
              activeOpacity={0.8}
            >
              <Ionicons name="people-outline" size={20} color={UI_COLORS.SECONDARY} />
              <Text style={[styles.actionButtonText, { color: UI_COLORS.SECONDARY }]}>
                Create Group
              </Text>
            </TouchableOpacity>
          </View>

          {isLoading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color={UI_COLORS.PRIMARY} />
            </View>
          ) : (
            <>
              {/* Pending Friend Requests */}
              {pendingRequests.length > 0 && (
                <View style={styles.section}>
                  <Text style={styles.sectionTitle}>
                    Pending Requests ({pendingRequests.length})
                  </Text>
                  {pendingRequests.map((request) => (
                    <View key={request.id} style={styles.friendCard}>
                      <View style={styles.friendInfo}>
                        <View style={styles.avatarContainer}>
                          <View style={styles.avatar}>
                            <Ionicons name="person" size={24} color={UI_COLORS.PRIMARY} />
                          </View>
                        </View>
                        <View style={styles.friendDetails}>
                          <Text style={styles.friendName}>
                            {request.requester?.username || request.requester?.email?.split('@')[0] || 'Unknown'}
                          </Text>
                          <Text style={styles.pendingText}>Wants to be your friend</Text>
                        </View>
                        <View style={styles.requestActions}>
                          <TouchableOpacity
                            style={[styles.requestButton, styles.acceptButton]}
                            onPress={async () => {
                              const result = await socialService.acceptFriendRequest(request.id);
                              if (result.success) {
                                loadFriendsAndGroups();
                              } else {
                                Alert.alert('Error', result.error || 'Failed to accept request');
                              }
                            }}
                          >
                            <Ionicons name="checkmark" size={18} color="white" />
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={[styles.requestButton, styles.declineButton]}
                            onPress={async () => {
                              const result = await socialService.declineFriendRequest(request.id);
                              if (result.success) {
                                loadFriendsAndGroups();
                              } else {
                                Alert.alert('Error', result.error || 'Failed to decline request');
                              }
                            }}
                          >
                            <Ionicons name="close" size={18} color="white" />
                          </TouchableOpacity>
                        </View>
                      </View>
                    </View>
                  ))}
                </View>
              )}

              {/* Groups List - Shown at the top */}
              {(!hasSearchQuery || filteredGroups.length > 0) && (
                <View style={styles.section}>
                  <Text style={styles.sectionTitle}>
                    Groups ({hasSearchQuery ? filteredGroups.length : groups.length})
                  </Text>
                  {filteredGroups.length === 0 && hasSearchQuery ? (
                    <View style={styles.emptyStateContainer}>
                      <Ionicons name="search-outline" size={48} color={UI_COLORS.DARK} style={styles.emptyIcon} />
                      <Text style={styles.emptyStateText}>No groups found</Text>
                      <Text style={styles.emptyStateSubtext}>Try a different search term</Text>
                    </View>
                  ) : filteredGroups.length === 0 && !hasSearchQuery ? (
                    <View style={styles.emptyStateContainer}>
                      <Ionicons name="people-outline" size={48} color={UI_COLORS.DARK} style={styles.emptyIcon} />
                      <Text style={styles.emptyStateText}>No groups yet</Text>
                      <Text style={styles.emptyStateSubtext}>Create a group to challenge friends together</Text>
                    </View>
                  ) : (
                    filteredGroups.map((group) => (
                    <View key={group.id} style={styles.groupCard}>
                      <View style={styles.groupInfo}>
                        <View style={styles.groupAvatar}>
                          <Ionicons name="people" size={24} color={UI_COLORS.SECONDARY} />
                        </View>
                        <View style={styles.groupDetails}>
                          <Text style={styles.groupName}>{group.name}</Text>
                          <Text style={styles.groupMembers}>{group.memberCount} members</Text>
                        </View>
                        <TouchableOpacity
                          style={styles.challengeButton}
                          onPress={() => navigation.navigate('ChallengeMode' as never)}
                          activeOpacity={0.8}
                        >
                          <Ionicons name="trophy-outline" size={18} color={UI_COLORS.PRIMARY} />
                          <Text style={styles.challengeButtonText}>Challenge</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                    ))
                  )}
                </View>
              )}

              {/* Friends List */}
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>
                  Friends ({hasSearchQuery ? filteredFriends.length : friends.length})
                </Text>
                {hasNoResults ? (
                  <View style={styles.emptyStateContainer}>
                    <Ionicons name="search-outline" size={48} color={UI_COLORS.DARK} style={styles.emptyIcon} />
                    <Text style={styles.emptyStateText}>No results found</Text>
                    <Text style={styles.emptyStateSubtext}>
                      No friends or groups match "{searchQuery}"
                    </Text>
                  </View>
                ) : filteredFriends.length === 0 && !hasSearchQuery ? (
                  <View style={styles.emptyStateContainer}>
                    <Ionicons name="person-outline" size={48} color={UI_COLORS.DARK} style={styles.emptyIcon} />
                    <Text style={styles.emptyStateText}>No friends yet</Text>
                    <Text style={styles.emptyStateSubtext}>Add friends to start challenging each other</Text>
                  </View>
                ) : filteredFriends.length === 0 && hasSearchQuery ? (
                  <View style={styles.emptyStateContainer}>
                    <Ionicons name="search-outline" size={48} color={UI_COLORS.DARK} style={styles.emptyIcon} />
                    <Text style={styles.emptyStateText}>No friends found</Text>
                    <Text style={styles.emptyStateSubtext}>Try a different search term</Text>
                  </View>
                ) : (
                  filteredFriends.map((friend) => (
                    <View key={friend.id} style={styles.friendCard}>
                      <View style={styles.friendInfo}>
                        <View style={styles.avatarContainer}>
                          <View style={[styles.avatar, friend.isOnline && styles.avatarOnline]}>
                            <Ionicons name="person" size={24} color={UI_COLORS.PRIMARY} />
                          </View>
                          {friend.isOnline && <View style={styles.onlineIndicator} />}
                        </View>
                        <View style={styles.friendDetails}>
                          <Text style={styles.friendName}>{friend.name}</Text>
                          <View style={styles.streakContainer}>
                            <Ionicons name="flame" size={14} color={UI_COLORS.WARNING} />
                            <Text style={styles.streakText}>{friend.streak} day streak</Text>
                          </View>
                        </View>
                        {(() => {
                          const challenge = activeChallenges.get(friend.userId);
                          const isPending = challenge?.status === 'pending';
                          const isActive = challenge && challenge.status === 'active';
                          
                          return (
                            <TouchableOpacity
                              style={[
                                styles.challengeButton, 
                                isActive && styles.challengeButtonActive,
                                isPending && styles.challengeButtonPending
                              ]}
                              onPress={() => {
                                console.log('[FriendsScreen] Challenge button pressed', { isActive, isPending, challenge });
                                if ((isActive || isPending) && challenge) {
                                  // Show challenge detail modal
                                  console.log('[FriendsScreen] Opening challenge detail modal', challenge.id);
                                  setSelectedChallengeId(challenge.id);
                                  setSelectedFriendId(friend.userId);
                                  setSelectedFriendName(friend.name);
                                  setShowChallengeDetailModal(true);
                                } else {
                                  // No active challenge - navigate to create challenge screen
                                  navigation.navigate('ChallengeMode');
                                }
                              }}
                              activeOpacity={0.8}
                            >
                              <Ionicons 
                                name={
                                  isPending ? "mail-outline" : 
                                  isActive ? "eye-outline" : 
                                  "trophy-outline"
                                } 
                                size={18} 
                                color={
                                  isPending ? UI_COLORS.WARNING :
                                  isActive ? UI_COLORS.SUCCESS : 
                                  UI_COLORS.PRIMARY
                                } 
                              />
                              <Text style={[
                                styles.challengeButtonText, 
                                isActive && styles.challengeButtonTextActive,
                                isPending && styles.challengeButtonTextPending
                              ]}>
                                {isPending ? 'Pending' : isActive ? 'View Challenge' : 'Challenge'}
                              </Text>
                            </TouchableOpacity>
                          );
                        })()}
                      </View>
                    </View>
                  ))
                )}
              </View>
            </>
          )}
        </ScrollView>
        </SafeAreaView>
      </SwipeableScreen>

      {/* Add Friend Modal */}
      <AddFriendModal
        visible={showAddFriendModal}
        onClose={() => setShowAddFriendModal(false)}
        onFriendRequestSent={() => {
          loadFriendsAndGroups();
        }}
      />

      {/* Create Group Modal */}
      <CreateGroupModal
        visible={showCreateGroupModal}
        onClose={() => setShowCreateGroupModal(false)}
        onGroupCreated={handleGroupCreated}
        friends={friends}
      />

      {/* Challenge Detail Modal */}
      <ChallengeDetailModal
        visible={showChallengeDetailModal}
        onClose={() => {
          setShowChallengeDetailModal(false);
          setSelectedChallengeId(null);
          setSelectedFriendId(undefined);
          setSelectedFriendName(undefined);
        }}
        challengeId={selectedChallengeId}
        friendId={selectedFriendId}
        friendName={selectedFriendName}
      />
    </GradientBackground>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  content: {
    flex: 1,
  },
  scrollContent: {
    padding: 20,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'white',
    borderRadius: 12,
    paddingHorizontal: 12,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    height: 44,
    fontSize: 16,
    color: UI_COLORS.DARK,
  },
  clearButton: {
    padding: 4,
    marginLeft: 8,
  },
  actionButtons: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 24,
  },
  actionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'white',
    borderRadius: 12,
    padding: 12,
    gap: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  actionButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: UI_COLORS.PRIMARY,
  },
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: UI_COLORS.DARK,
    marginBottom: 12,
  },
  friendCard: {
    backgroundColor: 'white',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  friendInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  avatarContainer: {
    position: 'relative',
    marginRight: 12,
  },
  avatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: UI_COLORS.LIGHT,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: UI_COLORS.PRIMARY,
  },
  avatarOnline: {
    borderColor: UI_COLORS.SUCCESS,
  },
  onlineIndicator: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: UI_COLORS.SUCCESS,
    borderWidth: 2,
    borderColor: 'white',
  },
  friendDetails: {
    flex: 1,
  },
  friendName: {
    fontSize: 16,
    fontWeight: '600',
    color: UI_COLORS.DARK,
    marginBottom: 4,
  },
  streakContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  streakText: {
    fontSize: 12,
    color: UI_COLORS.WARNING,
    fontWeight: '500',
  },
  groupCard: {
    backgroundColor: 'white',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  groupInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  groupAvatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: UI_COLORS.LIGHT,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
    borderWidth: 2,
    borderColor: UI_COLORS.SECONDARY,
  },
  groupDetails: {
    flex: 1,
  },
  groupName: {
    fontSize: 16,
    fontWeight: '600',
    color: UI_COLORS.DARK,
    marginBottom: 4,
  },
  groupMembers: {
    fontSize: 12,
    color: UI_COLORS.DARK,
    opacity: 0.6,
  },
  challengeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: UI_COLORS.PRIMARY + '15',
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 12,
    gap: 6,
    borderWidth: 1,
    borderColor: UI_COLORS.PRIMARY + '30',
  },
  challengeButtonText: {
    fontSize: 12,
    fontWeight: '600',
    color: UI_COLORS.PRIMARY,
  },
  challengeButtonActive: {
    backgroundColor: UI_COLORS.SUCCESS + '15',
    borderColor: UI_COLORS.SUCCESS + '30',
  },
  challengeButtonTextActive: {
    color: UI_COLORS.SUCCESS,
  },
  challengeButtonPending: {
    backgroundColor: UI_COLORS.WARNING + '15',
    borderColor: UI_COLORS.WARNING + '30',
  },
  challengeButtonTextPending: {
    color: UI_COLORS.WARNING,
  },
  loadingContainer: {
    padding: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyStateContainer: {
    backgroundColor: 'white',
    borderRadius: 12,
    padding: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  emptyIcon: {
    opacity: 0.3,
    marginBottom: 16,
  },
  emptyStateText: {
    fontSize: 18,
    fontWeight: '600',
    color: UI_COLORS.DARK,
    marginBottom: 8,
  },
  emptyStateSubtext: {
    fontSize: 14,
    color: UI_COLORS.DARK,
    opacity: 0.6,
    textAlign: 'center',
  },
  pendingText: {
    fontSize: 12,
    color: UI_COLORS.DARK,
    opacity: 0.6,
    fontStyle: 'italic',
  },
  requestActions: {
    flexDirection: 'row',
    gap: 8,
  },
  requestButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  acceptButton: {
    backgroundColor: UI_COLORS.SUCCESS,
  },
  declineButton: {
    backgroundColor: UI_COLORS.DANGER,
  },
});

export default FriendsScreen;