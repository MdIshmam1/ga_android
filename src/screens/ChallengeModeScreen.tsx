import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  StatusBar,
  TouchableOpacity,
  Modal,
  ScrollView,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { useNavigation } from '@react-navigation/native';
import { UI_COLORS } from '../utils/constants';
import GradientBackground from '../components/GradientBackground';
import DatePicker from '../components/DatePicker';
import { socialService } from '../services/SocialService';
import { supabase } from '../services/supabase';
import { Alert } from 'react-native';
import { useAuth } from '../contexts/AuthContext';

type ChallengeMode = 'coop' | 'vs' | null;

const ChallengeModeScreen: React.FC = () => {
  const navigation = useNavigation();
  const [selectedMode, setSelectedMode] = useState<ChallengeMode>(null);

  const handleModeSelect = (mode: 'coop' | 'vs') => {
    setSelectedMode(mode);
  };

  const handleBack = () => {
    if (selectedMode) {
      setSelectedMode(null);
    } else {
      navigation.goBack();
    }
  };

  return (
    <GradientBackground>
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="light-content" backgroundColor={UI_COLORS.PRIMARY} />
        
        <View style={styles.header}>
          <TouchableOpacity onPress={handleBack} style={styles.backButton}>
            <Ionicons name="arrow-back" size={24} color="white" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Challenge a Friend</Text>
          <View style={styles.placeholder} />
        </View>

        {!selectedMode ? (
          <View style={styles.content}>
            <Text style={styles.subtitle}>Choose a challenge mode</Text>
            
            <TouchableOpacity
              style={styles.modeButton}
              onPress={() => handleModeSelect('coop')}
              activeOpacity={0.8}
            >
              <Ionicons name="people" size={40} color={UI_COLORS.SUCCESS} />
              <Text style={styles.modeTitle}>CO-OP MODE</Text>
              <Text style={styles.modeDescription}>
                Work together to complete a daily challenge
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.modeButton}
              onPress={() => handleModeSelect('vs')}
              activeOpacity={0.8}
            >
              <Ionicons name="trophy" size={40} color={UI_COLORS.WARNING} />
              <Text style={styles.modeTitle}>VS. MODE</Text>
              <Text style={styles.modeDescription}>
                Compete to see who can do the most reps
              </Text>
            </TouchableOpacity>
          </View>
        ) : selectedMode === 'coop' ? (
          <CoopModeScreen onBack={() => setSelectedMode(null)} />
        ) : (
          <VsModeScreen onBack={() => setSelectedMode(null)} />
        )}
      </SafeAreaView>
    </GradientBackground>
  );
};

interface CoopModeScreenProps {
  onBack: () => void;
}

