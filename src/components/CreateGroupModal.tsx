import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Platform,
  Dimensions,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { UI_COLORS } from '../utils/constants';

const { height: screenHeight } = Dimensions.get('window');

interface CreateGroupModalProps {
  visible: boolean;
  onClose: () => void;
  onGroupCreated: (groupName: string, selectedFriendIds: string[]) => void;
  friends: Array<{
    id: string;
    userId: string;
    name: string;
    isOnline?: boolean;
    streak?: number;
    status?: 'accepted' | 'pending'; // Only accepted friends should be selectable
  }>;
}

const CreateGroupModal: React.FC<CreateGroupModalProps> = ({
  visible,
  onClose,
  onGroupCreated,
  friends,
}) => {
  const [groupName, setGroupName] = useState('');
  const [selectedFriendIds, setSelectedFriendIds] = useState<Set<string>>(new Set());

  // Filter to only show accepted friends (safety check - pending friends cannot be added to groups)
  const activeFriends = friends.filter(f => !f.status || f.status === 'accepted');

  useEffect(() => {
    if (visible) {
      setGroupName('');
      setSelectedFriendIds(new Set());
    }
  }, [visible]);

  const toggleFriendSelection = (userId: string) => {
    const newSelection = new Set(selectedFriendIds);
    if (newSelection.has(userId)) {
      newSelection.delete(userId);
    } else {
      newSelection.add(userId);
    }
    setSelectedFriendIds(newSelection);
  };

  const handleCreateGroup = () => {
    if (!groupName.trim()) {
      return;
    }

    const memberIds = Array.from(selectedFriendIds);
    onGroupCreated(groupName.trim(), memberIds);
    
    // Reset form
    setGroupName('');
    setSelectedFriendIds(new Set());
    onClose();
  };

  const isCreateButtonEnabled = groupName.trim().length > 0;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <View style={styles.modalContainer}>
            {/* Header */}
            <View style={styles.header}>
              <Text style={styles.headerTitle}>Create Group</Text>
              <TouchableOpacity onPress={onClose} style={styles.closeButton}>
                <Ionicons name="close" size={24} color={UI_COLORS.DARK} />
              </TouchableOpacity>
            </View>

            <ScrollView 
              style={styles.content} 
              contentContainerStyle={styles.contentContainer}
              showsVerticalScrollIndicator={false}
            >
              {/* Group Name Input */}
              <View style={styles.section}>
                <Text style={styles.label}>Group Name</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Enter group name"
                  placeholderTextColor="#999"
                  value={groupName}
                  onChangeText={setGroupName}
                  maxLength={50}
                  autoFocus={false}
                />
              </View>

              {/* Friends Selection */}
              <View style={styles.section}>
                <Text style={styles.label}>
                  Select Friends ({selectedFriendIds.size} selected)
                </Text>
                {activeFriends.length === 0 ? (
                  <View style={styles.emptyState}>
                    <Ionicons name="people-outline" size={48} color={UI_COLORS.DARK} />
                    <Text style={styles.emptyStateText}>No friends available</Text>
                    <Text style={styles.emptyStateSubtext}>
                      Add friends first to create a group
                    </Text>
                  </View>
                ) : (
                  <View style={styles.friendsList}>
                    {activeFriends.map((friend) => {
                      const isSelected = selectedFriendIds.has(friend.userId);
                      return (
                        <TouchableOpacity
                          key={friend.id}
                          style={[
                            styles.friendItem,
                            isSelected && styles.friendItemSelected,
                          ]}
                          onPress={() => toggleFriendSelection(friend.userId)}
                          activeOpacity={0.7}
                        >
                          <View style={styles.friendInfo}>
                            <View style={styles.avatarContainer}>
                              <View style={styles.avatar}>
                                <Ionicons
                                  name="person"
                                  size={20}
                                  color={isSelected ? UI_COLORS.PRIMARY : UI_COLORS.DARK}
                                />
                              </View>
                              {friend.isOnline && (
                                <View style={styles.onlineIndicator} />
                              )}
                            </View>
                            <View style={styles.friendDetails}>
                              <Text style={styles.friendName}>{friend.name}</Text>
                              {friend.streak !== undefined && friend.streak > 0 && (
                                <Text style={styles.friendStreak}>
                                  🔥 {friend.streak} day streak
                                </Text>
                              )}
                            </View>
                          </View>
                          <View
                            style={[
                              styles.checkbox,
                              isSelected && styles.checkboxSelected,
                            ]}
                          >
                            {isSelected && (
                              <Ionicons
                                name="checkmark"
                                size={16}
                                color="#fff"
                              />
                            )}
                          </View>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                )}
              </View>
            </ScrollView>

            {/* Footer Actions */}
            <View style={styles.footer}>
              <TouchableOpacity
                style={styles.cancelButton}
                onPress={onClose}
              >
                <Text style={styles.cancelButtonText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.createButton,
                  !isCreateButtonEnabled && styles.buttonDisabled,
                ]}
                onPress={handleCreateGroup}
                disabled={!isCreateButtonEnabled}
                activeOpacity={0.8}
              >
                <Text style={styles.createButtonText}>Create Group</Text>
              </TouchableOpacity>
            </View>
          </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalContainer: {
    width: '100%',
    maxWidth: 500,
    minHeight: 400,
    maxHeight: screenHeight * 0.85,
    backgroundColor: '#fff',
    borderRadius: 20,
    paddingTop: 24,
    paddingBottom: 20,
    paddingHorizontal: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
    flexDirection: 'column',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: UI_COLORS.DARK,
  },
  closeButton: {
    padding: 4,
  },
  content: {
    flex: 1,
    minHeight: 200,
  },
  contentContainer: {
    paddingBottom: 10,
  },
  section: {
    marginBottom: 24,
  },
  label: {
    fontSize: 16,
    fontWeight: '600',
    color: UI_COLORS.DARK,
    marginBottom: 8,
  },
  input: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 16,
    color: UI_COLORS.DARK,
    backgroundColor: '#f9f9f9',
  },
  friendsList: {
    gap: 8,
  },
  friendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#f9f9f9',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  friendItemSelected: {
    backgroundColor: '#e8f4f8',
    borderColor: UI_COLORS.PRIMARY,
  },
  friendInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  avatarContainer: {
    position: 'relative',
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
  onlineIndicator: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: UI_COLORS.SUCCESS,
    borderWidth: 2,
    borderColor: '#fff',
  },
  friendDetails: {
    flex: 1,
  },
  friendName: {
    fontSize: 16,
    fontWeight: '600',
    color: UI_COLORS.DARK,
    marginBottom: 2,
  },
  friendStreak: {
    fontSize: 12,
    color: UI_COLORS.WARNING,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#ddd',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#fff',
  },
  checkboxSelected: {
    backgroundColor: UI_COLORS.PRIMARY,
    borderColor: UI_COLORS.PRIMARY,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
  },
  emptyStateText: {
    fontSize: 18,
    fontWeight: '600',
    color: UI_COLORS.DARK,
    marginTop: 16,
  },
  emptyStateSubtext: {
    fontSize: 14,
    color: '#999',
    marginTop: 8,
    textAlign: 'center',
  },
  footer: {
    flexDirection: 'row',
    gap: 12,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: '#eee',
  },
  cancelButton: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: '#f0f0f0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: UI_COLORS.DARK,
  },
  createButton: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: UI_COLORS.PRIMARY,
    alignItems: 'center',
    justifyContent: 'center',
  },
  createButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#fff',
  },
  buttonDisabled: {
    opacity: 0.5,
  },
});

export default CreateGroupModal;

