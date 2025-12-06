import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  StatusBar,
  TouchableOpacity,
  TextInput,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Alert,
} from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { UI_COLORS } from '../utils/constants';
import GradientBackground from '../components/GradientBackground';
import { authService } from '../services/AuthService';
import { useAuth } from '../contexts/AuthContext';

const ProfileInformationScreen: React.FC = () => {
  const navigation = useNavigation();
  const route = useRoute();
  const { user, refreshUser } = useAuth();
  const [editUsername, setEditUsername] = useState<string>('');
  const [editEmail, setEditEmail] = useState<string>('');

  useEffect(() => {
    // Load current username and email
    const authUser = user;
    const currentUser = authService.getCurrentUser();
    
    const username = authUser?.username || currentUser?.username || '';
    const email = authUser?.email || currentUser?.email || '';
    
    setEditUsername(username);
    setEditEmail(email);
  }, [user]);

  const handleSave = async () => {
    try {
      const updates: { username?: string; email?: string } = {};
      let hasChanges = false;

      // Check if username changed
      const currentUser = authService.getCurrentUser();
      const authUser = user;
      const currentUsername = authUser?.username || currentUser?.username || '';
      const currentEmail = authUser?.email || currentUser?.email || '';

      if (editUsername.trim() !== currentUsername) {
        updates.username = editUsername.trim();
        hasChanges = true;
      }

      // Check if email changed
      if (editEmail.trim() !== currentEmail) {
        updates.email = editEmail.trim();
        hasChanges = true;
      }

      if (!hasChanges) {
        navigation.goBack();
        return;
      }

      // Update username if changed
      if (updates.username) {
        const usernameResult = await authService.updateUsername(updates.username);
        if (!usernameResult.success) {
          Alert.alert('Error', usernameResult.error || 'Failed to update username');
          return;
        }
      }

      // Update email if changed
      if (updates.email) {
        const emailResult = await authService.updateEmail(updates.email);
        if (!emailResult.success) {
          Alert.alert('Error', emailResult.error || 'Failed to update email');
          return;
        }
      }

      // Refresh user data in AuthContext to update UI
      await refreshUser();

      Alert.alert('Success', 'Profile information updated successfully', [
        { text: 'OK', onPress: () => navigation.goBack() },
      ]);
    } catch (error) {
      console.error('[ProfileInformationScreen] Error saving:', error);
      Alert.alert('Error', 'Failed to update profile information');
    }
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

        <KeyboardAvoidingView
          style={styles.content}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 20}
        >
          <ScrollView
            style={styles.scrollView}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            {/* Username Section */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Username</Text>
              <TextInput
                style={styles.input}
                value={editUsername}
                onChangeText={setEditUsername}
                placeholder="Enter username"
                placeholderTextColor="#999"
                autoCapitalize="none"
                autoCorrect={false}
              />
              <Text style={styles.hint}>
                3-20 characters, letters, numbers, and underscores only
              </Text>
            </View>

            {/* Email Section */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Email</Text>
              <TextInput
                style={styles.input}
                value={editEmail}
                onChangeText={setEditEmail}
                placeholder="Enter email"
                placeholderTextColor="#999"
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
              />
            </View>

            {/* Save Button */}
            <TouchableOpacity
              style={styles.saveButton}
              onPress={handleSave}
              activeOpacity={0.7}
            >
              <Text style={styles.saveButtonText}>Save Changes</Text>
            </TouchableOpacity>
          </ScrollView>
        </KeyboardAvoidingView>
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
  content: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 40,
  },
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: UI_COLORS.DARK,
    marginBottom: 8,
  },
  input: {
    backgroundColor: 'white',
    borderRadius: 12,
    padding: 16,
    fontSize: 16,
    color: UI_COLORS.DARK,
    borderWidth: 1,
    borderColor: '#E0E0E0',
  },
  hint: {
    fontSize: 12,
    color: '#666',
    marginTop: 4,
    fontStyle: 'italic',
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

export default ProfileInformationScreen;