const CoopModeScreen: React.FC<CoopModeScreenProps> = ({ onBack }) => {
  const [selectedExercise, setSelectedExercise] = useState<'squat' | 'pushup' | null>(null);
  const [repTarget, setRepTarget] = useState<string>('');
  const [endDate, setEndDate] = useState<Date | null>(null);
  const [showEndDatePicker, setShowEndDatePicker] = useState(false);

  const updateReps = (value: string) => {
    const numValue = value === '' ? '' : value.replace(/[^0-9]/g, '');
    setRepTarget(numValue);
  };

  const adjustReps = (delta: number) => {
    const current = Number(repTarget) || 0;
    const newValue = Math.max(0, current + delta);
    setRepTarget(String(newValue));
  };

  const handleCreateChallenge = async () => {
    if (!selectedExercise || !repTarget || isNaN(Number(repTarget))) {
      Alert.alert('Error', 'Please select an exercise and enter a rep target');
      return;
    }

    try {
      // Get exercise ID from slug
      const { data: exercise } = await supabase
        .from('exercises')
        .select('id')
        .eq('slug', selectedExercise)
        .single();

      if (!exercise) {
        Alert.alert('Error', 'Exercise not found');
        return;
      }

      await socialService.initialize();
      const result = await socialService.createChallenge(
        exercise.id,
        'coop',
        Number(repTarget),
        endDate || undefined
      );

      if (result.success) {
        Alert.alert('Success', 'Challenge created!', [
          { text: 'OK', onPress: onBack },
        ]);
      } else {
        Alert.alert('Error', result.error || 'Failed to create challenge');
      }
    } catch (error: any) {
      console.error('[ChallengeModeScreen] Error creating challenge:', error);
      Alert.alert('Error', error.message || 'Failed to create challenge');
    }
  };

  return (
    <ScrollView style={styles.content} contentContainerStyle={styles.scrollContent}>
      <Text style={styles.sectionTitle}>CO-OP MODE</Text>
      <Text style={styles.sectionDescription}>
        Set a daily challenge that resets at midnight. Choose an end date or leave it recurring.
      </Text>

      {/* Exercise Selection */}
      <View style={styles.section}>
        <Text style={styles.label}>Select Exercise</Text>
        <View style={styles.exerciseButtons}>
          <TouchableOpacity
            style={[
              styles.exerciseButton,
              selectedExercise === 'squat' && styles.exerciseButtonSelected,
            ]}
            onPress={() => setSelectedExercise('squat')}
            activeOpacity={0.8}
          >
            <Text
              style={[
                styles.exerciseButtonText,
                selectedExercise === 'squat' && styles.exerciseButtonTextSelected,
              ]}
            >
              Squats
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.exerciseButton,
              selectedExercise === 'pushup' && styles.exerciseButtonSelected,
            ]}
            onPress={() => setSelectedExercise('pushup')}
            activeOpacity={0.8}
          >
            <Text
              style={[
                styles.exerciseButtonText,
                selectedExercise === 'pushup' && styles.exerciseButtonTextSelected,
              ]}
            >
              Push-ups
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Rep Target */}
      <View style={styles.section}>
        <Text style={styles.label}>Number of Reps</Text>
        <View style={styles.inputContainer}>
          <Text style={styles.inputLabel}>Target Reps:</Text>
          <View style={styles.repInputRow}>
            <TouchableOpacity
              style={styles.repButton}
              onPress={() => adjustReps(-1)}
              activeOpacity={0.8}
            >
              <Ionicons name="remove" size={24} color={UI_COLORS.PRIMARY} />
            </TouchableOpacity>
            <TextInput
              style={styles.repInput}
              value={repTarget}
              onChangeText={(text) => updateReps(text)}
              keyboardType="number-pad"
              placeholder="0"
              placeholderTextColor="#999"
              selectTextOnFocus
            />
            <TouchableOpacity
              style={styles.repButton}
              onPress={() => adjustReps(1)}
              activeOpacity={0.8}
            >
              <Ionicons name="add" size={24} color={UI_COLORS.PRIMARY} />
            </TouchableOpacity>
          </View>
        </View>
      </View>

      {/* End Date */}
      <View style={styles.section}>
        <Text style={styles.label}>End Date (Optional)</Text>
        <View style={styles.datePickerContainer}>
          <DatePicker
            selectedDate={endDate || new Date()}
            onDateChange={(date) => {
              // Only allow future dates
              const today = new Date();
              today.setHours(0, 0, 0, 0);
              const selected = new Date(date);
              selected.setHours(0, 0, 0, 0);
              if (selected >= today) {
                setEndDate(date);
              }
            }}
          />
        </View>
        {endDate && (
          <TouchableOpacity
            style={styles.clearDateButton}
            onPress={() => setEndDate(null)}
          >
            <Text style={styles.clearDateText}>Clear end date (make recurring)</Text>
          </TouchableOpacity>
        )}
        {!endDate && (
          <Text style={styles.dateHint}>
            No end date selected - challenge will recur daily
          </Text>
        )}
      </View>

      {/* Create Button */}
      <TouchableOpacity
        style={[
          styles.createButton,
          (!selectedExercise || !repTarget) && styles.createButtonDisabled,
        ]}
        onPress={handleCreateChallenge}
        disabled={!selectedExercise || !repTarget}
        activeOpacity={0.8}
      >
        <Text style={styles.createButtonText}>Create Challenge</Text>
      </TouchableOpacity>
    </ScrollView>
  );
};

interface VsModeScreenProps {
  onBack: () => void;
}

