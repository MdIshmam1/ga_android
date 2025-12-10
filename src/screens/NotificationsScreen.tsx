import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  StatusBar,
  TouchableOpacity,
  ScrollView,
  Switch,
  Alert,
  Modal,
  FlatList,
  ActivityIndicator,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../App';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { UI_COLORS } from '../utils/constants';
import GradientBackground from '../components/GradientBackground';
import { notificationPreferencesService } from '../services/NotificationPreferencesService';
import { pushNotificationService } from '../services/PushNotificationService';
import { NotificationPreferences } from '../types/supabase';

type NotificationsScreenNavigationProp = NativeStackNavigationProp<RootStackParamList>;

// Pre-computed colors
const CARD_BACKGROUND = 'white';
const DISABLED_COLOR = '#ccc';
const TEXT_COLOR_SECONDARY = '#666';
const OVERLAY_BACKGROUND = 'rgba(0, 0, 0, 0.5)';
const TIME_PICKER_BACKGROUND = '#f8f9fa';

// Generate time options for picker
const generateTimeOptions = () => {
  const options: { label: string; value: string }[] = [];
  for (let hour = 0; hour < 24; hour++) {
    for (let minute = 0; minute < 60; minute += 30) {
      const hourStr = hour.toString().padStart(2, '0');
      const minuteStr = minute.toString().padStart(2, '0');
      const value = `${hourStr}:${minuteStr}:00`;
      
      // Format for display (12-hour)
      const displayHour = hour === 0 ? 12 : hour > 12 ? hour - 12 : hour;
      const amPm = hour < 12 ? 'AM' : 'PM';
      const label = `${displayHour}:${minuteStr} ${amPm}`;
      
      options.push({ label, value });
    }
  }
  return options;
};

const TIME_OPTIONS = generateTimeOptions();

