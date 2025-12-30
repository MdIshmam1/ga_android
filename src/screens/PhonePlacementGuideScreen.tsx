import React from 'react';
import { View, StyleSheet, TouchableOpacity, Text, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../App';
import Ionicons from 'react-native-vector-icons/Ionicons';
import PhonePlacementSlide from '../components/onboarding/PhonePlacementSlide';
import { UI_COLORS } from '../utils/constants';

type PhonePlacementGuideNavigationProp = NativeStackNavigationProp<RootStackParamList>;

interface PhonePlacementGuideScreenProps {
  route: {
    params: {
      exerciseType: 'pushups' | 'squats';
    };
  };
}

const PhonePlacementGuideScreen: React.FC<PhonePlacementGuideScreenProps> = ({ route }) => {
  const navigation = useNavigation<PhonePlacementGuideNavigationProp>();
  const { exerciseType } = route.params;

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.closeButton}
          onPress={() => navigation.goBack()}
        >
          <Ionicons name="close" size={24} color={UI_COLORS.DARK} />
        </TouchableOpacity>
      </View>
      <ScrollView style={styles.content} contentContainerStyle={styles.contentContainer}>
        <PhonePlacementSlide exerciseType={exerciseType} />
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  header: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 10,
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  closeButton: {
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  content: {
    flex: 1,
  },
  contentContainer: {
    paddingTop: 20,
    paddingBottom: 20,
  },
});

export default PhonePlacementGuideScreen;

