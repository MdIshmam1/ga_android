import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Alert,
  Dimensions,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { UI_COLORS } from '../utils/constants';
import { socialService } from '../services/SocialService';

const { width: screenWidth } = Dimensions.get('window');

interface GroupMember {
  userId: string;
  username: string | null;
  email?: string | null;
}

interface GroupMembersModalProps {
  visible: boolean;
  onClose: () => void;
  groupId: string;
  groupName: string;
  createdBy: string | null; // Admin user ID
  currentUserId: string;
  friends: Array<{
    id: string;
    userId: string;
    name: string;
    status?: 'accepted' | 'pending';
  }>;
  onMembersChanged: () => void; // Callback to refresh groups list
}

const GroupMembersModal: React.FC<GroupMembersModalProps> = ({
  visible,
  onClose,
  groupId,
  groupName,
  createdBy,
  currentUserId,
  friends,
  onMembersChanged,
}) => {
  const [members, setMembers] = useState<GroupMember[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isAddingMember, setIsAddingMember] = useState(false);
  const [showAddMemberList, setShowAddMemberList] = useState(false);

  const isAdmin = createdBy === currentUserId;

  useEffect(() => {
    if (visible) {
      loadMembers();
      setShowAddMemberList(false);
    }
  }, [visible, groupId]);

  const loadMembers = async () => {
    setIsLoading(true);
    try {
      const groupMembers = await socialService.getGroupMembers(groupId);
      setMembers(groupMembers);
    } catch (error) {
      console.error('[GroupMembersModal] Error loading members:', error);
      Alert.alert('Error', 'Failed to load group members');
    } finally {
      setIsLoading(false);
    }
  };

  const handleAddMember = async (friendUserId: string) => {
    setIsAddingMember(true);
    try {
      const result = await socialService.addGroupMember(groupId, friendUserId);
      if (result.success) {
        await loadMembers();
        onMembersChanged();
        setShowAddMemberList(false);
        Alert.alert('Success', 'Member added to group');
      } else {
        Alert.alert('Error', result.error || 'Failed to add member');
      }
    } catch (error) {
      console.error('[GroupMembersModal] Error adding member:', error);
      Alert.alert('Error', 'Failed to add member to group');
    } finally {
      setIsAddingMember(false);
    }
  };

  const handleLeaveGroup = () => {
    Alert.alert(
      'Leave Group',
      'Are you sure you want to leave this group? You will no longer be able to participate in group challenges.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Leave',
          style: 'destructive',
          onPress: async () => {
            try {
              const result = await socialService.leaveGroup(groupId);
              if (result.success) {
                onMembersChanged();
                onClose();
                Alert.alert('Success', 'You have left the group');
              } else {
                Alert.alert('Error', result.error || 'Failed to leave group');
              }
            } catch (error) {
              console.error('[GroupMembersModal] Error leaving group:', error);
              Alert.alert('Error', 'Failed to leave group');
            }
          },
        },
      ]
    );
  };

  // Get available friends (not already in group)
  const availableFriends = friends.filter(
    (friend) =>
      friend.status === 'accepted' &&
      !members.some((m) => m.userId === friend.userId)
  );

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <View style={styles.modalContainer}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.headerContent}>
              <Text style={styles.headerTitle}>{groupName}</Text>
              <Text style={styles.headerSubtitle}>Group Members</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeButton}>
              <Ionicons name="close" size={24} color={UI_COLORS.DARK} />
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.content}
            contentContainerStyle={styles.contentContainer}
            showsVerticalScrollIndicator={false}
          >
            {isLoading ? (
              <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color={UI_COLORS.PRIMARY} />
              </View>
            ) : (
              <>
                {/* Members List */}
                {members.length === 0 ? (
                  <View style={styles.emptyState}>
                    <Ionicons name="people-outline" size={48} color={UI_COLORS.DARK} />
                    <Text style={styles.emptyStateText}>No members yet</Text>
                  </View>
                ) : (
                  members.map((member) => {
                    const isMemberAdmin = member.userId === createdBy;
                    const isCurrentUser = member.userId === currentUserId;
                    const displayName =
                      member.username ||
                      member.email?.split('@')[0] ||
                      'Unknown User';

                    return (
                      <View key={member.userId} style={styles.memberCard}>
                        <View style={styles.memberInfo}>
                          <View style={styles.avatarContainer}>
                            <View style={styles.avatar}>
                              <Ionicons
                                name="person"
                                size={20}
                                color={UI_COLORS.PRIMARY}
                              />
                            </View>
                          </View>
                          <View style={styles.memberDetails}>
                            <View style={styles.memberNameRow}>
                              <Text style={styles.memberName}>{displayName}</Text>
                              {isMemberAdmin && (
                                <View style={styles.adminBadge}>
                                  <Text style={styles.adminBadgeText}>Admin</Text>
                                </View>
                              )}
                            </View>
                            {isCurrentUser && (
                              <Text style={styles.currentUserLabel}>You</Text>
                            )}
                          </View>
                        </View>
                      </View>
                    );
                  })
                )}

                {/* Add Member Button (Admin Only) */}
                {isAdmin && !showAddMemberList && (
                  <TouchableOpacity
                    style={styles.addMemberButton}
                    onPress={() => setShowAddMemberList(true)}
                    disabled={isAddingMember}
                  >
                    <Ionicons name="person-add" size={20} color={UI_COLORS.PRIMARY} />
                    <Text style={styles.addMemberButtonText}>Add Member</Text>
                  </TouchableOpacity>
                )}

                {/* Add Member List (Admin Only) */}
                {isAdmin && showAddMemberList && (
                  <View style={styles.addMemberSection}>
                    <View style={styles.addMemberHeader}>
                      <Text style={styles.addMemberTitle}>Select Friend to Add</Text>
                      <TouchableOpacity
                        onPress={() => setShowAddMemberList(false)}
                        style={styles.cancelAddButton}
                      >
                        <Ionicons name="close" size={18} color={UI_COLORS.DARK} />
                      </TouchableOpacity>
                    </View>
                    {availableFriends.length === 0 ? (
                      <Text style={styles.noFriendsText}>
                        All friends are already in this group
                      </Text>
                    ) : (
                      availableFriends.map((friend) => (
                        <TouchableOpacity
                          key={friend.id}
                          style={styles.friendOption}
                          onPress={() => handleAddMember(friend.userId)}
                          disabled={isAddingMember}
                        >
                          <View style={styles.friendOptionInfo}>
                            <View style={styles.avatarContainer}>
                              <View style={styles.avatar}>
                                <Ionicons
                                  name="person"
                                  size={18}
                                  color={UI_COLORS.PRIMARY}
                                />
                              </View>
                            </View>
                            <Text style={styles.friendOptionName}>{friend.name}</Text>
                          </View>
                          {isAddingMember ? (
                            <ActivityIndicator size="small" color={UI_COLORS.PRIMARY} />
                          ) : (
                            <Ionicons
                              name="add-circle-outline"
                              size={24}
                              color={UI_COLORS.PRIMARY}
                            />
                          )}
                        </TouchableOpacity>
                      ))
                    )}
                  </View>
                )}

                {/* Leave Group Button (All Members) */}
                <TouchableOpacity
                  style={styles.leaveButton}
                  onPress={handleLeaveGroup}
                >
                  <Ionicons name="exit-outline" size={18} color={UI_COLORS.DANGER} />
                  <Text style={styles.leaveButtonText}>Leave Group</Text>
                </TouchableOpacity>
              </>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  modalContainer: {
    backgroundColor: 'white',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '90%',
    minHeight: '50%',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: UI_COLORS.LIGHT_GRAY,
  },
  headerContent: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: UI_COLORS.DARK,
    marginBottom: 4,
  },
  headerSubtitle: {
    fontSize: 14,
    color: UI_COLORS.DARK_GRAY,
  },
  closeButton: {
    padding: 4,
  },
  content: {
    flex: 1,
  },
  contentContainer: {
    padding: 20,
    paddingBottom: 40,
  },
  loadingContainer: {
    padding: 40,
    alignItems: 'center',
  },
  emptyState: {
    alignItems: 'center',
    padding: 40,
  },
  emptyStateText: {
    marginTop: 16,
    fontSize: 16,
    color: UI_COLORS.DARK_GRAY,
  },
  memberCard: {
    backgroundColor: UI_COLORS.LIGHT_GRAY,
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
  },
  memberInfo: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatarContainer: {
    marginRight: 12,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: UI_COLORS.PRIMARY + '20',
    justifyContent: 'center',
    alignItems: 'center',
  },
  memberDetails: {
    flex: 1,
  },
  memberNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  memberName: {
    fontSize: 16,
    fontWeight: '600',
    color: UI_COLORS.DARK,
    marginRight: 8,
  },
  adminBadge: {
    backgroundColor: UI_COLORS.PRIMARY,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
  },
  adminBadgeText: {
    fontSize: 10,
    fontWeight: 'bold',
    color: 'white',
    textTransform: 'uppercase',
  },
  currentUserLabel: {
    fontSize: 12,
    color: UI_COLORS.DARK_GRAY,
    fontStyle: 'italic',
  },
  addMemberButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: UI_COLORS.PRIMARY + '20',
    borderRadius: 12,
    padding: 16,
    marginTop: 8,
    marginBottom: 20,
  },
  addMemberButtonText: {
    marginLeft: 8,
    fontSize: 16,
    fontWeight: '600',
    color: UI_COLORS.PRIMARY,
  },
  addMemberSection: {
    backgroundColor: UI_COLORS.LIGHT_GRAY,
    borderRadius: 12,
    padding: 16,
    marginTop: 8,
    marginBottom: 20,
  },
  addMemberHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  addMemberTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: UI_COLORS.DARK,
  },
  cancelAddButton: {
    padding: 4,
  },
  noFriendsText: {
    fontSize: 14,
    color: UI_COLORS.DARK_GRAY,
    textAlign: 'center',
    padding: 12,
  },
  friendOption: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: 'white',
    borderRadius: 8,
    padding: 12,
    marginBottom: 8,
  },
  friendOptionInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  friendOptionName: {
    fontSize: 15,
    color: UI_COLORS.DARK,
    marginLeft: 12,
  },
  leaveButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: UI_COLORS.DANGER + '20',
    borderRadius: 12,
    padding: 16,
    marginTop: 20,
  },
  leaveButtonText: {
    marginLeft: 8,
    fontSize: 16,
    fontWeight: '600',
    color: UI_COLORS.DANGER,
  },
});

export default GroupMembersModal;

