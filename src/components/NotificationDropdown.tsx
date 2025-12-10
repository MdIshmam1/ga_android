import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  Modal,
  Dimensions,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { UI_COLORS } from '../utils/constants';
import { Notification } from '../types/supabase';
import { notificationService } from '../services/NotificationService';

const { width: screenWidth, height: screenHeight } = Dimensions.get('window');

interface NotificationDropdownProps {
  visible: boolean;
  notifications: Notification[];
  onClose: () => void;
  onNotificationClick: (notification: Notification) => void;
  onDismiss: (notificationId: string) => void;
}

const NotificationDropdown: React.FC<NotificationDropdownProps> = ({
  visible,
  notifications,
  onClose,
  onNotificationClick,
  onDismiss,
}) => {
  const getNotificationIcon = (type: Notification['type']): { name: string; color: string } => {
    switch (type) {
      case 'daily_challenge_setup':
        return { name: 'trophy-outline', color: UI_COLORS.PRIMARY };
      case 'friend_challenge':
        return { name: 'mail-outline', color: UI_COLORS.PRIMARY };
      case 'group_added':
        return { name: 'people-outline', color: UI_COLORS.PRIMARY };
      case 'friend_request_accepted':
        return { name: 'person-add-outline', color: UI_COLORS.PRIMARY };
      case 'challenge_completed':
        return { name: 'checkmark-circle', color: UI_COLORS.SUCCESS };
      case 'opponent_progress':
        return { name: 'flame-outline', color: '#FF6B00' };
      case 'group_challenge_created':
        return { name: 'people-circle-outline', color: UI_COLORS.PRIMARY };
      case 'challenge_deadline':
        return { name: 'time-outline', color: UI_COLORS.WARNING };
      case 'daily_reminder':
        return { name: 'alarm-outline', color: UI_COLORS.PRIMARY };
      // New achievement-related notification types
      case 'new_personal_record':
        return { name: 'trophy', color: '#FFD700' }; // Gold
      case 'new_streak_record':
        return { name: 'flame', color: '#FF6B00' }; // Orange
      case 'social_challenge_win':
        return { name: 'medal', color: '#FFD700' }; // Gold
      case 'workout_complete':
        return { name: 'checkmark-circle', color: UI_COLORS.SUCCESS }; // Green
      case 'weekly_summary':
        return { name: 'bar-chart-outline', color: '#3B82F6' }; // Blue
      case 'streak_warning':
        return { name: 'warning', color: UI_COLORS.WARNING }; // Orange/Yellow
      default:
        return { name: 'notifications-outline', color: UI_COLORS.PRIMARY };
    }
  };

  const formatTime = (dateString: string): string => {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString();
  };

  const handleNotificationPress = async (notification: Notification) => {
    // Mark as read
    if (!notification.read) {
      await notificationService.markAsRead(notification.id);
    }
    // Navigate and close
    onNotificationClick(notification);
    onClose();
  };

  const handleDismiss = async (notificationId: string, e: any) => {
    e.stopPropagation();
    await notificationService.dismissNotification(notificationId);
    onDismiss(notificationId);
  };

  const renderNotification = ({ item }: { item: Notification }) => {
    const iconInfo = getNotificationIcon(item.type);
    const isUnread = !item.read;

    return (
      <TouchableOpacity
        style={[styles.notificationItem, isUnread && styles.unreadNotification]}
        onPress={() => handleNotificationPress(item)}
        activeOpacity={0.7}
      >
        <View style={styles.notificationContent}>
          <View style={styles.iconContainer}>
            <Ionicons name={iconInfo.name} size={24} color={iconInfo.color} />
          </View>
          <View style={styles.textContainer}>
            <Text style={[styles.title, isUnread && styles.unreadTitle]} numberOfLines={1}>
              {item.title}
            </Text>
            <Text style={styles.message} numberOfLines={2}>
              {item.message}
            </Text>
            <Text style={styles.time}>{formatTime(item.created_at)}</Text>
          </View>
        </View>
        <TouchableOpacity
          style={styles.dismissButton}
          onPress={(e) => handleDismiss(item.id, e)}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Ionicons name="close" size={18} color={UI_COLORS.DARK} />
        </TouchableOpacity>
      </TouchableOpacity>
    );
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <TouchableOpacity
        style={styles.overlay}
        activeOpacity={1}
        onPress={onClose}
      >
        <View style={styles.dropdown} onStartShouldSetResponder={() => true}>
          <View style={styles.header}>
            <Text style={styles.headerTitle}>Notifications</Text>
            <TouchableOpacity onPress={onClose} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
              <Ionicons name="close" size={24} color={UI_COLORS.DARK} />
            </TouchableOpacity>
          </View>
          <View style={styles.contentContainer}>
            {notifications.length === 0 ? (
              <View style={styles.emptyState}>
                <Ionicons name="notifications-off-outline" size={48} color={UI_COLORS.DARK} style={styles.emptyIcon} />
                <Text style={styles.emptyText}>No notifications</Text>
              </View>
            ) : (
              <FlatList
                data={notifications}
                renderItem={renderNotification}
                keyExtractor={(item) => item.id}
                style={styles.list}
                contentContainerStyle={styles.listContent}
              />
            )}
          </View>
        </View>
      </TouchableOpacity>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-start',
    alignItems: 'flex-end',
    paddingTop: 60,
    paddingRight: 16,
  },
  dropdown: {
    width: screenWidth * 0.85,
    maxHeight: screenHeight * 0.7,
    minHeight: 200,
    backgroundColor: 'white',
    borderRadius: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E5E5',
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: UI_COLORS.DARK,
  },
  contentContainer: {
    flex: 1,
    minHeight: 100,
  },
  list: {
    flex: 1,
  },
  listContent: {
    paddingVertical: 8,
  },
  notificationItem: {
    flexDirection: 'row',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#F5F5F5',
    backgroundColor: 'white',
  },
  unreadNotification: {
    backgroundColor: '#F0F7FF',
  },
  notificationContent: {
    flex: 1,
    flexDirection: 'row',
  },
  iconContainer: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: `${UI_COLORS.PRIMARY}15`,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  textContainer: {
    flex: 1,
  },
  title: {
    fontSize: 16,
    fontWeight: '600',
    color: UI_COLORS.DARK,
    marginBottom: 4,
  },
  unreadTitle: {
    fontWeight: '700',
  },
  message: {
    fontSize: 14,
    color: UI_COLORS.DARK,
    opacity: 0.7,
    marginBottom: 4,
  },
  time: {
    fontSize: 12,
    color: UI_COLORS.DARK,
    opacity: 0.5,
  },
  dismissButton: {
    width: 32,
    height: 32,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 8,
  },
  emptyState: {
    padding: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyIcon: {
    marginBottom: 16,
    opacity: 0.5,
  },
  emptyText: {
    fontSize: 16,
    color: UI_COLORS.DARK,
    opacity: 0.5,
  },
});

export default NotificationDropdown;