const NotificationsScreen: React.FC = () => {
  const navigation = useNavigation<NotificationsScreenNavigationProp>();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [preferences, setPreferences] = useState<NotificationPreferences | null>(null);
  
  // Time picker modal state
  const [showTimePicker, setShowTimePicker] = useState(false);
  const [timePickerType, setTimePickerType] = useState<'morning' | 'evening'>('morning');

  useEffect(() => {
    loadPreferences();
  }, []);

  const loadPreferences = async () => {
    setLoading(true);
    try {
      await notificationPreferencesService.initialize();
      const prefs = await notificationPreferencesService.getPreferences();
      setPreferences(prefs);
    } catch (error) {
      console.error('[NotificationsScreen] Error loading preferences:', error);
      Alert.alert('Error', 'Failed to load notification settings');
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    if (!preferences) return;

    setSaving(true);
    try {
      const result = await notificationPreferencesService.savePreferences({
        challenges_enabled: preferences.challenges_enabled,
        reminders_enabled: preferences.reminders_enabled,
        achievements_enabled: preferences.achievements_enabled,
        workout_complete_enabled: preferences.workout_complete_enabled,
        weekly_summary_enabled: preferences.weekly_summary_enabled,
        friend_activity_enabled: preferences.friend_activity_enabled,
        morning_reminder_enabled: preferences.morning_reminder_enabled,
        morning_reminder_time: preferences.morning_reminder_time,
        evening_reminder_enabled: preferences.evening_reminder_enabled,
        evening_reminder_time: preferences.evening_reminder_time,
        push_enabled: preferences.push_enabled,
      });

      if (result.success) {
        // Reschedule reminders with new times
        if (preferences.push_enabled && preferences.reminders_enabled) {
          await pushNotificationService.scheduleDailyReminders();
        } else {
          await pushNotificationService.cancelScheduledReminders();
        }

        Alert.alert('Success', 'Notification settings saved', [
          { text: 'OK', onPress: () => navigation.goBack() },
        ]);
      } else {
        throw new Error(result.error || 'Failed to save');
      }
    } catch (error: any) {
      console.error('[NotificationsScreen] Error saving notifications:', error);
      Alert.alert('Error', 'Failed to save notification settings');
    } finally {
      setSaving(false);
    }
  };

  const toggleSetting = (key: keyof NotificationPreferences) => {
    if (!preferences) return;
    setPreferences(prev => prev ? {
      ...prev,
      [key]: !prev[key],
    } : null);
  };

  const openTimePicker = (type: 'morning' | 'evening') => {
    setTimePickerType(type);
    setShowTimePicker(true);
  };

  const selectTime = (time: string) => {
    if (!preferences) return;
    
    const key = timePickerType === 'morning' ? 'morning_reminder_time' : 'evening_reminder_time';
    setPreferences(prev => prev ? {
      ...prev,
      [key]: time,
    } : null);
    setShowTimePicker(false);
  };

  const formatTime = (time: string) => {
    const option = TIME_OPTIONS.find(opt => opt.value === time);
    return option?.label || time;
  };

  const handleEnablePush = async () => {
    if (!preferences?.push_enabled) {
      // Enabling push - need to register device
      const result = await pushNotificationService.registerDevice();
      if (!result.success) {
        Alert.alert(
          'Permission Required',
          'Please enable notifications in your device settings to receive push notifications.',
          [{ text: 'OK' }]
        );
        return;
      }
    }
    toggleSetting('push_enabled');
  };

  if (loading) {
    return (
      <GradientBackground>
        <SafeAreaView style={styles.container}>
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={UI_COLORS.PRIMARY} />
          </View>
        </SafeAreaView>
      </GradientBackground>
    );
  }

  return (
    <GradientBackground>
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="dark-content" />
        
        <View style={styles.header}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
            <Ionicons name="arrow-back" size={24} color={UI_COLORS.DARK} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Notifications</Text>
          <View style={styles.backButton} />
        </View>

        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {/* Push Notifications Master Toggle */}
          <View style={styles.settingItem}>
            <View style={styles.settingLeft}>
              <Ionicons name="notifications-outline" size={24} color={UI_COLORS.PRIMARY} />
              <View style={styles.settingText}>
                <Text style={styles.settingLabel}>Push Notifications</Text>
                <Text style={styles.settingNote}>
                  Enable push notifications to your device
                </Text>
              </View>
            </View>
            <Switch
              value={preferences?.push_enabled || false}
              onValueChange={handleEnablePush}
              trackColor={{ false: DISABLED_COLOR, true: UI_COLORS.PRIMARY }}
              thumbColor="#fff"
            />
          </View>

          {/* Section: Reminder Times */}
          <Text style={styles.sectionTitle}>Daily Reminders</Text>

          {/* Reminders Toggle */}
          <View style={styles.settingItem}>
            <View style={styles.settingLeft}>
              <Ionicons name="time-outline" size={24} color={UI_COLORS.PRIMARY} />
              <View style={styles.settingText}>
                <Text style={styles.settingLabel}>Daily Reminders</Text>
                <Text style={styles.settingNote}>
                  Get reminded to workout
                </Text>
              </View>
            </View>
            <Switch
              value={preferences?.reminders_enabled || false}
              onValueChange={() => toggleSetting('reminders_enabled')}
              trackColor={{ false: DISABLED_COLOR, true: UI_COLORS.PRIMARY }}
              thumbColor="#fff"
            />
          </View>

          {/* Morning Reminder */}
          {preferences?.reminders_enabled && (
            <View style={styles.reminderTimeContainer}>
              <View style={styles.reminderTimeRow}>
                <View style={styles.reminderTimeLeft}>
                  <Ionicons name="sunny-outline" size={20} color={UI_COLORS.PRIMARY} />
                  <Text style={styles.reminderTimeLabel}>Morning</Text>
                </View>
                <View style={styles.reminderTimeRight}>
                  <Switch
                    value={preferences?.morning_reminder_enabled || false}
                    onValueChange={() => toggleSetting('morning_reminder_enabled')}
                    trackColor={{ false: DISABLED_COLOR, true: UI_COLORS.PRIMARY }}
                    thumbColor="#fff"
                  />
                  <TouchableOpacity
                    style={[
                      styles.timeButton,
                      !preferences?.morning_reminder_enabled && styles.timeButtonDisabled
                    ]}
                    onPress={() => openTimePicker('morning')}
                    disabled={!preferences?.morning_reminder_enabled}
                  >
                    <Text style={[
                      styles.timeButtonText,
                      !preferences?.morning_reminder_enabled && styles.timeButtonTextDisabled
                    ]}>
                      {formatTime(preferences?.morning_reminder_time || '10:00:00')}
                    </Text>
                    <Ionicons name="chevron-down" size={16} color={preferences?.morning_reminder_enabled ? UI_COLORS.PRIMARY : DISABLED_COLOR} />
                  </TouchableOpacity>
                </View>
              </View>

              {/* Evening Reminder */}
              <View style={styles.reminderTimeRow}>
                <View style={styles.reminderTimeLeft}>
                  <Ionicons name="moon-outline" size={20} color={UI_COLORS.PRIMARY} />
                  <Text style={styles.reminderTimeLabel}>Evening</Text>
                </View>
                <View style={styles.reminderTimeRight}>
                  <Switch
                    value={preferences?.evening_reminder_enabled || false}
                    onValueChange={() => toggleSetting('evening_reminder_enabled')}
                    trackColor={{ false: DISABLED_COLOR, true: UI_COLORS.PRIMARY }}
                    thumbColor="#fff"
                  />
                  <TouchableOpacity
                    style={[
                      styles.timeButton,
                      !preferences?.evening_reminder_enabled && styles.timeButtonDisabled
                    ]}
                    onPress={() => openTimePicker('evening')}
                    disabled={!preferences?.evening_reminder_enabled}
                  >
                    <Text style={[
                      styles.timeButtonText,
                      !preferences?.evening_reminder_enabled && styles.timeButtonTextDisabled
                    ]}>
                      {formatTime(preferences?.evening_reminder_time || '19:00:00')}
                    </Text>
                    <Ionicons name="chevron-down" size={16} color={preferences?.evening_reminder_enabled ? UI_COLORS.PRIMARY : DISABLED_COLOR} />
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          )}

          {/* Section: Notification Categories */}
          <Text style={styles.sectionTitle}>Notification Categories</Text>

          {/* Challenge Notifications */}
          <View style={styles.settingItem}>
            <View style={styles.settingLeft}>
              <Ionicons name="trophy-outline" size={24} color={UI_COLORS.PRIMARY} />
              <View style={styles.settingText}>
                <Text style={styles.settingLabel}>Challenges</Text>
                <Text style={styles.settingNote}>
                  Challenge invites, updates, and results
                </Text>
              </View>
            </View>
            <Switch
              value={preferences?.challenges_enabled || false}
              onValueChange={() => toggleSetting('challenges_enabled')}
              trackColor={{ false: DISABLED_COLOR, true: UI_COLORS.PRIMARY }}
              thumbColor="#fff"
            />
          </View>

          {/* Achievements */}
          <View style={styles.settingItem}>
            <View style={styles.settingLeft}>
              <Ionicons name="star-outline" size={24} color={UI_COLORS.PRIMARY} />
              <View style={styles.settingText}>
                <Text style={styles.settingLabel}>Achievements</Text>
                <Text style={styles.settingNote}>
                  Personal records and achievements
                </Text>
              </View>
            </View>
            <Switch
              value={preferences?.achievements_enabled || false}
              onValueChange={() => toggleSetting('achievements_enabled')}
              trackColor={{ false: DISABLED_COLOR, true: UI_COLORS.PRIMARY }}
              thumbColor="#fff"
            />
          </View>

          {/* Workout Complete */}
          <View style={styles.settingItem}>
            <View style={styles.settingLeft}>
              <Ionicons name="checkmark-circle-outline" size={24} color={UI_COLORS.PRIMARY} />
              <View style={styles.settingText}>
                <Text style={styles.settingLabel}>Workout Complete</Text>
                <Text style={styles.settingNote}>
                  Summary after completing workouts
                </Text>
              </View>
            </View>
            <Switch
              value={preferences?.workout_complete_enabled || false}
              onValueChange={() => toggleSetting('workout_complete_enabled')}
              trackColor={{ false: DISABLED_COLOR, true: UI_COLORS.PRIMARY }}
              thumbColor="#fff"
            />
          </View>

          {/* Weekly Summary */}
          <View style={styles.settingItem}>
            <View style={styles.settingLeft}>
              <Ionicons name="calendar-outline" size={24} color={UI_COLORS.PRIMARY} />
              <View style={styles.settingText}>
                <Text style={styles.settingLabel}>Weekly Summary</Text>
                <Text style={styles.settingNote}>
                  Weekly progress digest (Sundays)
                </Text>
              </View>
            </View>
            <Switch
              value={preferences?.weekly_summary_enabled || false}
              onValueChange={() => toggleSetting('weekly_summary_enabled')}
              trackColor={{ false: DISABLED_COLOR, true: UI_COLORS.PRIMARY }}
              thumbColor="#fff"
            />
          </View>

          {/* Friend Activity */}
          <View style={styles.settingItem}>
            <View style={styles.settingLeft}>
              <Ionicons name="people-outline" size={24} color={UI_COLORS.PRIMARY} />
              <View style={styles.settingText}>
                <Text style={styles.settingLabel}>Friend Activity</Text>
                <Text style={styles.settingNote}>
                  Friend requests and group invites
                </Text>
              </View>
            </View>
            <Switch
              value={preferences?.friend_activity_enabled || false}
              onValueChange={() => toggleSetting('friend_activity_enabled')}
              trackColor={{ false: DISABLED_COLOR, true: UI_COLORS.PRIMARY }}
              thumbColor="#fff"
            />
          </View>

          {/* Save Button */}
          <TouchableOpacity
            style={[styles.saveButton, saving && styles.saveButtonDisabled]}
            onPress={handleSave}
            activeOpacity={0.7}
            disabled={saving}
          >
            {saving ? (
              <ActivityIndicator color="white" />
            ) : (
              <Text style={styles.saveButtonText}>Save Settings</Text>
            )}
          </TouchableOpacity>
        </ScrollView>

        {/* Time Picker Modal */}
        <Modal
          visible={showTimePicker}
          transparent
          animationType="fade"
          onRequestClose={() => setShowTimePicker(false)}
        >
          <View style={styles.modalOverlay}>
            <View style={styles.timePickerModal}>
              <View style={styles.timePickerHeader}>
                <Text style={styles.timePickerTitle}>
                  {timePickerType === 'morning' ? 'Morning Reminder' : 'Evening Reminder'}
                </Text>
                <TouchableOpacity onPress={() => setShowTimePicker(false)}>
                  <Ionicons name="close" size={24} color={UI_COLORS.DARK} />
                </TouchableOpacity>
              </View>
              <FlatList
                data={TIME_OPTIONS}
                keyExtractor={(item) => item.value}
                renderItem={({ item }) => {
                  const currentTime = timePickerType === 'morning' 
                    ? preferences?.morning_reminder_time 
                    : preferences?.evening_reminder_time;
                  const isSelected = item.value === currentTime;
                  
                  return (
                    <TouchableOpacity
                      style={[styles.timeOption, isSelected && styles.timeOptionSelected]}
                      onPress={() => selectTime(item.value)}
                    >
                      <Text style={[styles.timeOptionText, isSelected && styles.timeOptionTextSelected]}>
                        {item.label}
                      </Text>
                      {isSelected && (
                        <Ionicons name="checkmark" size={20} color={UI_COLORS.PRIMARY} />
                      )}
                    </TouchableOpacity>
                  );
                }}
                style={styles.timePickerList}
              />
            </View>
          </View>
        </Modal>
      </SafeAreaView>
    </GradientBackground>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  backButton: {
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: UI_COLORS.DARK,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 40,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: TEXT_COLOR_SECONDARY,
    marginTop: 20,
    marginBottom: 12,
    marginLeft: 4,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  settingItem: {
    backgroundColor: CARD_BACKGROUND,
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  settingLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 12,
  },
  settingText: {
    flex: 1,
  },
  settingLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: UI_COLORS.DARK,
    marginBottom: 4,
  },
  settingNote: {
    fontSize: 12,
    color: TEXT_COLOR_SECONDARY,
    lineHeight: 16,
  },
  reminderTimeContainer: {
    backgroundColor: CARD_BACKGROUND,
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  reminderTimeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
  },
  reminderTimeLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  reminderTimeLabel: {
    fontSize: 15,
    color: UI_COLORS.DARK,
    fontWeight: '500',
  },
  reminderTimeRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  timeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: TIME_PICKER_BACKGROUND,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    gap: 4,
  },
  timeButtonDisabled: {
    opacity: 0.5,
  },
  timeButtonText: {
    fontSize: 14,
    color: UI_COLORS.PRIMARY,
    fontWeight: '500',
  },
  timeButtonTextDisabled: {
    color: DISABLED_COLOR,
  },
  saveButton: {
    backgroundColor: UI_COLORS.PRIMARY,
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    marginTop: 20,
  },
  saveButtonDisabled: {
    opacity: 0.7,
  },
  saveButtonText: {
    fontSize: 18,
    fontWeight: '600',
    color: 'white',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: OVERLAY_BACKGROUND,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  timePickerModal: {
    backgroundColor: CARD_BACKGROUND,
    borderRadius: 16,
    width: '100%',
    maxHeight: '70%',
    overflow: 'hidden',
  },
  timePickerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  timePickerTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: UI_COLORS.DARK,
  },
  timePickerList: {
    maxHeight: 400,
  },
  timeOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  timeOptionSelected: {
    backgroundColor: `${UI_COLORS.PRIMARY}10`,
  },
  timeOptionText: {
    fontSize: 16,
    color: UI_COLORS.DARK,
  },
  timeOptionTextSelected: {
    color: UI_COLORS.PRIMARY,
    fontWeight: '600',
  },
});

export default NotificationsScreen;
