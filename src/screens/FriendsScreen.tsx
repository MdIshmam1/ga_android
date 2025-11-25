import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  StatusBar,
  ScrollView,
  TextInput,
  TouchableOpacity,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { UI_COLORS } from '../utils/constants';
import GradientBackground from '../components/GradientBackground';
import SwipeableScreen from '../components/SwipeableScreen';

interface Friend {
  id: string;
  name: string;
  isOnline: boolean;
  streak: number;
}

interface Group {
  id: string;
  name: string;
  memberCount: number;
}

const FriendsScreen: React.FC = () => {
  const navigation = useNavigation();
  const [searchQuery, setSearchQuery] = useState('');

  // Sample friends
  const [friends] = useState<Friend[]>([
    { id: '1', name: 'Alex Johnson', isOnline: true, streak: 7 },
    { id: '2', name: 'Sarah Chen', isOnline: true, streak: 12 },
    { id: '3', name: 'Mike Rodriguez', isOnline: false, streak: 5 },
  ]);

  // Sample groups
  const [groups] = useState<Group[]>([
    { id: '1', name: 'Fitness Squad', memberCount: 8 },
  ]);

  const filteredFriends = friends.filter(friend =>
    friend.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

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
              placeholder="Search friends..."
              placeholderTextColor="#999"
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
          </View>

          {/* Action Buttons */}
          <View style={styles.actionButtons}>
            <TouchableOpacity
              style={styles.actionButton}
              onPress={() => {
                // TODO: Implement Add Friend
                console.log('Add Friend - to be implemented');
              }}
              activeOpacity={0.8}
            >
              <Ionicons name="person-add-outline" size={20} color={UI_COLORS.PRIMARY} />
              <Text style={styles.actionButtonText}>Add Friend</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.actionButton}
              onPress={() => {
                // TODO: Implement Create Group
                console.log('Create Group - to be implemented');
              }}
              activeOpacity={0.8}
            >
              <Ionicons name="people-outline" size={20} color={UI_COLORS.SECONDARY} />
              <Text style={[styles.actionButtonText, { color: UI_COLORS.SECONDARY }]}>
                Create Group
              </Text>
            </TouchableOpacity>
          </View>

          {/* Friends List */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Friends ({filteredFriends.length})</Text>
            {filteredFriends.map((friend) => (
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
            ))}
          </View>

          {/* Groups List */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Groups ({groups.length})</Text>
            {groups.map((group) => (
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
            ))}
          </View>
        </ScrollView>
        </SafeAreaView>
      </SwipeableScreen>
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
});

export default FriendsScreen;
