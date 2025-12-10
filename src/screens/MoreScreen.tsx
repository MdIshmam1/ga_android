import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  StatusBar,
  ScrollView,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../App';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { UI_COLORS } from '../utils/constants';
import GradientBackground from '../components/GradientBackground';
import SwipeableScreen from '../components/SwipeableScreen';
import { useAuth } from '../contexts/AuthContext';

type MoreScreenNavigationProp = NativeStackNavigationProp<RootStackParamList>;

const MoreScreen: React.FC = () => {
  const navigation = useNavigation<MoreScreenNavigationProp>();
  const { signOut } = useAuth();

  const handleProfileInformation = () => {
    // TODO: Implement Profile Information
    console.log('Profile Information - to be implemented');
  };

  const handleChangePassword = () => {
    // TODO: Implement Change Password
    console.log('Change Password - to be implemented');
  };

  const handlePrivacySettings = () => {
    // TODO: Implement Privacy Settings
    console.log('Privacy Settings - to be implemented');
  };

  const handleNotifications = () => {
    // TODO: Implement Notifications
    console.log('Notifications - to be implemented');
  };

  const handleLogout = () => {
    Alert.alert(
      'Sign Out',
      'Are you sure you want to sign out?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Sign Out',
          style: 'destructive',
          onPress: async () => {
            try {
              console.log('[MoreScreen] Sign out initiated');
              await signOut();
              console.log('[MoreScreen] Sign out completed');
              
              // Explicitly navigate to Login screen after logout
              navigation.reset({
                index: 0,
                routes: [{ name: 'Login' }],
              });
            } catch (error) {
              console.error('[MoreScreen] Sign out error:', error);
              Alert.alert('Error', 'Failed to sign out. Please try again.');
            }
          },
        },
      ]
    );
  };

  return (
    <GradientBackground>
      <SwipeableScreen currentTab="More">
        <SafeAreaView style={styles.container}>
          <StatusBar barStyle="light-content" backgroundColor={UI_COLORS.PRIMARY} />
          
          <ScrollView style={styles.content} contentContainerStyle={styles.scrollContent}>
            {/* Profile Section */}
            <View style={styles.section}>
              <Text style={styles.sectionHeader}>Profile</Text>
              
              {/* Profile Information */}
              <TouchableOpacity
                style={styles.settingItem}
                onPress={handleProfileInformation}
                activeOpacity={0.7}
              >
                <View style={styles.settingContent}>
                  <View style={styles.settingLeft}>
                    <Ionicons name="person-outline" size={24} color={UI_COLORS.PRIMARY} />
                    <View style={styles.settingTextContainer}>
                      <Text style={styles.settingLabel}>Profile Information</Text>
                      <Text style={styles.settingNote}>Update your username and email</Text>
                    </View>
                  </View>
                  <Ionicons name="chevron-forward" size={20} color="#999" />
                </View>
              </TouchableOpacity>

              {/* Change Password */}
              <TouchableOpacity
                style={styles.settingItem}
                onPress={handleChangePassword}
                activeOpacity={0.7}
              >
                <View style={styles.settingContent}>
                  <View style={styles.settingLeft}>
                    <Ionicons name="lock-closed-outline" size={24} color={UI_COLORS.PRIMARY} />
                    <View style={styles.settingTextContainer}>
                      <Text style={styles.settingLabel}>Change Password</Text>
                      <Text style={styles.settingNote}>Update your password</Text>
                    </View>
                  </View>
                  <Ionicons name="chevron-forward" size={20} color="#999" />
                </View>
              </TouchableOpacity>
            </View>

            {/* Privacy & Security Section */}
            <View style={styles.section}>
              <Text style={styles.sectionHeader}>Privacy & Security</Text>
              
              {/* Privacy Settings */}
              <TouchableOpacity
                style={styles.settingItem}
                onPress={handlePrivacySettings}
                activeOpacity={0.7}
              >
                <View style={styles.settingContent}>
                  <View style={styles.settingLeft}>
                    <Ionicons name="shield-checkmark-outline" size={24} color={UI_COLORS.PRIMARY} />
                    <View style={styles.settingTextContainer}>
                      <Text style={styles.settingLabel}>Privacy Settings</Text>
                      <Text style={styles.settingNote}>
                        Control who can see your workouts and achievements
                      </Text>
                    </View>
                  </View>
                  <Ionicons name="chevron-forward" size={20} color="#999" />
                </View>
              </TouchableOpacity>

              {/* Notifications */}
              <TouchableOpacity
                style={styles.settingItem}
                onPress={handleNotifications}
                activeOpacity={0.7}
              >
                <View style={styles.settingContent}>
                  <View style={styles.settingLeft}>
                    <Ionicons name="notifications-outline" size={24} color={UI_COLORS.PRIMARY} />
                    <View style={styles.settingTextContainer}>
                      <Text style={styles.settingLabel}>Notifications</Text>
                      <Text style={styles.settingNote}>
                        Manage challenge alerts and daily reminders
                      </Text>
                    </View>
                  </View>
                  <Ionicons name="chevron-forward" size={20} color="#999" />
                </View>
              </TouchableOpacity>
            </View>

            {/* Logout Button */}
            <TouchableOpacity
              style={styles.logoutButton}
              onPress={handleLogout}
              activeOpacity={0.7}
            >
              <Ionicons name="log-out-outline" size={24} color={UI_COLORS.DANGER} />
              <View style={styles.logoutTextContainer}>
                <Text style={styles.logoutText}>Logout</Text>
                <Text style={styles.logoutNote}>Sign out of your account</Text>
              </View>
            </TouchableOpacity>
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
    paddingBottom: 40,
  },
  section: {
    marginBottom: 32,
  },
  sectionHeader: {
    fontSize: 18,
    fontWeight: 'bold',
    color: UI_COLORS.DARK,
    marginBottom: 16,
    paddingHorizontal: 4,
  },
  settingItem: {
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
  settingContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  settingLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 12,
  },
  settingTextContainer: {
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
  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'white',
    borderRadius: 12,
    padding: 16,
    marginTop: 20,
    gap: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
    borderWidth: 1,
    borderColor: UI_COLORS.DANGER + '30',
  },
  logoutTextContainer: {
    flex: 1,
  },
  logoutText: {
    fontSize: 16,
    fontWeight: '600',
    color: UI_COLORS.DANGER,
    marginBottom: 4,
  },
  logoutNote: {
    fontSize: 12,
    color: '#666',
    lineHeight: 16,
  },
});

export default MoreScreen;
