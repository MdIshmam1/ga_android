import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  StatusBar,
  TouchableOpacity,
  ScrollView,
  TextInput,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { useNavigation } from '@react-navigation/native';
import { UI_COLORS } from '../utils/constants';
import GradientBackground from '../components/GradientBackground';
import { dailyChallengeService, DailyChallenge } from '../services/DailyChallengeService';

const DailyChallengeScreen: React.FC = () => {
  const navigation = useNavigation();
  const [squatReps, setSquatReps] = useState<string>('');
  const [pushupReps, setPushupReps] = useState<string>('');
  const [squatEnabled, setSquatEnabled] = useState<boolean>(false);
  const [pushupEnabled, setPushupEnabled] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  useEffect(() => {
    loadDailyChallenge();
  }, []);

  const loadDailyChallenge = async () => {
    try {
      setIsLoading(true);
      const challenge = await dailyChallengeService.getDailyChallenge();
      if (challenge) {
        setSquatEnabled(challenge.squatReps !== null);
        setPushupEnabled(challenge.pushupReps !== null);
        setSquatReps(challenge.squatReps !== null ? String(challenge.squatReps) : '');
        setPushupReps(challenge.pushupReps !== null ? String(challenge.pushupReps) : '');
      }
    } catch (error) {
      console.error('[DailyChallengeScreen] Error loading challenge:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSave = async () => {
    try {
      const challenge: DailyChallenge = {
        squatReps: squatEnabled && squatReps ? Number(squatReps) : null,
        pushupReps: pushupEnabled && pushupReps ? Number(pushupReps) : null,
        lastUpdated: Date.now(),
      };

      // If no exercises are enabled, allow saving to clear the challenge
      if (!squatEnabled && !pushupEnabled) {
        await dailyChallengeService.setDailyChallenge(challenge);
        navigation.goBack();
        return;
      }

      // Validate rep counts for enabled exercises
      if (squatEnabled && (!squatReps || isNaN(Number(squatReps)) || Number(squatReps) <= 0)) {
        // Could show an alert here
        return;
      }

      if (pushupEnabled && (!pushupReps || isNaN(Number(pushupReps)) || Number(pushupReps) <= 0)) {
        // Could show an alert here
        return;
      }

      await dailyChallengeService.setDailyChallenge(challenge);
      navigation.goBack();
    } catch (error) {
      console.error('[DailyChallengeScreen] Error saving challenge:', error);
    }
  };

  const updateReps = (exercise: 'squat' | 'pushup', value: string) => {
    const numValue = value === '' ? '' : value.replace(/[^0-9]/g, '');
    if (exercise === 'squat') {
      setSquatReps(numValue);
    } else {
      setPushupReps(numValue);
    }
  };

  const adjustReps = (exercise: 'squat' | 'pushup', delta: number) => {
    if (exercise === 'squat') {
      const current = Number(squatReps) || 0;
      const newValue = Math.max(0, current + delta);
      setSquatReps(String(newValue));
    } else {
      const current = Number(pushupReps) || 0;
      const newValue = Math.max(0, current + delta);
      setPushupReps(String(newValue));
    }
  };

  if (isLoading) {
    return (
      <GradientBackground>
        <SafeAreaView style={styles.container}>
          <StatusBar barStyle="light-content" backgroundColor={UI_COLORS.PRIMARY} />
          <View style={styles.loadingContainer}>
            <Text style={styles.loadingText}>Loading...</Text>
          </View>
        </SafeAreaView>
      </GradientBackground>
    );
  }

  return (
    <GradientBackground>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <SafeAreaView style={styles.container}>
          <StatusBar barStyle="light-content" backgroundColor={UI_COLORS.PRIMARY} />
          
          <View style={styles.header}>
            <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
              <Ionicons name="arrow-back" size={24} color="white" />
            </TouchableOpacity>
            <Text style={styles.headerTitle}>Daily Challenge</Text>
            <View style={styles.placeholder} />
          </View>

          <ScrollView style={styles.content} contentContainerStyle={styles.scrollContent}>
            <View style={styles.infoCard}>
              <Ionicons name="information-circle" size={24} color={UI_COLORS.PRIMARY} />
              <Text style={styles.infoText}>
                This is your minimum daily activity goal. Complete this by midnight to consider the day a win. 
                You can change your goals anytime.
              </Text>
            </View>

            {/* Squat Section */}
            <View style={styles.exerciseSection}>
              <TouchableOpacity
                style={styles.exerciseToggle}
                onPress={() => setSquatEnabled(!squatEnabled)}
                activeOpacity={0.8}
              >
                <View style={styles.exerciseToggleContent}>
                  <View style={styles.exerciseInfo}>
                    <Ionicons 
                      name={squatEnabled ? "checkbox" : "checkbox-outline"} 
                      size={24} 
                      color={squatEnabled ? UI_COLORS.PRIMARY : UI_COLORS.DARK} 
                    />
                    <Text style={styles.exerciseName}>Squats</Text>
                  </View>
                  <Text style={styles.toggleText}>
                    {squatEnabled ? 'Enabled' : 'Tap to enable'}
                  </Text>
                </View>
              </TouchableOpacity>

              {squatEnabled && (
                <View style={styles.repInputSection}>
                  <Text style={styles.repLabel}>Target Reps</Text>
                  <View style={styles.repInputContainer}>
                    <TouchableOpacity
                      style={styles.repButton}
                      onPress={() => adjustReps('squat', -1)}
                      activeOpacity={0.8}
                    >
                      <Ionicons name="remove" size={24} color={UI_COLORS.PRIMARY} />
                    </TouchableOpacity>
                    
                    <TextInput
                      style={styles.repInput}
                      value={squatReps}
                      onChangeText={(text) => updateReps('squat', text)}
                      keyboardType="number-pad"
                      placeholder="0"
                      placeholderTextColor="#999"
                      selectTextOnFocus
                    />
                    
                    <TouchableOpacity
                      style={styles.repButton}
                      onPress={() => adjustReps('squat', 1)}
                      activeOpacity={0.8}
                    >
                      <Ionicons name="add" size={24} color={UI_COLORS.PRIMARY} />
                    </TouchableOpacity>
                  </View>
                </View>
              )}
            </View>

            {/* Push-up Section */}
            <View style={styles.exerciseSection}>
              <TouchableOpacity
                style={styles.exerciseToggle}
                onPress={() => setPushupEnabled(!pushupEnabled)}
                activeOpacity={0.8}
              >
                <View style={styles.exerciseToggleContent}>
                  <View style={styles.exerciseInfo}>
                    <Ionicons 
                      name={pushupEnabled ? "checkbox" : "checkbox-outline"} 
                      size={24} 
                      color={pushupEnabled ? UI_COLORS.PRIMARY : UI_COLORS.DARK} 
                    />
                    <Text style={styles.exerciseName}>Push-ups</Text>
                  </View>
                  <Text style={styles.toggleText}>
                    {pushupEnabled ? 'Enabled' : 'Tap to enable'}
                  </Text>
                </View>
              </TouchableOpacity>

              {pushupEnabled && (
                <View style={styles.repInputSection}>
                  <Text style={styles.repLabel}>Target Reps</Text>
                  <View style={styles.repInputContainer}>
                    <TouchableOpacity
                      style={styles.repButton}
                      onPress={() => adjustReps('pushup', -1)}
                      activeOpacity={0.8}
                    >
                      <Ionicons name="remove" size={24} color={UI_COLORS.PRIMARY} />
                    </TouchableOpacity>
                    
                    <TextInput
                      style={styles.repInput}
                      value={pushupReps}
                      onChangeText={(text) => updateReps('pushup', text)}
                      keyboardType="number-pad"
                      placeholder="0"
                      placeholderTextColor="#999"
                      selectTextOnFocus
                    />
                    
                    <TouchableOpacity
                      style={styles.repButton}
                      onPress={() => adjustReps('pushup', 1)}
                      activeOpacity={0.8}
                    >
                      <Ionicons name="add" size={24} color={UI_COLORS.PRIMARY} />
                    </TouchableOpacity>
                  </View>
                </View>
              )}
            </View>

            {/* Streak Importance Section */}
            <View style={styles.streakSection}>
              <View style={styles.streakHeader}>
                <Ionicons name="flame" size={28} color="#FF6B35" />
                <Text style={styles.streakTitle}>Build Your Winning Streak</Text>
              </View>
              
              <Text style={styles.streakDescription}>
                Daily action strengthens discipline. Starting is the hardest part, once you start - don't stop!
                {'\n\n'}
                Every day you complete your daily challenge, your streak grows. Miss a day, and it resets to zero.
              </Text>
              
              <View style={styles.streakTips}>
                <View style={styles.streakTip}>
                  <Ionicons name="checkmark-circle" size={20} color={UI_COLORS.SUCCESS} />
                  <Text style={styles.streakTipText}>
                    <Text style={styles.bold}>Start small</Text> — Set a goal you can hit even on your worst day
                  </Text>
                </View>
                <View style={styles.streakTip}>
                  <Ionicons name="trending-up" size={20} color={UI_COLORS.PRIMARY} />
                  <Text style={styles.streakTipText}>
                    <Text style={styles.bold}>Increase later</Text> — Once it's a habit, raise your targets
                  </Text>
                </View>
                <View style={styles.streakTip}>
                  <Ionicons name="ban" size={20} color="#FF4444" />
                  <Text style={styles.streakTipText}>
                    <Text style={styles.bold}>No excuses</Text> — Hit this goal every single day, no matter what
                  </Text>
                </View>
              </View>

              <View style={styles.streakMotivation}>
                <Text style={styles.streakMotivationText}>
                  "The chain method works. Don't break the chain."
                </Text>
              </View>
            </View>

            {/* Save Button */}
            <TouchableOpacity
              style={[
                styles.saveButton,
                (!squatEnabled && !pushupEnabled) && styles.saveButtonDisabled,
              ]}
              onPress={handleSave}
              activeOpacity={0.8}
            >
              <Text style={[
                styles.saveButtonText,
                (!squatEnabled && !pushupEnabled) && styles.saveButtonTextDisabled
              ]}>
                Save Daily Challenge
              </Text>
            </TouchableOpacity>
          </ScrollView>
        </SafeAreaView>
      </KeyboardAvoidingView>
    </GradientBackground>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    fontSize: 16,
    color: UI_COLORS.DARK,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 20,
  },
  backButton: {
    padding: 8,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: 'white',
  },
  placeholder: {
    width: 40,
  },
  content: {
    flex: 1,
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 40,
  },
  infoCard: {
    flexDirection: 'row',
    backgroundColor: 'white',
    borderRadius: 12,
    padding: 16,
    marginBottom: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
    gap: 12,
  },
  infoText: {
    flex: 1,
    fontSize: 14,
    color: UI_COLORS.DARK,
    lineHeight: 20,
  },
  exerciseSection: {
    backgroundColor: 'white',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  exerciseToggle: {
    marginBottom: 8,
  },
  exerciseToggleContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  exerciseInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  exerciseName: {
    fontSize: 18,
    fontWeight: '600',
    color: UI_COLORS.DARK,
  },
  toggleText: {
    fontSize: 14,
    color: UI_COLORS.PRIMARY,
    fontWeight: '500',
  },
  repInputSection: {
    marginTop: 16,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: UI_COLORS.LIGHT,
  },
  repLabel: {
    fontSize: 14,
    color: UI_COLORS.DARK,
    marginBottom: 12,
    opacity: 0.7,
  },
  repInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 20,
  },
  repButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: UI_COLORS.LIGHT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  repInput: {
    fontSize: 32,
    fontWeight: 'bold',
    color: UI_COLORS.PRIMARY,
    minWidth: 80,
    textAlign: 'center',
    borderBottomWidth: 2,
    borderBottomColor: UI_COLORS.PRIMARY,
    paddingVertical: 8,
  },
  streakSection: {
    backgroundColor: 'white',
    borderRadius: 12,
    padding: 20,
    marginTop: 8,
    marginBottom: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
    borderLeftWidth: 4,
    borderLeftColor: '#FF6B35',
  },
  streakHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
  },
  streakTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: UI_COLORS.DARK,
  },
  streakDescription: {
    fontSize: 15,
    color: UI_COLORS.DARK,
    lineHeight: 22,
    marginBottom: 16,
  },
  streakTips: {
    gap: 12,
    marginBottom: 16,
  },
  streakTip: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  streakTipText: {
    flex: 1,
    fontSize: 14,
    color: UI_COLORS.DARK,
    lineHeight: 20,
  },
  bold: {
    fontWeight: '700',
  },
  streakMotivation: {
    backgroundColor: '#FFF8F5',
    borderRadius: 8,
    padding: 12,
    borderLeftWidth: 3,
    borderLeftColor: '#FF6B35',
  },
  streakMotivationText: {
    fontSize: 14,
    fontStyle: 'italic',
    color: '#666',
    textAlign: 'center',
  },
  saveButton: {
    backgroundColor: UI_COLORS.PRIMARY,
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    marginTop: 20,
  },
  saveButtonDisabled: {
    backgroundColor: UI_COLORS.LIGHT,
    opacity: 0.5,
  },
  saveButtonText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: 'white',
  },
  saveButtonTextDisabled: {
    color: '#999',
  },
});

export default DailyChallengeScreen;

