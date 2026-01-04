import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  StatusBar,
  ScrollView,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Modal,
  Dimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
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
import GroupMembersModal from '../components/GroupMembersModal';
import { supabase } from '../services/supabase';
import { profileCacheService } from '../services/ProfileCacheService';
import { FriendsListSkeleton } from '../components/SkeletonLoader';

// Debug queries removed - no longer needed

interface Friend {
  id: string;
  name: string;
  isOnline: boolean;
  streak: number;
  userId: string;
  status: 'accepted' | 'pending';
  isPendingSent: boolean; // true if YOU sent the pending request
}

interface Group {
  id: string;
  name: string;
  memberCount: number;
  created_by: string | null;
}

type FriendsScreenNavigationProp = NativeStackNavigationProp<RootStackParamList>;

const FriendsScreen: React.FC = () => {
  const navigation = useNavigation<FriendsScreenNavigationProp>();
  const { user, isAuthenticated } = useAuth();
  const [searchQuery, setSearchQuery] = useState('');
  const [friends, setFriends] = useState<Friend[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showAddFriendModal, setShowAddFriendModal] = useState(false);
  const [showCreateGroupModal, setShowCreateGroupModal] = useState(false);
  const [showActiveChallengesModal, setShowActiveChallengesModal] = useState(false);
  const [allActiveChallenges, setAllActiveChallenges] = useState<Array<{
    id: string;
    mode: 'coop' | 'vs';
    exerciseName: string;
    status: string;
    targetReps: number | null;
    progress: number;
    participants: Array<{ username: string; progress: number }>;
    resigned_by?: string | null;
    created_at?: string;
    deadline?: string | null;
    created_by?: string; // Who created the challenge
  }>>([]);
  const [allPreviousChallenges, setAllPreviousChallenges] = useState<Array<{
    id: string;
    mode: 'coop' | 'vs';
    exerciseName: string;
    status: string;
    targetReps: number | null;
    progress: number;
    participants: Array<{ username: string; progress: number }>;
    resigned_by?: string | null;
    created_at?: string;
    deadline?: string | null;
    created_by?: string;
  }>>([]);
  const [socialChallengesTab, setSocialChallengesTab] = useState<'active' | 'previous'>('active');
  const [resigningChallengeId, setResigningChallengeId] = useState<string | null>(null);
  const [pendingRequests, setPendingRequests] = useState<Array<{
    id: string;
    requester: { id: string; username: string | null; email: string | null };
  }>>([]);
  const [activeChallenges, setActiveChallenges] = useState<Map<string, {
    id: string;
    mode: 'coop' | 'vs';
    exerciseName: string;
    status?: string;
    resigned_by?: string | null;
  }>>(new Map());
  // Group challenges - keyed by group ID
  const [groupChallenges, setGroupChallenges] = useState<Map<string, {
    id: string;
    mode: 'coop' | 'vs';
    exerciseName: string;
    status?: string;
    resigned_by?: string | null;
  }>>(new Map());
  const [showChallengeDetailModal, setShowChallengeDetailModal] = useState(false);
  const [selectedChallengeId, setSelectedChallengeId] = useState<string | null>(null);
  const [selectedChallengeIds, setSelectedChallengeIds] = useState<string[]>([]);
  const [selectedFriendId, setSelectedFriendId] = useState<string | undefined>(undefined);
  const [selectedFriendName, setSelectedFriendName] = useState<string | undefined>(undefined);
  const [selectedGroupId, setSelectedGroupId] = useState<string | undefined>(undefined);
  const [selectedGroupName, setSelectedGroupName] = useState<string | undefined>(undefined);
  const [allChallengesForGrouping, setAllChallengesForGrouping] = useState<any[]>([]);
  const [showGroupMembersModal, setShowGroupMembersModal] = useState(false);
  const [selectedGroupForMembers, setSelectedGroupForMembers] = useState<Group | null>(null);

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

  // Refresh challenges when screen comes into focus (e.g., returning from ChallengeModeScreen)
  // Using navigation.addListener for more reliable focus detection in nested navigators
  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', async () => {
      console.log('[FriendsScreen] Focus event received - refreshing challenges');
      if (user?.id && friends.length > 0) {
        // Check and process expired challenges (backup to cron job)
        await socialService.checkExpiredChallenges();
        
        // Refresh challenges when screen comes into focus
        loadActiveChallenges(friends, groups);
      }
    });

    return unsubscribe;
  }, [navigation, user?.id, friends, groups]);

  const loadFriendsAndGroups = async (forceRefresh = false) => {
    try {
      // Initialize services
      if (user?.id) {
        profileCacheService.initialize(user.id);
        try {
          await socialService.initialize(user.id);
        } catch (initError) {
          if (__DEV__) {
            console.error('[FriendsScreen] Error initializing service:', initError);
          }
        }
      }
      
      // Try to get cached friends first for instant display
      const hasCachedFriends = profileCacheService.hasCachedData('friends');
      
      if (hasCachedFriends && !forceRefresh) {
        // Show cached data immediately
        const { data: cachedFriends } = await profileCacheService.getFriends();
        if (cachedFriends.length > 0) {
          // Convert cached format to Friend format
          const friendsFromCache = cachedFriends.map(f => ({
            id: f.id,
            name: f.username || 'Unknown', // Fallback for undefined username
            avatar: f.avatar_url,
            streak: f.streak,
          }));
          setFriends(friendsFromCache as any);
          setIsLoading(false); // Hide loading immediately
        }
      } else {
        setIsLoading(true);
      }
      
      // Load fresh data (will update cache in background)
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
      
      const results = await Promise.allSettled([
        friendsPromise,
        groupsPromise,
        pendingPromise,
      ]);
      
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
    (friend.name || '').toLowerCase().includes(searchQuery.toLowerCase().trim())
  );

  const filteredGroups = groups.filter(group =>
    (group.name || '').toLowerCase().includes(searchQuery.toLowerCase().trim())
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

  const loadAllActiveChallenges = async () => {
    try {
      await socialService.initialize();
      
      // Get all active and pending challenges (excluding daily challenges)
      const activeChallenges = await socialService.getActiveChallenges();
      const pendingChallenges = await socialService.getPendingChallenges();
      
      // Get completed, expired, and resigned challenges
      // First get challenge IDs where user is a participant
      const { data: participantChallenges } = await supabase
        .from('challenge_participants')
        .select('challenge_id')
        .eq('user_id', user?.id || '');

      const participantChallengeIds = participantChallenges?.map(p => p.challenge_id) || [];
      
      // Get challenges where user is creator
      const { data: createdChallenges } = await supabase
        .from('challenges')
        .select(`
          *,
          exercises:exercise_id (
            id,
            name,
            slug
          )
        `)
        .in('status', ['completed', 'expired', 'resigned'])
        .eq('created_by', user?.id || '');

      // Get challenges where user is a participant
      const { data: participantCompletedChallenges } = participantChallengeIds.length > 0
        ? await supabase
            .from('challenges')
            .select(`
              *,
              exercises:exercise_id (
                id,
                name,
                slug
              )
            `)
            .in('status', ['completed', 'expired', 'resigned'])
            .in('id', participantChallengeIds)
        : { data: null };

      // Combine and deduplicate (filter out daily challenges)
      const completedChallengesMap = new Map();
      [...(createdChallenges || []), ...(participantCompletedChallenges || [])]
        .filter(c => !c.id?.startsWith('daily_'))
        .forEach(challenge => {
          if (challenge.id && !completedChallengesMap.has(challenge.id)) {
            completedChallengesMap.set(challenge.id, challenge);
          }
        });
      const completedChallenges = Array.from(completedChallengesMap.values());
      
      // Combine and deduplicate by challenge ID
      const allChallengesMap = new Map();
      [...activeChallenges, ...pendingChallenges, ...(completedChallenges || [])]
        .filter(c => !c.id?.startsWith('daily_'))
        .forEach(challenge => {
          if (challenge.id && !allChallengesMap.has(challenge.id)) {
            allChallengesMap.set(challenge.id, challenge);
          }
        });
      
      const uniqueChallenges = Array.from(allChallengesMap.values());
      
      // Process challenges to get progress and participant info
      const challengesWithDetails = await Promise.all(
        uniqueChallenges.map(async (challenge) => {
          const progressData = await socialService.getChallengeProgress(challenge.id);
          const userProgress = progressData.progress.find(p => p.user_id === user?.id);
          
          return {
            id: challenge.id,
            mode: challenge.mode,
            exerciseName: challenge.exercise?.name || (challenge as any).exercises?.name || 'Unknown',
            status: progressData.challenge?.status || challenge.status || 'active', // Use fresh status from getChallengeProgress
            targetReps: challenge.target_reps,
            progress: userProgress?.reps_completed || 0,
            participants: progressData.progress.map(p => ({
              username: p.username || 'Unknown',
              progress: p.reps_completed || 0,
            })),
            resigned_by: progressData.challenge?.resigned_by || challenge.resigned_by || null,
            created_at: challenge.created_at,
            deadline: challenge.deadline,
            created_by: progressData.challenge?.created_by || challenge.created_by, // Use fresh created_by
          };
        })
      );
      
      // Separate into active and previous challenges
      const active = challengesWithDetails.filter(c => 
        c.status === 'pending' || c.status === 'active'
      );
      const previous = challengesWithDetails.filter(c => 
        c.status === 'completed' || c.status === 'expired' || c.status === 'resigned'
      );
      
      // Sort by date (most recent first) - use deadline if available, otherwise created_at
      const sortByDate = (a: typeof challengesWithDetails[0], b: typeof challengesWithDetails[0]) => {
        const dateA = a.deadline ? new Date(a.deadline).getTime() : (a.created_at ? new Date(a.created_at).getTime() : 0);
        const dateB = b.deadline ? new Date(b.deadline).getTime() : (b.created_at ? new Date(b.created_at).getTime() : 0);
        return dateB - dateA; // Most recent first
      };
      
      setAllActiveChallenges(active.sort(sortByDate));
      setAllPreviousChallenges(previous.sort(sortByDate));
    } catch (error) {
      console.error('[FriendsScreen] Error loading all challenges:', error);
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
      
      // DEBUG: Log what we got from queries
      console.log('[loadActiveChallenges] Active challenges from query:', allChallenges.map(c => ({
        id: c.id,
        status: c.status,
        exercise: (c as any).exercises?.name || (c as any).exercise?.name || 'NO_EXERCISE',
      })));
      console.log('[loadActiveChallenges] Pending challenges from query:', pendingChallenges.map(c => ({
        id: c.id,
        status: c.status,
      })));
      
      // For each challenge, check if it involves any of our friends or groups
      for (const challenge of allChallengesIncludingPending) {
        // Get participants for this challenge
        const progressData = await socialService.getChallengeProgress(challenge.id);
        
        // DEBUG: Log progressData
        console.log('[loadActiveChallenges] getChallengeProgress for', challenge.id, ':', {
          challengeStatus: progressData.challenge?.status,
          originalStatus: challenge.status,
          exerciseFromProgress: progressData.challenge?.exercise,
          participantCount: progressData.progress?.length,
        });
        
        if (!progressData.challenge || !progressData.progress) {
          console.log('[loadActiveChallenges] Skipping challenge - no data:', challenge.id);
          continue; // Skip if we can't get challenge data
        }
        
        // Skip group challenges when processing friends - group challenges should only appear on group cards
        const isGroupChallenge = progressData.challenge?.group_id || (challenge as any).group_id;
        if (isGroupChallenge) {
          console.log('[loadActiveChallenges] Skipping group challenge for friend processing:', challenge.id);
          continue; // Skip group challenges - they're handled separately
        }
        
        // Check if any friend is a participant
        for (const friend of friendsList) {
          // Check if friend is a participant (from challenge_participants table)
          // progressData.progress includes all participants, not just those with progress entries
          const isParticipant = progressData.progress.some(p => p.user_id === friend.userId);
          
          // Also check if friend is the creator (for challenges friend created with us)
          const friendIsCreator = challenge.created_by === friend.userId;
          
          // Challenge should be shown if:
          // 1. Friend is a participant (regardless of who created it - includes when we create with friend)
          // 2. OR friend is the creator (challenge friend created with us)
          if (isParticipant || friendIsCreator) {
            // Handle both 'exercise' (singular) and 'exercises' (plural) from Supabase
            const exerciseFromChallenge = (challenge as any).exercise || (challenge as any).exercises;
            const exerciseFromProgress = (progressData.challenge as any)?.exercises;
            const exercise = exerciseFromProgress || exerciseFromChallenge || null;
            // Handle if exercise is array or object
            const exerciseObj = Array.isArray(exercise) ? exercise[0] : exercise;
            const exerciseName = exerciseObj?.name || 'Unknown';
            
            // Use FRESH status from progressData (not stale status from original query)
            const finalStatus = progressData.challenge?.status || challenge.status;
            
            // DEBUG: Log what we're storing
            console.log('[loadActiveChallenges] Storing for friend', friend.name, ':', {
              challengeId: challenge.id,
              finalStatus,
              progressStatus: progressData.challenge?.status,
              originalStatus: challenge.status,
              exerciseName,
            });
            
            // 'pending' = waiting for acceptance, 'active' = accepted and active, 'resigned' = resigned
            activeChallengesMap.set(friend.userId, {
              id: challenge.id,
              mode: challenge.mode,
              exerciseName: exerciseName,
              status: finalStatus,
              resigned_by: progressData.challenge?.resigned_by || challenge.resigned_by || null,
            });
          }
        }
        
      }
      
      // Load group challenges
      const groupChallengesMap = new Map();
      for (const group of groupsList) {
        try {
          const groupChallenge = await socialService.getActiveGroupChallenge(group.id);
          if (groupChallenge) {
            const exerciseFromChallenge = (groupChallenge as any).exercise || (groupChallenge as any).exercises;
            const exerciseObj = Array.isArray(exerciseFromChallenge) ? exerciseFromChallenge[0] : exerciseFromChallenge;
            const exerciseName = exerciseObj?.name || 'Unknown';
            
            groupChallengesMap.set(group.id, {
              id: groupChallenge.id,
              mode: groupChallenge.mode,
              exerciseName: exerciseName,
              status: groupChallenge.status,
              resigned_by: (groupChallenge as any).resigned_by || null,
            });
          }
        } catch (groupErr) {
          console.error('[loadActiveChallenges] Error loading challenge for group', group.id, ':', groupErr);
        }
      }
      
      console.log('[loadActiveChallenges] Friend challenges map size:', activeChallengesMap.size);
      console.log('[loadActiveChallenges] Group challenges map size:', groupChallengesMap.size);
      setActiveChallenges(activeChallengesMap);
      setGroupChallenges(groupChallengesMap);
      // Store all challenges for grouping logic
      setAllChallengesForGrouping(allChallengesIncludingPending);
    } catch (error) {
      console.error('[FriendsScreen] Error loading active challenges:', error);
    }
  };

  // Find related challenges that were created together
  const findRelatedChallenges = (challengeId: string, friendId: string): string[] => {
    console.log('[findRelatedChallenges] Looking for challenge:', challengeId, 'allChallengesForGrouping length:', allChallengesForGrouping.length);
    
    // If allChallengesForGrouping is empty, just return the current challenge ID
    if (allChallengesForGrouping.length === 0) {
      console.log('[findRelatedChallenges] allChallengesForGrouping is empty, returning single challenge');
      return [challengeId];
    }
    
    const currentChallenge = allChallengesForGrouping.find(c => c.id === challengeId);
    if (!currentChallenge) {
      console.log('[findRelatedChallenges] Challenge not found in allChallengesForGrouping, returning single challenge');
      return [challengeId];
    }
    
    // Find challenges created together (within 5 seconds, same creator, same participants, same dates)
    const related = allChallengesForGrouping.filter(c => {
      // Skip if it's a group challenge
      if ((c as any).group_id) return false;
      
      // Skip if it's the same challenge
      if (c.id === challengeId) return false;
      
      // Must have same creator
      if (c.created_by !== currentChallenge.created_by) return false;
      
      // Must have same start_date and deadline
      if (c.start_date !== currentChallenge.start_date) return false;
      if (c.deadline !== currentChallenge.deadline) return false;
      
      // Must be created within 5 seconds
      const timeDiff = Math.abs(
        new Date(c.created_at).getTime() - new Date(currentChallenge.created_at).getTime()
      );
      if (timeDiff >= 5000) return false;
      
      return true;
    });
    
    console.log('[findRelatedChallenges] Found', related.length, 'related challenges');
    
    // Return current challenge + related challenges (deduplicated)
    const allIds = [challengeId, ...related.map(c => c.id)];
    const uniqueIds = Array.from(new Set(allIds));
    console.log('[findRelatedChallenges] Returning challenge IDs:', uniqueIds);
    return uniqueIds;
  };

  // Render UI (logging removed for cleaner console)

  return (
    <GradientBackground>
      <SwipeableScreen currentTab="Friends">
        <SafeAreaView style={styles.container} edges={['top']}>
        <StatusBar barStyle="light-content" backgroundColor={UI_COLORS.PRIMARY} />
        
        <ScrollView style={styles.content} contentContainerStyle={styles.scrollContent}>
          {/* User must be authenticated to access this screen */}
          {!isAuthenticated ? (
            <View style={styles.anonymousMessageContainer}>
              <Ionicons name="lock-closed-outline" size={48} color={UI_COLORS.PRIMARY} />
              <Text style={styles.anonymousTitle}>Sign Up Required</Text>
              <Text style={styles.anonymousMessage}>
                Please sign up to access social features.
              </Text>
              <TouchableOpacity
                style={styles.signUpButton}
                onPress={() => navigation.navigate('SignUp')}
                activeOpacity={0.8}
              >
                <Text style={styles.signUpButtonText}>Sign Up Now</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <>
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

          {/* Social Challenges Button */}
          <TouchableOpacity
            style={styles.activeChallengesButton}
            onPress={async () => {
              await loadAllActiveChallenges();
              setShowActiveChallengesModal(true);
            }}
            activeOpacity={0.8}
          >
            <Ionicons name="trophy-outline" size={20} color={UI_COLORS.WARNING} />
            <Text style={[styles.actionButtonText, { color: UI_COLORS.WARNING }]}>
              Social Challenges
            </Text>
          </TouchableOpacity>

          {isLoading ? (
            <FriendsListSkeleton count={5} />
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
                    filteredGroups.map((group) => {
                      const groupChallenge = groupChallenges.get(group.id);
                      const isPending = groupChallenge?.status === 'pending';
                      const isActive = groupChallenge && groupChallenge.status === 'active';
                      const isResigned = groupChallenge?.status === 'resigned';
                      const isAdmin = group.created_by === user?.id;
                      
                      return (
                        <TouchableOpacity
                          key={group.id}
                          style={styles.groupCard}
                          onPress={() => {
                            setSelectedGroupForMembers(group);
                            setShowGroupMembersModal(true);
                          }}
                          activeOpacity={0.7}
                        >
                          <View style={styles.groupInfo}>
                            <View style={styles.groupAvatar}>
                              <Ionicons name="people" size={24} color={UI_COLORS.SECONDARY} />
                            </View>
                            <View style={styles.groupDetails}>
                              <View style={styles.groupNameRow}>
                                <Text style={styles.groupName}>{group.name}</Text>
                                {isAdmin && (
                                  <View style={styles.adminBadge}>
                                    <Text style={styles.adminBadgeText}>Admin</Text>
                                  </View>
                                )}
                              </View>
                              <Text style={styles.groupMembers}>{group.memberCount} members</Text>
                            </View>
                            <TouchableOpacity
                              style={[
                                styles.challengeButton, 
                                isActive && styles.challengeButtonActive,
                                isPending && styles.challengeButtonPending,
                                isResigned && styles.challengeButtonResigned
                              ]}
                              onPress={async (e) => {
                                e.stopPropagation(); // Prevent triggering the group card press
                                if ((isActive || isPending || isResigned) && groupChallenge) {
                                  // Show challenge detail modal
                                  setSelectedChallengeId(groupChallenge.id);
                                  setSelectedGroupId(group.id);
                                  setSelectedGroupName(group.name);
                                  setSelectedFriendId(undefined);
                                  setSelectedFriendName(undefined);
                                  setShowChallengeDetailModal(true);
                                } else {
                                  // Navigate to create challenge screen
                                  try {
                                    await socialService.initialize();
                                    const groupMembers = await socialService.getGroupMembers(group.id);
                                    const participantIds = groupMembers
                                      .filter(m => m.userId !== user?.id)
                                      .map(m => m.userId);
                                    navigation.navigate('ChallengeMode', {
                                      participantIds,
                                      groupId: group.id,
                                    });
                                  } catch (error) {
                                    console.error('[FriendsScreen] Error getting group members:', error);
                                    navigation.navigate('ChallengeMode', {
                                      groupId: group.id,
                                    });
                                  }
                                }
                              }}
                              activeOpacity={0.8}
                            >
                              <Ionicons 
                                name={
                                  isResigned ? "flag-outline" :
                                  isPending ? "time-outline" : 
                                  isActive ? "trophy-outline" : 
                                  "trophy-outline"
                                } 
                                size={18} 
                                color={
                                  isResigned ? UI_COLORS.DANGER :
                                  isPending ? UI_COLORS.WARNING :
                                  isActive ? UI_COLORS.SUCCESS : 
                                  UI_COLORS.PRIMARY
                                } 
                              />
                              <Text style={[
                                styles.challengeButtonText, 
                                isActive && styles.challengeButtonTextActive,
                                isPending && styles.challengeButtonTextPending,
                                isResigned && styles.challengeButtonTextResigned
                              ]}>
                                {isResigned 
                                  ? 'Ended'
                                  : isPending 
                                    ? 'Pending' 
                                    : isActive 
                                      ? 'View Challenge' 
                                      : 'Challenge'}
                              </Text>
                            </TouchableOpacity>
                          </View>
                        </TouchableOpacity>
                      );
                    })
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
                    <View key={friend.id} style={[styles.friendCard, friend.status === 'pending' && styles.friendCardPending]}>
                      <View style={styles.friendInfo}>
                        <View style={styles.avatarContainer}>
                          <View style={[styles.avatar, friend.isOnline && styles.avatarOnline, friend.status === 'pending' && styles.avatarPending]}>
                            <Ionicons name="person" size={24} color={friend.status === 'pending' ? UI_COLORS.WARNING : UI_COLORS.PRIMARY} />
                          </View>
                          {friend.isOnline && <View style={styles.onlineIndicator} />}
                        </View>
                        <View style={styles.friendDetails}>
                          <View style={styles.friendNameRow}>
                            <Text style={[styles.friendName, friend.status === 'pending' && styles.friendNamePending]}>{friend.name}</Text>
                            {friend.status === 'pending' && (
                              <View style={styles.pendingBadge}>
                                <Text style={styles.pendingBadgeText}>Pending</Text>
                              </View>
                            )}
                          </View>
                          {friend.status === 'accepted' ? (
                            <View style={styles.streakContainer}>
                              <Ionicons name="flame" size={14} color={UI_COLORS.WARNING} />
                              <Text style={styles.streakText}>{friend.streak} day streak</Text>
                            </View>
                          ) : (
                            <Text style={styles.pendingSubtext}>
                              {friend.isPendingSent ? 'Request sent' : 'Wants to be your friend'}
                            </Text>
                          )}
                        </View>
                        {/* Show different buttons based on friend status */}
                        {friend.status === 'pending' ? (
                          friend.isPendingSent ? (
                            // YOU sent the request - show Cancel button
                            <TouchableOpacity
                              style={styles.cancelRequestButton}
                              onPress={async () => {
                                Alert.alert(
                                  'Cancel Request',
                                  `Cancel friend request to ${friend.name}?`,
                                  [
                                    { text: 'No', style: 'cancel' },
                                    {
                                      text: 'Yes, Cancel',
                                      style: 'destructive',
                                      onPress: async () => {
                                        const result = await socialService.cancelFriendRequest(friend.id);
                                        if (result.success) {
                                          loadFriendsAndGroups();
                                        } else {
                                          Alert.alert('Error', result.error || 'Failed to cancel request');
                                        }
                                      },
                                    },
                                  ]
                                );
                              }}
                              activeOpacity={0.8}
                            >
                              <Ionicons name="close-circle-outline" size={18} color={UI_COLORS.DANGER} />
                              <Text style={styles.cancelRequestButtonText}>Cancel</Text>
                            </TouchableOpacity>
                          ) : null /* Received pending requests are shown in separate section */
                        ) : (
                          // Accepted friend - show challenge button
                          (() => {
                            const challenge = activeChallenges.get(friend.userId);
                            const isPending = challenge?.status === 'pending';
                            const isActive = challenge && challenge.status === 'active';
                            const isResigned = challenge?.status === 'resigned';
                            const userResigned = challenge?.resigned_by === user?.id;
                            const opponentResigned = isResigned && !userResigned;
                            
                            return (
                              <TouchableOpacity
                                style={[
                                  styles.challengeButton, 
                                  isActive && styles.challengeButtonActive,
                                  isPending && styles.challengeButtonPending,
                                  isResigned && styles.challengeButtonResigned
                                ]}
                                onPress={async () => {
                                  console.log('[FriendsScreen] Challenge button pressed', { isActive, isPending, isResigned, challenge });
                                  if ((isActive || isPending || isResigned) && challenge) {
                                    // Find related challenges that were created together
                                    const relatedChallengeIds = findRelatedChallenges(challenge.id, friend.userId);
                                    console.log('[FriendsScreen] Found related challenges:', relatedChallengeIds);
                                    console.log('[FriendsScreen] allChallengesForGrouping length:', allChallengesForGrouping.length);
                                    
                                    // Ensure we have at least the current challenge ID
                                    const challengeIdsToShow = relatedChallengeIds.length > 0 ? relatedChallengeIds : [challenge.id];
                                    
                                    // Show challenge detail modal with all related challenges
                                    setSelectedChallengeIds(challengeIdsToShow);
                                    setSelectedChallengeId(null); // Clear single ID for backward compatibility
                                    setSelectedFriendId(friend.userId);
                                    setSelectedFriendName(friend.name);
                                    setShowChallengeDetailModal(true);
                                  } else {
                                    // No active challenge - navigate to create challenge screen
                                    navigation.navigate('ChallengeMode', {
                                      participantIds: [friend.userId],
                                      friendId: friend.userId,
                                    });
                                  }
                                }}
                                activeOpacity={0.8}
                              >
                                <Ionicons 
                                  name={
                                    isResigned ? "flag-outline" :
                                    isPending ? "trophy-outline" : 
                                    isActive ? "trophy-outline" : 
                                    "trophy-outline"
                                  } 
                                  size={18} 
                                  color={
                                    isResigned ? (userResigned ? UI_COLORS.DANGER : UI_COLORS.WARNING) :
                                    isPending ? UI_COLORS.WARNING :
                                    isActive ? UI_COLORS.SUCCESS : 
                                    UI_COLORS.PRIMARY
                                  } 
                                />
                                <Text style={[
                                  styles.challengeButtonText, 
                                  isActive && styles.challengeButtonTextActive,
                                  isPending && styles.challengeButtonTextPending,
                                  isResigned && styles.challengeButtonTextResigned
                                ]}>
                                  {isResigned 
                                    ? (userResigned 
                                        ? 'Resigned' 
                                        : challenge?.mode === 'vs' 
                                          ? 'You Win!' 
                                          : 'Resigned')
                                    : isPending 
                                      ? 'Pending' 
                                      : isActive 
                                        ? 'View Challenge' 
                                        : 'Challenge'}
                                </Text>
                              </TouchableOpacity>
                            );
                          })()
                        )}
                      </View>
                    </View>
                  ))
                )}
              </View>
            </>
          )}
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
        friends={friends.filter(f => f.status === 'accepted')}
      />

      {/* Challenge Detail Modal */}
      <ChallengeDetailModal
        visible={showChallengeDetailModal}
        onClose={() => {
          setShowChallengeDetailModal(false);
          setSelectedChallengeId(null);
          setSelectedChallengeIds([]);
          setSelectedFriendId(undefined);
          setSelectedFriendName(undefined);
          setSelectedGroupId(undefined);
          setSelectedGroupName(undefined);
        }}
        challengeId={selectedChallengeId}
        challengeIds={selectedChallengeIds.length > 0 ? selectedChallengeIds : undefined}
        friendId={selectedFriendId}
        friendName={selectedFriendName}
        groupId={selectedGroupId}
        groupName={selectedGroupName}
        onChallengeUpdate={async () => {
          // Refresh challenges data after accept/decline/cancel
          await loadAllActiveChallenges();
          await loadFriendsAndGroups();
        }}
      />

      {/* Group Members Modal */}
      {selectedGroupForMembers && user && (
        <GroupMembersModal
          visible={showGroupMembersModal}
          onClose={() => {
            setShowGroupMembersModal(false);
            setSelectedGroupForMembers(null);
          }}
          groupId={selectedGroupForMembers.id}
          groupName={selectedGroupForMembers.name}
          createdBy={selectedGroupForMembers.created_by}
          currentUserId={user.id}
          friends={friends}
          onMembersChanged={async () => {
            await loadFriendsAndGroups();
          }}
        />
      )}

      {/* Social Challenges Modal */}
      <Modal
        visible={showActiveChallengesModal}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowActiveChallengesModal(false)}
      >
        <View style={styles.modalOverlay}>
          <TouchableOpacity
            style={styles.modalBackdrop}
            activeOpacity={1}
            onPress={() => setShowActiveChallengesModal(false)}
          />
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              {/* Tabs */}
              <View style={styles.tabContainer}>
                <TouchableOpacity
                  style={[
                    styles.tab,
                    socialChallengesTab === 'active' && styles.tabActive
                  ]}
                  onPress={() => setSocialChallengesTab('active')}
                  activeOpacity={0.7}
                >
                  <Text style={[
                    styles.tabText,
                    socialChallengesTab === 'active' && styles.tabTextActive
                  ]}>
                    Active Challenges
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.tab,
                    socialChallengesTab === 'previous' && styles.tabActive
                  ]}
                  onPress={() => setSocialChallengesTab('previous')}
                  activeOpacity={0.7}
                >
                  <Text style={[
                    styles.tabText,
                    socialChallengesTab === 'previous' && styles.tabTextActive
                  ]}>
                    Previous Challenges
                  </Text>
                </TouchableOpacity>
              </View>
              <TouchableOpacity
                onPress={() => setShowActiveChallengesModal(false)}
                style={styles.modalCloseButton}
              >
                <Ionicons name="close" size={24} color={UI_COLORS.DARK} />
              </TouchableOpacity>
            </View>
            <ScrollView 
              style={styles.modalScrollView} 
              contentContainerStyle={styles.modalScrollContent}
              showsVerticalScrollIndicator={true}
            >
              {(() => {
                const challengesToShow = socialChallengesTab === 'active' 
                  ? allActiveChallenges 
                  : allPreviousChallenges;
                
                if (challengesToShow.length === 0) {
                  return (
                    <View style={styles.emptyStateContainer}>
                      <Ionicons name="trophy-outline" size={48} color={UI_COLORS.DARK} style={styles.emptyIcon} />
                      <Text style={styles.emptyStateText}>
                        {socialChallengesTab === 'active' 
                          ? 'No active challenges\nStart a challenge from the Friends or Group section'
                          : 'No previous challenges\nCompleted challenges will appear here'}
                      </Text>
                    </View>
                  );
                }
                
                return challengesToShow.map((challenge, index) => {
                  const progressPercent = challenge.targetReps 
                    ? Math.min(100, (challenge.progress / challenge.targetReps) * 100)
                    : 0;
                  const isCompleted = challenge.targetReps && challenge.progress >= challenge.targetReps;
                  const isPending = challenge.status === 'pending';
                  
                  // Ensure unique key by combining challenge ID with index as fallback
                  const uniqueKey = challenge.id || `challenge-${index}`;
                  
                  return (
                    <TouchableOpacity
                      key={uniqueKey}
                      style={[
                        styles.challengeCard,
                        isPending && styles.pendingChallengeCard,
                        !isPending && styles.activeChallengeCard,  // Light blue for active AND previous challenges
                      ]}
                      onPress={() => {
                        setSelectedChallengeId(challenge.id);
                        setShowChallengeDetailModal(true);
                        setShowActiveChallengesModal(false);
                      }}
                      activeOpacity={0.7}
                    >
                      <View style={styles.challengeHeader}>
                        <View style={styles.challengeInfo}>
                          <Ionicons 
                            name={challenge.mode === 'coop' ? "people-outline" : "trophy-outline"} 
                            size={20} 
                            color={isPending ? UI_COLORS.WARNING : UI_COLORS.PRIMARY} 
                          />
                          <View style={styles.challengeInfoText}>
                            <Text style={styles.challengeName}>
                              {challenge.mode === 'coop' ? 'Co-op' : 'VS'} - {challenge.exerciseName}
                            </Text>
                            <Text style={styles.challengeStatus}>
                              {isPending ? 'Pending' : challenge.status === 'active' ? 'Active' : challenge.status}
                            </Text>
                          </View>
                        </View>
                        {isCompleted && (
                          <Ionicons name="checkmark-circle" size={24} color={UI_COLORS.SUCCESS} />
                        )}
                      </View>
                      {!isPending && challenge.targetReps && (
                        <View style={styles.challengeProgress}>
                          <View style={styles.progressBarContainer}>
                            <View style={[styles.progressBar, { width: `${progressPercent}%` }]} />
                          </View>
                          <Text style={styles.progressText}>
                            {challenge.progress} / {challenge.targetReps} reps
                          </Text>
                        </View>
                      )}
                      {/* Participants row */}
                      <View style={styles.participantsRow}>
                        {challenge.participants.length > 0 && (
                          <View style={styles.participantsContainer}>
                            <Text style={styles.participantsLabel}>Participants:</Text>
                            <Text style={styles.participantsText}>
                              {challenge.participants.map(p => p.username).join(', ')}
                            </Text>
                          </View>
                        )}
                      </View>
                      
                      {/* Action Buttons Row */}
                      <View style={styles.challengeActionsRow}>
                        {/* For PENDING challenges: show Accept/Decline or Cancel based on who created it */}
                        {isPending && (
                          challenge.created_by && challenge.created_by === user?.id ? (
                            // User is the CREATOR - show Cancel button
                            <TouchableOpacity
                              style={styles.cancelChallengeButton}
                              onPress={() => {
                                Alert.alert(
                                  'Cancel Challenge?',
                                  'Are you sure you want to cancel this challenge? The other participant will be notified.',
                                  [
                                    { text: 'No', style: 'cancel' },
                                    {
                                      text: 'Yes, Cancel',
                                      style: 'destructive',
                                      onPress: async () => {
                                        try {
                                          await socialService.initialize();
                                          const result = await socialService.cancelChallenge(challenge.id);
                                          if (result.success) {
                                            Alert.alert('Success', 'Challenge cancelled');
                                            await loadAllActiveChallenges();
                                          } else {
                                            Alert.alert('Error', result.error || 'Failed to cancel challenge');
                                          }
                                        } catch (error: any) {
                                          Alert.alert('Error', 'Failed to cancel challenge');
                                        }
                                      },
                                    },
                                  ]
                                );
                              }}
                              activeOpacity={0.7}
                            >
                              <Ionicons name="close-circle-outline" size={16} color={UI_COLORS.DANGER} />
                              <Text style={styles.cancelChallengeButtonText}>Cancel Challenge</Text>
                            </TouchableOpacity>
                          ) : (
                            // User is the RECEIVER - show Accept/Decline buttons
                            <View style={styles.acceptDeclineButtons}>
                              <TouchableOpacity
                                style={styles.acceptChallengeButton}
                                onPress={async () => {
                                  try {
                                    await socialService.initialize();
                                    const result = await socialService.acceptChallenge(challenge.id);
                                    if (result.success) {
                                      Alert.alert('Success', 'Challenge accepted! Let the competition begin!');
                                      await loadAllActiveChallenges();
                                    } else {
                                      Alert.alert('Error', result.error || 'Failed to accept challenge');
                                    }
                                  } catch (error: any) {
                                    Alert.alert('Error', 'Failed to accept challenge');
                                  }
                                }}
                                activeOpacity={0.7}
                              >
                                <Ionicons name="checkmark-circle-outline" size={16} color={UI_COLORS.SUCCESS} />
                                <Text style={styles.acceptChallengeButtonText}>Accept</Text>
                              </TouchableOpacity>
                              <TouchableOpacity
                                style={styles.declineChallengeButton}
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
                                          try {
                                            await socialService.initialize();
                                            const result = await socialService.declineChallenge(challenge.id);
                                            if (result.success) {
                                              Alert.alert('Declined', 'Challenge declined');
                                              await loadAllActiveChallenges();
                                            } else {
                                              Alert.alert('Error', result.error || 'Failed to decline challenge');
                                            }
                                          } catch (error: any) {
                                            Alert.alert('Error', 'Failed to decline challenge');
                                          }
                                        },
                                      },
                                    ]
                                  );
                                }}
                                activeOpacity={0.7}
                              >
                                <Ionicons name="close-circle-outline" size={16} color={UI_COLORS.DANGER} />
                                <Text style={styles.declineChallengeButtonText}>Decline</Text>
                              </TouchableOpacity>
                            </View>
                          )
                        )}
                        
                        {/* For ACTIVE challenges: show Resign button */}
                        {challenge.status === 'active' && challenge.resigned_by !== user?.id && (
                          <TouchableOpacity
                            style={styles.resignButtonSmall}
                            onPress={() => {
                              const isVS = challenge.mode === 'vs';
                              const warningMessage = isVS
                                ? 'Resigning will give your opponent the win. This cannot be undone.'
                                : 'Resigning will cause both you and your partner to lose this challenge. This cannot be undone.';
                              
                              Alert.alert(
                                'Resign from Challenge?',
                                `${warningMessage}\n\nAll progress made in this challenge will be lost.`,
                                [
                                  {
                                    text: 'Cancel',
                                    style: 'cancel',
                                  },
                                  {
                                    text: 'Resign',
                                    style: 'destructive',
                                    onPress: async () => {
                                      setResigningChallengeId(challenge.id);
                                      try {
                                        await socialService.initialize();
                                        const result = await socialService.resignChallenge(challenge.id);
                                        
                                        if (result.success) {
                                          Alert.alert('Success', 'You have resigned from the challenge.');
                                          await loadAllActiveChallenges();
                                        } else {
                                          Alert.alert('Error', result.error || 'Failed to resign from challenge');
                                        }
                                      } catch (error: any) {
                                        console.error('[FriendsScreen] Error resigning:', error);
                                        Alert.alert('Error', 'Failed to resign from challenge');
                                      } finally {
                                        setResigningChallengeId(null);
                                      }
                                    },
                                  },
                                ]
                              );
                            }}
                            disabled={resigningChallengeId === challenge.id}
                            activeOpacity={0.7}
                          >
                            {resigningChallengeId === challenge.id ? (
                              <ActivityIndicator size="small" color={UI_COLORS.DANGER} />
                            ) : (
                              <>
                                <Ionicons name="flag-outline" size={16} color={UI_COLORS.DANGER} />
                                <Text style={styles.resignButtonSmallText}>Resign</Text>
                              </>
                            )}
                          </TouchableOpacity>
                        )}
                      </View>
                      
                      {/* Resignation Status */}
                      {challenge.resigned_by && (
                        <View style={styles.resignationBadge}>
                          <Ionicons 
                            name="flag" 
                            size={14} 
                            color={challenge.resigned_by === user?.id ? UI_COLORS.DANGER : UI_COLORS.WARNING} 
                          />
                          <Text style={styles.resignationBadgeText}>
                            {challenge.resigned_by === user?.id 
                              ? 'You Resigned' 
                              : challenge.mode === 'vs' 
                                ? 'Opponent Resigned - You Win!' 
                                : 'Challenge Resigned'}
                          </Text>
                        </View>
                      )}
                    </TouchableOpacity>
                  );
                });
              })()}
            </ScrollView>
          </View>
        </View>
      </Modal>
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
  activeChallengesButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'white',
    borderRadius: 12,
    padding: 12,
    gap: 8,
    marginBottom: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'transparent',
    paddingHorizontal: 20,
    paddingVertical: 40,
  },
  modalBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  modalContent: {
    backgroundColor: 'white',
    borderRadius: 20,
    width: '100%',
    maxWidth: 500,
    height: Dimensions.get('window').height * 0.8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
    overflow: 'hidden',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 20,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E0E0E0',
  },
  tabContainer: {
    flexDirection: 'row',
    flex: 1,
    gap: 8,
    marginRight: 12,
  },
  tab: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    backgroundColor: '#F5F5F5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabActive: {
    backgroundColor: UI_COLORS.PRIMARY + '15',
    borderWidth: 1,
    borderColor: UI_COLORS.PRIMARY + '40',
  },
  tabText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#666',
  },
  tabTextActive: {
    color: UI_COLORS.PRIMARY,
  },
  modalCloseButton: {
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 20,
    backgroundColor: '#F0F0F0',
  },
  modalScrollView: {
    flex: 1,
  },
  modalScrollContent: {
    padding: 16,
    paddingBottom: 24,
  },
  challengeCard: {
    backgroundColor: 'white',
    borderRadius: 10,
    padding: 12,
    marginBottom: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 2,
  },
  pendingChallengeCard: {
    borderWidth: 1.5,
    borderColor: UI_COLORS.WARNING,
    backgroundColor: '#FFF8E6',  // Solid light orange for efficient shadow rendering
  },
  activeChallengeCard: {
    backgroundColor: '#E8F4FD',  // Light blue for active challenges
  },
  challengeHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  challengeInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  challengeInfoText: {
    flex: 1,
  },
  challengeName: {
    fontSize: 14,
    fontWeight: '600',
    color: UI_COLORS.DARK,
  },
  challengeStatus: {
    fontSize: 11,
    color: UI_COLORS.DARK,
    opacity: 0.6,
    marginTop: 2,
  },
  challengeProgress: {
    gap: 4,
  },
  progressBarContainer: {
    height: 6,
    backgroundColor: UI_COLORS.LIGHT,
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressBar: {
    height: '100%',
    backgroundColor: UI_COLORS.PRIMARY,
    borderRadius: 3,
  },
  progressText: {
    fontSize: 12,
    color: UI_COLORS.DARK,
    fontWeight: '500',
  },
  participantsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#E0E0E0',
  },
  participantsContainer: {
    flex: 1,
  },
  participantsLabel: {
    fontSize: 11,
    color: UI_COLORS.DARK,
    opacity: 0.6,
    marginBottom: 2,
  },
  participantsText: {
    fontSize: 13,
    color: UI_COLORS.DARK,
  },
  resignButtonSmall: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    padding: 8,
    paddingHorizontal: 12,
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    borderRadius: 8,
  },
  resignButtonSmallText: {
    fontSize: 12,
    fontWeight: '600',
    color: UI_COLORS.DANGER,
  },
  challengeActionsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(0,0,0,0.05)',
  },
  acceptDeclineButtons: {
    flexDirection: 'row',
    gap: 8,
  },
  acceptChallengeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    padding: 8,
    paddingHorizontal: 12,
    backgroundColor: 'rgba(34, 197, 94, 0.15)',
    borderRadius: 8,
  },
  acceptChallengeButtonText: {
    fontSize: 12,
    fontWeight: '600',
    color: UI_COLORS.SUCCESS,
  },
  declineChallengeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    padding: 8,
    paddingHorizontal: 12,
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    borderRadius: 8,
  },
  declineChallengeButtonText: {
    fontSize: 12,
    fontWeight: '600',
    color: UI_COLORS.DANGER,
  },
  cancelChallengeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    padding: 8,
    paddingHorizontal: 12,
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    borderRadius: 8,
  },
  cancelChallengeButtonText: {
    fontSize: 12,
    fontWeight: '600',
    color: UI_COLORS.DANGER,
  },
  resignationBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#E0E0E0',
  },
  resignationBadgeText: {
    fontSize: 11,
    color: UI_COLORS.DARK,
    opacity: 0.7,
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
  // Pending friend styles
  friendCardPending: {
    backgroundColor: '#FFF9E6',
    borderWidth: 1,
    borderColor: UI_COLORS.WARNING + '40',
  },
  avatarPending: {
    borderColor: UI_COLORS.WARNING,
  },
  friendNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  friendNamePending: {
    color: UI_COLORS.DARK,
  },
  pendingBadge: {
    backgroundColor: UI_COLORS.WARNING,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  pendingBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: 'white',
  },
  pendingSubtext: {
    fontSize: 12,
    color: UI_COLORS.WARNING,
    fontWeight: '500',
  },
  cancelRequestButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: UI_COLORS.DANGER + '15',
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 12,
    gap: 6,
    borderWidth: 1,
    borderColor: UI_COLORS.DANGER + '30',
  },
  cancelRequestButtonText: {
    fontSize: 12,
    fontWeight: '600',
    color: UI_COLORS.DANGER,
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
  groupNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  groupName: {
    fontSize: 16,
    fontWeight: '600',
    marginRight: 8,
    color: UI_COLORS.DARK,
    marginBottom: 4,
  },
  groupMembers: {
    fontSize: 12,
    color: UI_COLORS.DARK,
    opacity: 0.6,
  },
  adminBadge: {
    backgroundColor: UI_COLORS.PRIMARY,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  adminBadgeText: {
    fontSize: 10,
    fontWeight: 'bold',
    color: 'white',
    textTransform: 'uppercase',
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
  challengeButtonResigned: {
    backgroundColor: UI_COLORS.DANGER + '15',
    borderColor: UI_COLORS.DANGER + '30',
  },
  challengeButtonTextResigned: {
    color: UI_COLORS.DANGER,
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
  anonymousMessageContainer: {
    backgroundColor: 'white',
    borderRadius: 16,
    padding: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 20,
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  anonymousTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: UI_COLORS.DARK,
    marginTop: 16,
    marginBottom: 12,
    textAlign: 'center',
  },
  anonymousMessage: {
    fontSize: 16,
    color: UI_COLORS.DARK,
    opacity: 0.7,
    textAlign: 'center',
    lineHeight: 24,
    marginBottom: 24,
  },
  signUpButton: {
    backgroundColor: UI_COLORS.PRIMARY,
    paddingVertical: 14,
    paddingHorizontal: 32,
    borderRadius: 30,
    shadowColor: UI_COLORS.PRIMARY,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  signUpButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: 'white',
  },
});

export default FriendsScreen;