const VsModeScreen: React.FC<VsModeScreenProps> = ({ onBack }) => {
  const { user } = useAuth();
  const [selectedExercise, setSelectedExercise] = useState<'squat' | 'pushup' | null>(null);
  const [selectedFriend, setSelectedFriend] = useState<string | null>(null);
  const [friends, setFriends] = useState<Array<{ id: string; name: string; userId: string }>>([]);
  const [isLoadingFriends, setIsLoadingFriends] = useState(true);

  React.useEffect(() => {
    let mounted = true;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;

    const loadFriends = async () => {
      try {
        setIsLoadingFriends(true);
        console.log('[VsModeScreen] Starting to load friends...');
        
        // Initialize service with timeout protection
        try {
          await socialService.initialize();
          console.log('[VsModeScreen] Service initialized');
        } catch (initError) {
          console.error('[VsModeScreen] Error initializing service:', initError);
          // Continue anyway - might already be initialized
        }
        
        // Load friends with error handling
        const friendsData = await socialService.getFriends().catch((err) => {
          console.error('[VsModeScreen] Error getting friends:', err);
          return [];
        });
        
        console.log('[VsModeScreen] Loaded friends:', friendsData?.length || 0);
        
        if (mounted) {
          setFriends(friendsData || []);
        }
      } catch (error) {
        console.error('[VsModeScreen] Error loading friends:', error);
        if (mounted) {
          setFriends([]);
        }
      } finally {
        if (mounted) {
          setIsLoadingFriends(false);
        }
        if (timeoutId) {
          clearTimeout(timeoutId);
        }
      }
    };

    loadFriends();

    // Fallback timeout to ensure loading is cleared
    timeoutId = setTimeout(() => {
      if (mounted) {
        console.warn('[VsModeScreen] Fallback timeout - clearing loading state after 10 seconds');
        setIsLoadingFriends(false);
      }
    }, 10000);

    return () => {
      mounted = false;
      if (timeoutId) {
        clearTimeout(timeoutId);
      }
    };
  }, []);

  const handleStartChallenge = async () => {
    if (!selectedExercise || !selectedFriend) {
      Alert.alert('Error', 'Please select an exercise and a friend');
      return;
    }

    try {
      // Get exercise ID from slug
      const { data: exercise } = await supabase
        .from('exercises')
        .select('id')
        .eq('slug', selectedExercise)
        .single();

      if (!exercise) {
        Alert.alert('Error', 'Exercise not found');
        return;
      }

      await socialService.initialize();
      
      // For VS mode, set deadline to end of today (midnight)
      const deadline = new Date();
      deadline.setHours(23, 59, 59, 999);
      
      const result = await socialService.createChallenge(
        exercise.id,
        'vs',
        undefined, // No target reps for VS mode
        deadline, // Deadline is midnight today
        [selectedFriend]
      );

      if (result.success) {
        Alert.alert('Success', 'VS Challenge created!', [
          { text: 'OK', onPress: onBack },
        ]);
      } else {
        Alert.alert('Error', result.error || 'Failed to create challenge');
      }
    } catch (error: any) {
      console.error('[ChallengeModeScreen] Error creating VS challenge:', error);
      Alert.alert('Error', error.message || 'Failed to create challenge');
    }
  };

  return (
    <ScrollView style={styles.content} contentContainerStyle={styles.scrollContent}>
      <Text style={styles.sectionTitle}>VS. MODE</Text>
      <Text style={styles.sectionDescription}>
        Compete head-to-head! Most reps by midnight wins. Scores update in real-time.
      </Text>

      {/* Exercise Selection */}
      <View style={styles.section}>
        <Text style={styles.label}>Select Exercise</Text>
        <View style={styles.exerciseButtons}>
          <TouchableOpacity
            style={[
              styles.exerciseButton,
              selectedExercise === 'squat' && styles.exerciseButtonSelected,
            ]}
            onPress={() => setSelectedExercise('squat')}
            activeOpacity={0.8}
          >
            <Text
              style={[
                styles.exerciseButtonText,
                selectedExercise === 'squat' && styles.exerciseButtonTextSelected,
              ]}
            >
              Squats
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.exerciseButton,
              selectedExercise === 'pushup' && styles.exerciseButtonSelected,
            ]}
            onPress={() => setSelectedExercise('pushup')}
            activeOpacity={0.8}
          >
            <Text
              style={[
                styles.exerciseButtonText,
                selectedExercise === 'pushup' && styles.exerciseButtonTextSelected,
              ]}
            >
              Push-ups
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Friend Selection */}
      <View style={styles.section}>
        <Text style={styles.label}>Select Friend</Text>
        {isLoadingFriends ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={UI_COLORS.PRIMARY} />
            <Text style={styles.loadingText}>Loading friends...</Text>
          </View>
        ) : friends.length === 0 ? (
          <Text style={styles.emptyText}>No friends available. Add friends to start a challenge!</Text>
        ) : (
          <View style={styles.friendList}>
            {friends.map((friend) => (
              <TouchableOpacity
                key={friend.id}
                style={[
                  styles.friendOption,
                  selectedFriend === friend.userId && styles.friendOptionSelected,
                ]}
                onPress={() => setSelectedFriend(friend.userId)}
                activeOpacity={0.8}
              >
                <View style={styles.friendAvatar}>
                  <Ionicons name="person" size={20} color={UI_COLORS.PRIMARY} />
                </View>
                <Text
                  style={[
                    styles.friendName,
                    selectedFriend === friend.userId && styles.friendNameSelected,
                  ]}
                >
                  {friend.name}
                </Text>
                {selectedFriend === friend.userId && (
                  <Ionicons name="checkmark-circle" size={24} color={UI_COLORS.SUCCESS} />
                )}
              </TouchableOpacity>
            ))}
          </View>
        )}
      </View>

      {/* Start Button */}
      <TouchableOpacity
        style={[
          styles.createButton,
          (!selectedExercise || !selectedFriend) && styles.createButtonDisabled,
        ]}
        onPress={handleStartChallenge}
        disabled={!selectedExercise || !selectedFriend}
        activeOpacity={0.8}
      >
        <Text style={styles.createButtonText}>Start Challenge</Text>
      </TouchableOpacity>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'transparent',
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
    padding: 20,
  },
  scrollContent: {
    paddingBottom: 40,
  },
  subtitle: {
    fontSize: 16,
    color: UI_COLORS.DARK,
    textAlign: 'center',
    marginBottom: 30,
    opacity: 0.8,
  },
  modeButton: {
    backgroundColor: 'white',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  modeTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: UI_COLORS.DARK,
    marginTop: 12,
    marginBottom: 8,
  },
  modeDescription: {
    fontSize: 14,
    color: UI_COLORS.DARK,
    opacity: 0.7,
    textAlign: 'center',
  },
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: UI_COLORS.DARK,
    marginBottom: 8,
  },
  sectionDescription: {
    fontSize: 14,
    color: UI_COLORS.DARK,
    opacity: 0.7,
    marginBottom: 24,
    lineHeight: 20,
  },
  label: {
    fontSize: 16,
    fontWeight: '600',
    color: UI_COLORS.DARK,
    marginBottom: 12,
  },
  exerciseButtons: {
    flexDirection: 'row',
    gap: 12,
  },
  exerciseButton: {
    flex: 1,
    backgroundColor: 'white',
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: UI_COLORS.LIGHT,
  },
  exerciseButtonSelected: {
    borderColor: UI_COLORS.PRIMARY,
    backgroundColor: UI_COLORS.PRIMARY + '10',
  },
  exerciseButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: UI_COLORS.DARK,
  },
  exerciseButtonTextSelected: {
    color: UI_COLORS.PRIMARY,
  },
  inputContainer: {
    backgroundColor: 'white',
    borderRadius: 12,
    padding: 16,
  },
  inputLabel: {
    fontSize: 14,
    color: UI_COLORS.DARK,
    marginBottom: 12,
    opacity: 0.7,
  },
  repInputRow: {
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
  dateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'white',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: UI_COLORS.LIGHT,
  },
  dateButtonText: {
    fontSize: 16,
    color: UI_COLORS.DARK,
  },
  clearDateButton: {
    marginTop: 8,
    alignSelf: 'flex-start',
  },
  clearDateText: {
    fontSize: 14,
    color: UI_COLORS.PRIMARY,
    textDecorationLine: 'underline',
  },
  datePickerContainer: {
    marginBottom: 8,
  },
  dateHint: {
    fontSize: 12,
    color: UI_COLORS.DARK,
    opacity: 0.6,
    marginTop: 8,
    fontStyle: 'italic',
  },
  friendList: {
    gap: 12,
  },
  friendOption: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'white',
    borderRadius: 12,
    padding: 16,
    borderWidth: 2,
    borderColor: UI_COLORS.LIGHT,
    gap: 12,
  },
  friendOptionSelected: {
    borderColor: UI_COLORS.PRIMARY,
    backgroundColor: UI_COLORS.PRIMARY + '10',
  },
  friendAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: UI_COLORS.LIGHT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  friendName: {
    flex: 1,
    fontSize: 16,
    fontWeight: '600',
    color: UI_COLORS.DARK,
  },
  friendNameSelected: {
    color: UI_COLORS.PRIMARY,
  },
  createButton: {
    backgroundColor: UI_COLORS.PRIMARY,
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    marginTop: 20,
  },
  createButtonDisabled: {
    backgroundColor: UI_COLORS.LIGHT,
    opacity: 0.5,
  },
  createButtonText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: 'white',
  },
  loadingContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 40,
    gap: 12,
  },
  loadingText: {
    fontSize: 14,
    color: UI_COLORS.DARK,
    opacity: 0.6,
    textAlign: 'center',
  },
  emptyText: {
    fontSize: 14,
    color: UI_COLORS.DARK,
    opacity: 0.6,
    textAlign: 'center',
    padding: 20,
    fontStyle: 'italic',
  },
});

export default ChallengeModeScreen;

