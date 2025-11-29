import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  ScrollView,
  Share,
  Platform,
  Dimensions,
  KeyboardAvoidingView,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { UI_COLORS } from '../utils/constants';
import { socialService } from '../services/SocialService';
import { useAuth } from '../contexts/AuthContext';

const { height: screenHeight } = Dimensions.get('window');

interface AddFriendModalProps {
  visible: boolean;
  onClose: () => void;
  onFriendRequestSent: () => void;
}

interface SearchResult {
  id: string;
  username: string | null;
  email: string | null;
  avatar_url: string | null;
}

const AddFriendModal: React.FC<AddFriendModalProps> = ({
  visible,
  onClose,
  onFriendRequestSent,
}) => {
  const { user } = useAuth();
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [selectedUser, setSelectedUser] = useState<SearchResult | null>(null);
  const [isSendingRequest, setIsSendingRequest] = useState(false);
  const [activeTab, setActiveTab] = useState<'search' | 'share'>('search');

  useEffect(() => {
    if (visible) {
      setSearchQuery('');
      setSearchResults([]);
      setSelectedUser(null);
      setActiveTab('search');
    }
  }, [visible]);

  useEffect(() => {
    if (searchQuery.trim().length >= 2) {
      const timeout = setTimeout(() => {
        searchUsers();
      }, 500); // Debounce search

      return () => clearTimeout(timeout);
    } else {
      setSearchResults([]);
    }
  }, [searchQuery]);

  const searchUsers = async () => {
    if (!searchQuery.trim() || searchQuery.trim().length < 2) {
      return;
    }

    setIsSearching(true);
    try {
      await socialService.initialize();
      console.log('[AddFriendModal] Searching for:', searchQuery.trim());
      const results = await socialService.searchUsers(searchQuery.trim());
      console.log('[AddFriendModal] Search results:', results.length, results);
      
      // Results already filtered by SocialService
      setSearchResults(results);
    } catch (error) {
      console.error('[AddFriendModal] Error searching users:', error);
      Alert.alert('Error', 'Failed to search users');
      setSearchResults([]);
    } finally {
      setIsSearching(false);
    }
  };

  const handleSendRequest = async (userId: string) => {
    setIsSendingRequest(true);
    try {
      await socialService.initialize();
      const result = await socialService.sendFriendRequest(userId);

      if (result.success) {
        Alert.alert(
          'Request Sent!',
          'Your friend request has been sent. They will be notified.',
          [
            {
              text: 'OK',
              onPress: () => {
                onFriendRequestSent();
                onClose();
              },
            },
          ]
        );
      } else {
        Alert.alert('Error', result.error || 'Failed to send friend request');
      }
    } catch (error: any) {
      console.error('[AddFriendModal] Error sending request:', error);
      Alert.alert('Error', error.message || 'Failed to send friend request');
    } finally {
      setIsSendingRequest(false);
    }
  };

  const handleShareLink = async () => {
    try {
      const shareMessage = `Join me on Workout Tracker! Download the app and add me as a friend: ${user?.username || user?.email?.split('@')[0] || 'me'}`;
      
      if (Platform.OS === 'ios' || Platform.OS === 'android') {
        await Share.share({
          message: shareMessage,
          title: 'Join Workout Tracker',
        });
      } else {
        // Fallback for web or other platforms
        Alert.alert('Share Link', shareMessage);
      }
    } catch (error: any) {
      console.error('[AddFriendModal] Error sharing:', error);
      Alert.alert('Error', 'Failed to share link');
    }
  };

  const getDisplayName = (user: SearchResult) => {
    return user.username || user.email?.split('@')[0] || 'Unknown User';
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={true}
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 20}
      >
        <View style={styles.overlayContent}>
          <View style={styles.modalContainer}>
          {/* Header */}
          <View style={styles.header}>
            <Text style={styles.headerTitle}>Add Friend</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeButton}>
              <Ionicons name="close" size={24} color={UI_COLORS.DARK} />
            </TouchableOpacity>
          </View>

          {/* Tabs */}
          <View style={styles.tabContainer}>
            <TouchableOpacity
              style={[styles.tab, activeTab === 'search' && styles.tabActive]}
              onPress={() => setActiveTab('search')}
            >
              <Text
                style={[
                  styles.tabText,
                  activeTab === 'search' && styles.tabTextActive,
                ]}
              >
                Search by Username
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.tab, activeTab === 'share' && styles.tabActive]}
              onPress={() => setActiveTab('share')}
            >
              <Text
                style={[
                  styles.tabText,
                  activeTab === 'share' && styles.tabTextActive,
                ]}
              >
                Share Link
              </Text>
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.content} keyboardShouldPersistTaps="handled">
            {activeTab === 'search' ? (
              <>
                {/* Search Input */}
                <View style={styles.searchContainer}>
                  <Ionicons
                    name="search-outline"
                    size={20}
                    color={UI_COLORS.DARK}
                    style={styles.searchIcon}
                  />
                  <TextInput
                    style={styles.searchInput}
                    placeholder="Search by username or email..."
                    placeholderTextColor="#999"
                    value={searchQuery}
                    onChangeText={setSearchQuery}
                    autoCapitalize="none"
                    autoCorrect={false}
                  />
                  {isSearching && (
                    <ActivityIndicator
                      size="small"
                      color={UI_COLORS.PRIMARY}
                      style={styles.searchLoader}
                    />
                  )}
                </View>

                {/* Search Results */}
                {searchQuery.trim().length >= 2 && (
                  <View style={styles.resultsContainer}>
                    {searchResults.length === 0 && !isSearching ? (
                      <View style={styles.emptyState}>
                        <Ionicons
                          name="person-outline"
                          size={48}
                          color={UI_COLORS.DARK}
                          style={styles.emptyIcon}
                        />
                        <Text style={styles.emptyText}>No users found</Text>
                        <Text style={styles.emptySubtext}>
                          Try a different username or email
                        </Text>
                      </View>
                    ) : (
                      searchResults.map((result) => (
                        <TouchableOpacity
                          key={result.id}
                          style={styles.resultItem}
                          onPress={() => handleSendRequest(result.id)}
                          disabled={isSendingRequest}
                        >
                          <View style={styles.resultAvatar}>
                            <Ionicons
                              name="person"
                              size={24}
                              color={UI_COLORS.PRIMARY}
                            />
                          </View>
                          <View style={styles.resultInfo}>
                            <Text style={styles.resultName}>
                              {getDisplayName(result)}
                            </Text>
                            {result.email && (
                              <Text style={styles.resultEmail}>{result.email}</Text>
                            )}
                          </View>
                          {isSendingRequest ? (
                            <ActivityIndicator
                              size="small"
                              color={UI_COLORS.PRIMARY}
                            />
                          ) : (
                            <Ionicons
                              name="person-add"
                              size={24}
                              color={UI_COLORS.PRIMARY}
                            />
                          )}
                        </TouchableOpacity>
                      ))
                    )}
                  </View>
                )}

                {searchQuery.trim().length < 2 && (
                  <View style={styles.emptyState}>
                    <Ionicons
                      name="search-outline"
                      size={48}
                      color={UI_COLORS.DARK}
                      style={styles.emptyIcon}
                    />
                    <Text style={styles.emptyText}>
                      Search for friends
                    </Text>
                    <Text style={styles.emptySubtext}>
                      Enter at least 2 characters to search
                    </Text>
                  </View>
                )}
              </>
            ) : (
              <View style={styles.shareContainer}>
                <Ionicons
                  name="share-social-outline"
                  size={64}
                  color={UI_COLORS.PRIMARY}
                  style={styles.shareIcon}
                />
                <Text style={styles.shareTitle}>Invite Friends</Text>
                <Text style={styles.shareDescription}>
                  Share a link with friends who don't have the app yet. They can
                  download it and add you as a friend!
                </Text>
                <TouchableOpacity
                  style={styles.shareButton}
                  onPress={handleShareLink}
                >
                  <Ionicons name="share-outline" size={20} color="white" />
                  <Text style={styles.shareButtonText}>Share Invite Link</Text>
                </TouchableOpacity>
              </View>
            )}
          </ScrollView>
        </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  overlayContent: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingTop: Platform.OS === 'ios' ? 60 : 40,
    paddingBottom: 20,
  },
  modalContainer: {
    backgroundColor: 'white',
    borderRadius: 20,
    width: '90%',
    maxWidth: 500,
    maxHeight: screenHeight * 0.75,
    paddingBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#E0E0E0',
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: UI_COLORS.DARK,
  },
  closeButton: {
    padding: 4,
  },
  tabContainer: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    paddingTop: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#E0E0E0',
  },
  tab: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabActive: {
    borderBottomColor: UI_COLORS.PRIMARY,
  },
  tabText: {
    fontSize: 14,
    color: UI_COLORS.DARK,
    opacity: 0.6,
  },
  tabTextActive: {
    color: UI_COLORS.PRIMARY,
    opacity: 1,
    fontWeight: '600',
  },
  content: {
    flexGrow: 1,
    minHeight: 200,
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 40,
    flexGrow: 1,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F5F5F5',
    borderRadius: 12,
    paddingHorizontal: 12,
    marginBottom: 20,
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
  searchLoader: {
    marginLeft: 8,
  },
  resultsContainer: {
    marginTop: 8,
  },
  resultItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F5F5F5',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
  },
  resultAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: UI_COLORS.LIGHT,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  resultInfo: {
    flex: 1,
  },
  resultName: {
    fontSize: 16,
    fontWeight: '600',
    color: UI_COLORS.DARK,
    marginBottom: 4,
  },
  resultEmail: {
    fontSize: 14,
    color: UI_COLORS.DARK,
    opacity: 0.6,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 40,
  },
  emptyIcon: {
    opacity: 0.3,
    marginBottom: 16,
  },
  emptyText: {
    fontSize: 18,
    fontWeight: '600',
    color: UI_COLORS.DARK,
    marginBottom: 8,
  },
  emptySubtext: {
    fontSize: 14,
    color: UI_COLORS.DARK,
    opacity: 0.6,
    textAlign: 'center',
  },
  shareContainer: {
    alignItems: 'center',
    padding: 40,
  },
  shareIcon: {
    marginBottom: 24,
  },
  shareTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: UI_COLORS.DARK,
    marginBottom: 12,
  },
  shareDescription: {
    fontSize: 16,
    color: UI_COLORS.DARK,
    opacity: 0.7,
    textAlign: 'center',
    marginBottom: 32,
    lineHeight: 24,
  },
  shareButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: UI_COLORS.PRIMARY,
    borderRadius: 12,
    paddingVertical: 16,
    paddingHorizontal: 32,
    gap: 8,
  },
  shareButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: 'white',
  },
});

export default AddFriendModal;

