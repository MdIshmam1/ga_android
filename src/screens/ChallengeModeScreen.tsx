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
  Switch,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import type { RootStackParamList } from '../../App';
import { UI_COLORS } from '../utils/constants';
import GradientBackground from '../components/GradientBackground';
import DatePicker from '../components/DatePicker';
import DateTimePicker from '../components/DateTimePicker';
import { socialService } from '../services/SocialService';
import { supabase } from '../services/supabase';
import { Alert } from 'react-native';
import { useAuth } from '../contexts/AuthContext';

type ChallengeMode = 'coop' | 'vs' | null;

const ChallengeModeScreen: React.FC = () => {
  const navigation = useNavigation();
  const route = useRoute<RouteProp<RootStackParamList, 'ChallengeMode'>>();
  const [selectedMode, setSelectedMode] = useState<ChallengeMode>(null);
  
  // Detect if this is a group challenge
  const isGroupChallenge = !!route.params?.groupId;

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
          <Text style={styles.headerTitle}>
            {isGroupChallenge ? 'Challenge Group' : 'Challenge a Friend'}
          </Text>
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
                {isGroupChallenge 
                  ? 'All group members must complete the target together'
                  : 'Work together to complete a daily challenge'}
              </Text>
              {isGroupChallenge && (
                <View style={styles.activationInfoBadge}>
                  <Ionicons name="information-circle-outline" size={14} color={UI_COLORS.SUCCESS} />
                  <Text style={styles.activationInfoText}>
                    All members must accept to activate
                  </Text>
                </View>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.modeButton}
              onPress={() => handleModeSelect('vs')}
              activeOpacity={0.8}
            >
              <Ionicons name="trophy" size={40} color={UI_COLORS.WARNING} />
              <Text style={styles.modeTitle}>VS. MODE</Text>
              <Text style={styles.modeDescription}>
                {isGroupChallenge 
                  ? 'Compete against group members - most reps wins!'
                  : 'Compete to see who can do the most reps'}
              </Text>
              {isGroupChallenge && (
                <View style={[styles.activationInfoBadge, { backgroundColor: UI_COLORS.WARNING + '15' }]}>
                  <Ionicons name="information-circle-outline" size={14} color={UI_COLORS.WARNING} />
                  <Text style={[styles.activationInfoText, { color: UI_COLORS.WARNING }]}>
                    At least 50% of members must accept
                  </Text>
                </View>
              )}
            </TouchableOpacity>
          </View>
        ) : selectedMode === 'coop' ? (
          <CoopModeScreen 
            onBack={() => setSelectedMode(null)} 
            navigation={navigation}
          />
        ) : (
          <VsModeScreen 
            onBack={() => setSelectedMode(null)} 
            navigation={navigation}
          />
        )}
      </SafeAreaView>
    </GradientBackground>
  );
};

interface CoopModeScreenProps {
  onBack: () => void;
  navigation: any;
}

