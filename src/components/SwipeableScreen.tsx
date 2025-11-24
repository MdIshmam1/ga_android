import React from 'react';
import { GestureDetector, Gesture } from 'react-native-gesture-handler';
import { useNavigation } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { TabParamList } from '../../App';

interface SwipeableScreenProps {
  children: React.ReactNode;
  currentTab: keyof TabParamList;
}

const SwipeableScreen: React.FC<SwipeableScreenProps> = ({ children, currentTab }) => {
  const navigation = useNavigation<BottomTabNavigationProp<TabParamList>>();

  // Define tab order
  const tabOrder: (keyof TabParamList)[] = ['Home', 'Diary', 'Friends', 'Profile', 'More'];

  const currentIndex = tabOrder.indexOf(currentTab);
  const nextTab = currentIndex < tabOrder.length - 1 ? tabOrder[currentIndex + 1] : null;
  const prevTab = currentIndex > 0 ? tabOrder[currentIndex - 1] : null;

  // Swipe gesture: right to left (swipe right) goes to next tab
  const swipeGesture = Gesture.Pan()
    .onEnd((event) => {
      const { translationX, velocityX } = event;
      const swipeThreshold = 50; // Minimum distance to trigger navigation
      const velocityThreshold = 500; // Minimum velocity to trigger navigation

      // Right to left swipe (negative translationX, negative velocityX) -> next tab
      if (translationX < -swipeThreshold || velocityX < -velocityThreshold) {
        if (nextTab) {
          navigation.navigate(nextTab);
        }
      }
      // Left to right swipe (positive translationX, positive velocityX) -> previous tab
      else if (translationX > swipeThreshold || velocityX > velocityThreshold) {
        if (prevTab) {
          navigation.navigate(prevTab);
        }
      }
    });

  return (
    <GestureDetector gesture={swipeGesture}>
      {children}
    </GestureDetector>
  );
};

export default SwipeableScreen;

