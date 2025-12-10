import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { UI_COLORS } from '../utils/constants';
import { useNavigation } from '@react-navigation/native';

interface DailyChallengeTutorialModalProps {
  visible: boolean;
  onClose: () => void;
  onSetupChallenge: () => void;
}

const DailyChallengeTutorialModal: React.FC<DailyChallengeTutorialModalProps> = ({
  visible,
  onClose,
  onSetupChallenge,
}) => {
  const navigation = useNavigation();

  const handleSetupChallenge = () => {
    onClose();
    onSetupChallenge();
    navigation.navigate('DailyChallenge' as never);
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <SafeAreaView style={styles.container}>
        <View style={styles.overlay}>
          <View style={styles.modalContent}>
            <ScrollView contentContainerStyle={styles.scrollContent}>
              <View style={styles.header}>
                <Ionicons name="flame" size={48} color={UI_COLORS.PRIMARY} />
                <Text style={styles.title}>Daily Challenges</Text>
              </View>

              <View style={styles.content}>
                <Text style={styles.message}>
                  This is the key component of the app. It's you vs. yourself.
                </Text>
                
                <Text style={styles.description}>
                  Set a realistic daily goal that you will do daily. A small amount of push ups and squats daily can completely transform your body.
                </Text>

                <View style={styles.benefitsContainer}>
                  <View style={styles.benefitItem}>
                    <Ionicons name="checkmark-circle" size={24} color={UI_COLORS.SUCCESS} />
                    <Text style={styles.benefitText}>Build consistency</Text>
                  </View>
                  <View style={styles.benefitItem}>
                    <Ionicons name="checkmark-circle" size={24} color={UI_COLORS.SUCCESS} />
                    <Text style={styles.benefitText}>Track your progress</Text>
                  </View>
                  <View style={styles.benefitItem}>
                    <Ionicons name="checkmark-circle" size={24} color={UI_COLORS.SUCCESS} />
                    <Text style={styles.benefitText}>Grow your streak</Text>
                  </View>
                </View>

                <Text style={styles.streakNote}>
                  Whenever you perform your daily challenge, your streak counter will grow. Keep the momentum going!
                </Text>
              </View>

              <View style={styles.buttonContainer}>
                <TouchableOpacity
                  style={styles.setupButton}
                  onPress={handleSetupChallenge}
                  activeOpacity={0.8}
                >
                  <Text style={styles.setupButtonText}>Set Up Daily Challenge</Text>
                  <Ionicons name="arrow-forward" size={20} color="white" />
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </View>
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalContent: {
    backgroundColor: 'white',
    borderRadius: 20,
    width: '100%',
    maxWidth: 400,
    maxHeight: '80%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  scrollContent: {
    padding: 24,
  },
  header: {
    alignItems: 'center',
    marginBottom: 24,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: UI_COLORS.DARK,
    marginTop: 12,
  },
  content: {
    marginBottom: 24,
  },
  message: {
    fontSize: 18,
    fontWeight: '600',
    color: UI_COLORS.DARK,
    marginBottom: 16,
    textAlign: 'center',
  },
  description: {
    fontSize: 16,
    color: UI_COLORS.DARK,
    opacity: 0.8,
    lineHeight: 24,
    marginBottom: 24,
    textAlign: 'center',
  },
  benefitsContainer: {
    marginBottom: 24,
    gap: 12,
  },
  benefitItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  benefitText: {
    fontSize: 16,
    color: UI_COLORS.DARK,
    flex: 1,
  },
  streakNote: {
    fontSize: 15,
    color: UI_COLORS.PRIMARY,
    fontWeight: '500',
    textAlign: 'center',
    lineHeight: 22,
    backgroundColor: UI_COLORS.PRIMARY + '15',
    padding: 16,
    borderRadius: 12,
  },
  buttonContainer: {
    marginTop: 8,
  },
  setupButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: UI_COLORS.PRIMARY,
    paddingVertical: 16,
    paddingHorizontal: 32,
    borderRadius: 25,
    gap: 8,
  },
  setupButtonText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: 'white',
  },
});

export default DailyChallengeTutorialModal;