const CoopModeScreen: React.FC<CoopModeScreenProps> = ({ onBack, navigation }) => {
  const route = useRoute<RouteProp<RootStackParamList, 'ChallengeMode'>>();
  const { user } = useAuth();
  
  // Get participant IDs and groupId from route params (passed from Friends/Group screen)
  const participantIds = route.params?.participantIds || [];
  const groupId = route.params?.groupId;
  const isGroupChallenge = !!groupId;
  
  const [selectedExercises, setSelectedExercises] = useState<Set<'squat' | 'pushup'>>(new Set());
  const [squatRepTarget, setSquatRepTarget] = useState<string>('');
  const [pushupRepTarget, setPushupRepTarget] = useState<string>('');
  const [startDate, setStartDate] = useState<Date>(new Date());
  const [startTime, setStartTime] = useState<string>(() => {
    const now = new Date();
    return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  });
  const [endDate, setEndDate] = useState<Date>(() => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    return tomorrow;
  });
  const [endTime, setEndTime] = useState<string>('23:59');
  const [isRecurring, setIsRecurring] = useState<boolean>(false);

  const toggleExercise = (exercise: 'squat' | 'pushup') => {
    const newSet = new Set(selectedExercises);
    if (newSet.has(exercise)) {
      newSet.delete(exercise);
    } else {
      newSet.add(exercise);
    }
    setSelectedExercises(newSet);
  };

  const updateReps = (exercise: 'squat' | 'pushup', value: string) => {
    const numValue = value === '' ? '' : value.replace(/[^0-9]/g, '');
    if (exercise === 'squat') {
      setSquatRepTarget(numValue);
    } else {
      setPushupRepTarget(numValue);
    }
  };

  const adjustReps = (exercise: 'squat' | 'pushup', delta: number) => {
    const current = exercise === 'squat' 
      ? Number(squatRepTarget) || 0 
      : Number(pushupRepTarget) || 0;
    const newValue = Math.max(0, current + delta);
    if (exercise === 'squat') {
      setSquatRepTarget(String(newValue));
    } else {
      setPushupRepTarget(String(newValue));
    }
  };

  const handleCreateChallenge = async () => {
    if (selectedExercises.size === 0) {
      Alert.alert('Error', 'Please select at least one exercise');
      return;
    }

    // Validate rep targets for selected exercises
    if (selectedExercises.has('squat') && (!squatRepTarget || isNaN(Number(squatRepTarget)))) {
      Alert.alert('Error', 'Please enter a rep target for squats');
      return;
    }
    if (selectedExercises.has('pushup') && (!pushupRepTarget || isNaN(Number(pushupRepTarget)))) {
      Alert.alert('Error', 'Please enter a rep target for push-ups');
      return;
    }

    if (participantIds.length === 0) {
      Alert.alert('Error', 'No participants selected. Please start the challenge from the Friends or Group screen.');
      return;
    }

    // Validate dates
    const startDateTime = new Date(startDate);
    const [startHour, startMinute] = startTime.split(':').map(Number);
    startDateTime.setHours(startHour, startMinute, 0, 0);

    const endDateTime = new Date(endDate);
    const [endHour, endMinute] = endTime.split(':').map(Number);
    endDateTime.setHours(endHour, endMinute, 0, 0);

    if (endDateTime <= startDateTime) {
      Alert.alert('Error', 'End date and time must be after start date and time');
      return;
    }

    try {
      await socialService.initialize();

      // Get exercise IDs from slugs
      const exerciseSlugs = Array.from(selectedExercises);
      const { data: exercises } = await supabase
        .from('exercises')
        .select('id, slug')
        .in('slug', exerciseSlugs);

      if (!exercises || exercises.length === 0) {
        Alert.alert('Error', 'Exercises not found');
        return;
      }

      // Create challenge for each selected exercise with its specific rep target
      const results = await Promise.all(
        exercises.map(async (exercise) => {
          const repTarget = exercise.slug === 'squat' 
            ? Number(squatRepTarget) 
            : Number(pushupRepTarget);
          return await socialService.createChallenge(
            exercise.id,
            'coop',
            repTarget,
            endDateTime, // End date/time
            participantIds,
            startDateTime, // Start date/time
            isRecurring, // Recurring flag
            groupId // Pass groupId for group challenges
          );
        })
      );

      const allSuccess = results.every(r => r.success);
      if (allSuccess) {
        // If challenge was created from Friends screen, navigate back to Friends
        const friendId = route.params?.friendId;
        const navigateToFriends = () => {
          navigation.navigate('MainTabs', { screen: 'Friends' });
        };
        
        Alert.alert('Success', 'CO-OP Challenge created!', [
          { text: 'OK', onPress: friendId ? navigateToFriends : onBack },
        ]);
      } else {
        const errors = results.filter(r => !r.success).map(r => r.error).join(', ');
        Alert.alert('Error', `Failed to create some challenges: ${errors}`);
      }
    } catch (error: any) {
      console.error('[ChallengeModeScreen] Error creating CO-OP challenge:', error);
      Alert.alert('Error', error.message || 'Failed to create challenge');
    }
  };

  return (
    <ScrollView style={styles.content} contentContainerStyle={styles.scrollContent}>
      <Text style={styles.sectionTitle}>CO-OP MODE</Text>
      <Text style={styles.sectionDescription}>
        {isGroupChallenge 
          ? 'Work together as a group! All members must complete the target for the group to win.'
          : 'Work together to complete a challenge. Both users must complete this challenge for it to count as a win - Don\'t let your accountability partner down!'}
      </Text>
      
      {isGroupChallenge && (
        <View style={styles.groupActivationBanner}>
          <Ionicons name="information-circle" size={20} color={UI_COLORS.SUCCESS} />
          <Text style={styles.groupActivationText}>
            All group members must accept for this challenge to activate.
          </Text>
        </View>
      )}

      {/* Exercise Selection - Multi-select */}
      <View style={styles.section}>
        <Text style={styles.label}>Select Exercises</Text>
        <Text style={styles.hintText}>You can select one or both exercises</Text>
        <View style={styles.exerciseButtons}>
          <TouchableOpacity
            style={[
              styles.exerciseButton,
              selectedExercises.has('squat') && styles.exerciseButtonSelected,
            ]}
            onPress={() => toggleExercise('squat')}
            activeOpacity={0.8}
          >
            <View style={styles.exerciseButtonContent}>
              {selectedExercises.has('squat') && (
                <Ionicons name="checkmark-circle" size={20} color={UI_COLORS.PRIMARY} />
              )}
              {!selectedExercises.has('squat') && (
                <View style={styles.checkboxEmpty} />
              )}
              <Text
                style={[
                  styles.exerciseButtonText,
                  selectedExercises.has('squat') && styles.exerciseButtonTextSelected,
                ]}
              >
                Squats
              </Text>
            </View>
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.exerciseButton,
              selectedExercises.has('pushup') && styles.exerciseButtonSelected,
            ]}
            onPress={() => toggleExercise('pushup')}
            activeOpacity={0.8}
          >
            <View style={styles.exerciseButtonContent}>
              {selectedExercises.has('pushup') && (
                <Ionicons name="checkmark-circle" size={20} color={UI_COLORS.PRIMARY} />
              )}
              {!selectedExercises.has('pushup') && (
                <View style={styles.checkboxEmpty} />
              )}
              <Text
                style={[
                  styles.exerciseButtonText,
                  selectedExercises.has('pushup') && styles.exerciseButtonTextSelected,
                ]}
              >
                Push-ups
              </Text>
            </View>
          </TouchableOpacity>
        </View>
      </View>

      {/* Squat Rep Target */}
      {selectedExercises.has('squat') && (
        <View style={styles.section}>
          <Text style={styles.label}>Squats - Target Reps</Text>
          <View style={styles.inputContainer}>
            <Text style={styles.inputLabel}>Number of Reps:</Text>
            <View style={styles.repInputRow}>
              <TouchableOpacity
                style={styles.repButton}
                onPress={() => adjustReps('squat', -1)}
                activeOpacity={0.8}
              >
                <Ionicons name="remove" size={24} color={UI_COLORS.PRIMARY} />
              </TouchableOpacity>
              <TextInput
                style={styles.repInput}
                value={squatRepTarget}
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
        </View>
      )}

      {/* Push-up Rep Target */}
      {selectedExercises.has('pushup') && (
        <View style={styles.section}>
          <Text style={styles.label}>Push-ups - Target Reps</Text>
          <View style={styles.inputContainer}>
            <Text style={styles.inputLabel}>Number of Reps:</Text>
            <View style={styles.repInputRow}>
              <TouchableOpacity
                style={styles.repButton}
                onPress={() => adjustReps('pushup', -1)}
                activeOpacity={0.8}
              >
                <Ionicons name="remove" size={24} color={UI_COLORS.PRIMARY} />
              </TouchableOpacity>
              <TextInput
                style={styles.repInput}
                value={pushupRepTarget}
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
        </View>
      )}

      {/* Start Date/Time */}
      <View style={styles.section}>
        <DateTimePicker
          label="Start Date & Time"
          selectedDate={startDate}
          selectedTime={startTime}
          onDateChange={setStartDate}
          onTimeChange={setStartTime}
        />
      </View>

      {/* End Date/Time */}
      <View style={styles.section}>
        <DateTimePicker
          label="End Date & Time"
          selectedDate={endDate}
          selectedTime={endTime}
          onDateChange={setEndDate}
          onTimeChange={setEndTime}
        />
      </View>

      {/* Recurring Option */}
      <View style={styles.section}>
        <View style={styles.recurringContainer}>
          <View style={styles.recurringHeader}>
            <Text style={styles.label}>Recurring Challenge</Text>
            <Switch
              value={isRecurring}
              onValueChange={setIsRecurring}
              trackColor={{ false: '#E0E0E0', true: UI_COLORS.PRIMARY + '80' }}
              thumbColor={isRecurring ? UI_COLORS.PRIMARY : '#f4f3f4'}
            />
          </View>
          {isRecurring && (
            <View style={styles.recurringInfo}>
              <Ionicons name="information-circle-outline" size={16} color={UI_COLORS.PRIMARY} />
              <Text style={styles.recurringInfoText}>
                This challenge will automatically restart after the end date with the same parameters.
              </Text>
            </View>
          )}
        </View>
      </View>

      {/* Create Button */}
      <TouchableOpacity
        style={[
          styles.createButton,
          (selectedExercises.size === 0 || 
           (selectedExercises.has('squat') && (!squatRepTarget || isNaN(Number(squatRepTarget)))) ||
           (selectedExercises.has('pushup') && (!pushupRepTarget || isNaN(Number(pushupRepTarget)))) ||
           participantIds.length === 0) && styles.createButtonDisabled,
        ]}
        onPress={handleCreateChallenge}
        disabled={
          selectedExercises.size === 0 || 
          (selectedExercises.has('squat') && (!squatRepTarget || isNaN(Number(squatRepTarget)))) ||
          (selectedExercises.has('pushup') && (!pushupRepTarget || isNaN(Number(pushupRepTarget)))) ||
          participantIds.length === 0
        }
        activeOpacity={0.8}
      >
        <Text style={styles.createButtonText}>Create Challenge</Text>
      </TouchableOpacity>
    </ScrollView>
  );
};

