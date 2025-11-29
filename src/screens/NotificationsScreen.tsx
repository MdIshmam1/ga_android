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
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../App';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { UI_COLORS } from '../utils/constants';
import GradientBackground from '../components/GradientBackground';

type NotificationsScreenNavigationProp = NativeStackNavigationProp<RootStackParamList>;

const NotificationsScreen: React.FC = () => {
  const navigation = useNavigation<NotificationsScreenNavigationProp>();
  const [notificationSettings, setNotificationSettings] = useState({
    challenges: true,
    reminders: true,
    achievements: true,
    workoutComplete: true,
    weeklySummary: false,
    friendActivity: true,
  });

  useEffect(() => {
    // TODO: Load saved notification settings from backend/AsyncStorage
  }, []);

  const handleSave = async () => {
    try {
      // TODO: Save notification settings to backend/AsyncStorage
      console.log('Notification settings saved:', notificationSettings);
      Alert.alert('Success', 'Notification settings saved', [
        { text: 'OK', onPress: () => navigation.goBack() },
      ]);
    } catch (error) {
      console.error('[NotificationsScreen] Error saving notifications:', error);
      Alert.alert('Error', 'Failed to save notification settings');
    }
  };

  const toggleNotification = (key: keyof typeof notificationSettings) => {
    setNotificationSettings(prev => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  return (
    <GradientBackground>
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="dark-content" />
        
        <View style={styles.header}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
            <Ionicons name="arrow-back" size={24} color={UI_COLORS.DARK} />
          </TouchableOpacity>
        </View>

        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {/* Challenge Notifications */}
          <View style={styles.settingItem}>
            <View style={styles.settingLeft}>
              <Ionicons name="trophy-outline" size={24} color={UI_COLORS.PRIMARY} />
              <View style={styles.settingText}>
                <Text style={styles.settingLabel}>Challenges</Text>
                <Text style={styles.settingNote}>
                  Get notified about new challenges and updates
                </Text>
              </View>
            </View>
            <Switch
              value={notificationSettings.challenges}
              onValueChange={() => toggleNotification('challenges')}
              trackColor={{ false: '#ccc', true: UI_COLORS.PRIMARY }}
              thumbColor="#fff"
            />
          </View>

          {/* Reminders */}
          <View style={styles.settingItem}>
            <View style={styles.settingLeft}>
              <Ionicons name="time-outline" size={24} color={UI_COLORS.PRIMARY} />
              <View style={styles.settingText}>
                <Text style={styles.settingLabel}>Reminders</Text>
                <Text style={styles.settingNote}>
                  Daily workout reminders
                </Text>
              </View>
            </View>
            <Switch
              value={notificationSettings.reminders}
              onValueChange={() => toggleNotification('reminders')}
              trackColor={{ false: '#ccc', true: UI_COLORS.PRIMARY }}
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
                  Notifications when you unlock achievements
                </Text>
              </View>
            </View>
            <Switch
              value={notificationSettings.achievements}
              onValueChange={() => toggleNotification('achievements')}
              trackColor={{ false: '#ccc', true: UI_COLORS.PRIMARY }}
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
              value={notificationSettings.workoutComplete}
              onValueChange={() => toggleNotification('workoutComplete')}
              trackColor={{ false: '#ccc', true: UI_COLORS.PRIMARY }}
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
                  Weekly progress and statistics
                </Text>
              </View>
            </View>
            <Switch
              value={notificationSettings.weeklySummary}
              onValueChange={() => toggleNotification('weeklySummary')}
              trackColor={{ false: '#ccc', true: UI_COLORS.PRIMARY }}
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
                  Updates from your friends
                </Text>
              </View>
            </View>
            <Switch
              value={notificationSettings.friendActivity}
              onValueChange={() => toggleNotification('friendActivity')}
              trackColor={{ false: '#ccc', true: UI_COLORS.PRIMARY }}
              thumbColor="#fff"
            />
          </View>

          {/* Save Button */}
          <TouchableOpacity
            style={styles.saveButton}
            onPress={handleSave}
            activeOpacity={0.7}
          >
            <Text style={styles.saveButtonText}>Save Settings</Text>
          </TouchableOpacity>
        </ScrollView>
      </SafeAreaView>
    </GradientBackground>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  backButton: {
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 40,
  },
  settingItem: {
    backgroundColor: 'white',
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
    color: '#666',
    lineHeight: 16,
  },
  saveButton: {
    backgroundColor: UI_COLORS.PRIMARY,
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    marginTop: 20,
  },
  saveButtonText: {
    fontSize: 18,
    fontWeight: '600',
    color: 'white',
  },
});

export default NotificationsScreen;