interface VsModeScreenProps {
  onBack: () => void;
  navigation: any;
}

type ChallengeModeRouteProp = RouteProp<RootStackParamList, 'ChallengeMode'>;

const VsModeScreen: React.FC<VsModeScreenProps> = ({ onBack, navigation }) => {
  const { user } = useAuth();
  const route = useRoute<ChallengeModeRouteProp>();
  
  // Get participant IDs and groupId from route params (passed from Friends/Group screen)
  const participantIds = route.params?.participantIds || [];
  const groupId = route.params?.groupId;
  const isGroupChallenge = !!groupId;
  
  const [selectedExercises, setSelectedExercises] = useState<Set<'squat' | 'pushup'>>(new Set());
  const [startDate, setStartDate] = useState<Date>(new Date());
  const [startTime, setStartTime] = useState<string>(() => {
    const now = new Date();
    return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  });
  const [endDate, setEndDate] = useState<Date>(() => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    return tomorrow;
  });
  const [endTime, setEndTime] = useState<string>('23:59');
  const [isRecurring, setIsRecurring] = useState<boolean>(false);

  const toggleExercise = (exercise: 'squat' | 'pushup') => {
    const newSet = new Set(selectedExercises);
    if (newSet.has(exercise)) {
      newSet.delete(exercise);
    } else {
      newSet.add(exercise);
    }
    setSelectedExercises(newSet);
  };

  const handleStartChallenge = async () => {
    if (selectedExercises.size === 0) {
      Alert.alert('Error', 'Please select at least one exercise');
      return;
    }

    if (participantIds.length === 0) {
      Alert.alert('Error', 'No participants selected. Please start the challenge from the Friends or Group screen.');
      return;
    }

    // Validate dates
    const startDateTime = new Date(startDate);
    const [startHour, startMinute] = startTime.split(':').map(Number);
    startDateTime.setHours(startHour, startMinute, 0, 0);

    const endDateTime = new Date(endDate);
    const [endHour, endMinute] = endTime.split(':').map(Number);
    endDateTime.setHours(endHour, endMinute, 0, 0);

    if (endDateTime <= startDateTime) {
      Alert.alert('Error', 'End date and time must be after start date and time');
      return;
    }

    try {
      await socialService.initialize();

      // Get exercise IDs from slugs
      const exerciseSlugs = Array.from(selectedExercises);
      const { data: exercises } = await supabase
        .from('exercises')
        .select('id, slug')
        .in('slug', exerciseSlugs);

      if (!exercises || exercises.length === 0) {
        Alert.alert('Error', 'Exercises not found');
        return;
      }

      // Create challenge for each selected exercise
      // For now, we'll create separate challenges per exercise (as per user's choice C)
      // In the future, we could use challenge_exercises junction table
      const results = await Promise.all(
        exercises.map(async (exercise) => {
          return await socialService.createChallenge(
            exercise.id,
            'vs',
            undefined, // No target reps for VS mode
            endDateTime, // End date/time
            participantIds,
            startDateTime, // Start date/time
            isRecurring, // Recurring flag
            groupId // Pass groupId for group challenges
          );
        })
      );

      const allSuccess = results.every(r => r.success);
      if (allSuccess) {
        // If challenge was created from Friends screen, navigate back to Friends
        const friendId = route.params?.friendId;
        const navigateToFriends = () => {
          navigation.navigate('MainTabs', { screen: 'Friends' });
        };
        
        Alert.alert('Success', 'VS Challenge created!', [
          { text: 'OK', onPress: friendId ? navigateToFriends : onBack },
        ]);
      } else {
        const errors = results.filter(r => !r.success).map(r => r.error).join(', ');
        Alert.alert('Error', `Failed to create some challenges: ${errors}`);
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
        {isGroupChallenge 
          ? 'Compete against your group members! The person with the most reps by the deadline wins.'
          : 'Compete head-to-head! Most reps wins. Scores update in real-time.'}
      </Text>
      
      {isGroupChallenge && (
        <View style={[styles.groupActivationBanner, { backgroundColor: UI_COLORS.WARNING + '15', borderColor: UI_COLORS.WARNING + '30' }]}>
          <Ionicons name="information-circle" size={20} color={UI_COLORS.WARNING} />
          <Text style={[styles.groupActivationText, { color: UI_COLORS.WARNING }]}>
            At least 50% of group members must accept for this challenge to activate.
          </Text>
        </View>
      )}

      {/* Exercise Selection - Multi-select */}
      <View style={styles.section}>
        <Text style={styles.label}>Select Exercises</Text>
        <Text style={styles.hintText}>You can select one or both exercises</Text>
        <View style={styles.exerciseButtons}>
          <TouchableOpacity
            style={[
              styles.exerciseButton,
              selectedExercises.has('squat') && styles.exerciseButtonSelected,
            ]}
            onPress={() => toggleExercise('squat')}
            activeOpacity={0.8}
          >
            <View style={styles.exerciseButtonContent}>
              {selectedExercises.has('squat') && (
                <Ionicons name="checkmark-circle" size={20} color={UI_COLORS.PRIMARY} />
              )}
              {!selectedExercises.has('squat') && (
                <View style={styles.checkboxEmpty} />
              )}
              <Text
                style={[
                  styles.exerciseButtonText,
                  selectedExercises.has('squat') && styles.exerciseButtonTextSelected,
                ]}
              >
                Squats
              </Text>
            </View>
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.exerciseButton,
              selectedExercises.has('pushup') && styles.exerciseButtonSelected,
            ]}
            onPress={() => toggleExercise('pushup')}
            activeOpacity={0.8}
          >
            <View style={styles.exerciseButtonContent}>
              {selectedExercises.has('pushup') && (
                <Ionicons name="checkmark-circle" size={20} color={UI_COLORS.PRIMARY} />
              )}
              {!selectedExercises.has('pushup') && (
                <View style={styles.checkboxEmpty} />
              )}
              <Text
                style={[
                  styles.exerciseButtonText,
                  selectedExercises.has('pushup') && styles.exerciseButtonTextSelected,
                ]}
              >
                Push-ups
              </Text>
            </View>
          </TouchableOpacity>
        </View>
      </View>

      {/* Start Date/Time */}
      <View style={styles.section}>
        <DateTimePicker
          label="Start Date & Time"
          selectedDate={startDate}
          selectedTime={startTime}
          onDateChange={setStartDate}
          onTimeChange={setStartTime}
        />
      </View>

      {/* End Date/Time */}
      <View style={styles.section}>
        <DateTimePicker
          label="End Date & Time"
          selectedDate={endDate}
          selectedTime={endTime}
          onDateChange={setEndDate}
          onTimeChange={setEndTime}
        />
      </View>

      {/* Recurring Option */}
      <View style={styles.section}>
        <View style={styles.recurringContainer}>
          <View style={styles.recurringHeader}>
            <Text style={styles.label}>Recurring Challenge</Text>
            <Switch
              value={isRecurring}
              onValueChange={setIsRecurring}
              trackColor={{ false: '#E0E0E0', true: UI_COLORS.PRIMARY + '80' }}
              thumbColor={isRecurring ? UI_COLORS.PRIMARY : '#f4f3f4'}
            />
          </View>
          {isRecurring && (
            <View style={styles.recurringInfo}>
              <Ionicons name="information-circle-outline" size={16} color={UI_COLORS.PRIMARY} />
              <Text style={styles.recurringInfoText}>
                This challenge will automatically restart after the end date with the same parameters.
              </Text>
            </View>
          )}
        </View>
      </View>

      {/* Start Button */}
      <TouchableOpacity
        style={[
          styles.createButton,
          (selectedExercises.size === 0 || participantIds.length === 0) && styles.createButtonDisabled,
        ]}
        onPress={handleStartChallenge}
        disabled={selectedExercises.size === 0 || participantIds.length === 0}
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
    borderWidth: 2,
    borderColor: UI_COLORS.LIGHT,
  },
  exerciseButtonSelected: {
    borderColor: UI_COLORS.PRIMARY,
    backgroundColor: UI_COLORS.PRIMARY + '10',
  },
  exerciseButtonContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  checkboxEmpty: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: UI_COLORS.LIGHT,
  },
  exerciseButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: UI_COLORS.DARK,
  },
  exerciseButtonTextSelected: {
    color: UI_COLORS.PRIMARY,
  },
  hintText: {
    fontSize: 12,
    color: UI_COLORS.DARK,
    opacity: 0.6,
    marginBottom: 12,
    fontStyle: 'italic',
  },
  recurringContainer: {
    backgroundColor: 'white',
    borderRadius: 12,
    padding: 16,
  },
  recurringHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  recurringInfo: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginTop: 12,
    padding: 12,
    backgroundColor: UI_COLORS.PRIMARY + '10',
    borderRadius: 8,
    gap: 8,
  },
  recurringInfoText: {
    flex: 1,
    fontSize: 13,
    color: UI_COLORS.DARK,
    lineHeight: 18,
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
  // Group challenge activation info styles
  activationInfoBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 12,
    paddingVertical: 8,
    paddingHorizontal: 12,
    backgroundColor: UI_COLORS.SUCCESS + '15',
    borderRadius: 8,
  },
  activationInfoText: {
    fontSize: 12,
    fontWeight: '500',
    color: UI_COLORS.SUCCESS,
  },
  groupActivationBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 14,
    backgroundColor: UI_COLORS.SUCCESS + '15',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: UI_COLORS.SUCCESS + '30',
    marginBottom: 20,
  },
  groupActivationText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '500',
    color: UI_COLORS.SUCCESS,
    lineHeight: 18,
  },
});

export default ChallengeModeScreen;

