import React, { useEffect, useRef } from 'react';
import { View, StyleSheet, Animated, Easing, ViewStyle } from 'react-native';

interface SkeletonLoaderProps {
  width?: number | string;
  height?: number;
  borderRadius?: number;
  style?: ViewStyle;
}

/**
 * Individual skeleton element with shimmer animation
 */
export const SkeletonLoader: React.FC<SkeletonLoaderProps> = ({
  width = '100%',
  height = 20,
  borderRadius = 4,
  style,
}) => {
  const shimmerValue = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const shimmerAnimation = Animated.loop(
      Animated.sequence([
        Animated.timing(shimmerValue, {
          toValue: 1,
          duration: 1000,
          easing: Easing.ease,
          useNativeDriver: true,
        }),
        Animated.timing(shimmerValue, {
          toValue: 0,
          duration: 1000,
          easing: Easing.ease,
          useNativeDriver: true,
        }),
      ])
    );
    shimmerAnimation.start();

    return () => shimmerAnimation.stop();
  }, [shimmerValue]);

  const opacity = shimmerValue.interpolate({
    inputRange: [0, 1],
    outputRange: [0.3, 0.7],
  });

  return (
    <Animated.View
      style={[
        styles.skeleton,
        {
          width,
          height,
          borderRadius,
          opacity,
        },
        style,
      ]}
    />
  );
};

/**
 * Skeleton for profile header section
 */
export const ProfileHeaderSkeleton: React.FC = () => (
  <View style={styles.profileHeader}>
    <SkeletonLoader width={100} height={100} borderRadius={50} />
    <View style={styles.profileHeaderText}>
      <SkeletonLoader width={150} height={24} style={{ marginBottom: 8 }} />
      <SkeletonLoader width={200} height={16} />
    </View>
  </View>
);

/**
 * Skeleton for a stat card
 */
export const StatCardSkeleton: React.FC = () => (
  <View style={styles.statCard}>
    <SkeletonLoader width={40} height={40} borderRadius={20} style={{ marginBottom: 8 }} />
    <SkeletonLoader width={60} height={28} style={{ marginBottom: 4 }} />
    <SkeletonLoader width={80} height={14} />
  </View>
);

/**
 * Skeleton for streak section
 */
export const StreakSkeleton: React.FC = () => (
  <View style={styles.streakContainer}>
    <View style={styles.streakRow}>
      <StatCardSkeleton />
      <StatCardSkeleton />
    </View>
  </View>
);

/**
 * Skeleton for achievement card
 */
export const AchievementCardSkeleton: React.FC = () => (
  <View style={styles.achievementCard}>
    <View style={styles.achievementHeader}>
      <SkeletonLoader width={32} height={32} borderRadius={16} />
      <View style={styles.achievementInfo}>
        <SkeletonLoader width={100} height={18} style={{ marginBottom: 4 }} />
        <SkeletonLoader width={150} height={14} />
      </View>
      <SkeletonLoader width={24} height={24} borderRadius={12} />
    </View>
  </View>
);

/**
 * Skeleton for achievements section (multiple cards)
 */
export const AchievementsSkeleton: React.FC = () => (
  <View style={styles.achievementsSection}>
    <SkeletonLoader width={120} height={22} style={{ marginBottom: 16 }} />
    <AchievementCardSkeleton />
    <AchievementCardSkeleton />
  </View>
);

/**
 * Skeleton for friend list item
 */
export const FriendItemSkeleton: React.FC = () => (
  <View style={styles.friendItem}>
    <SkeletonLoader width={50} height={50} borderRadius={25} />
    <View style={styles.friendInfo}>
      <SkeletonLoader width={120} height={18} style={{ marginBottom: 4 }} />
      <SkeletonLoader width={80} height={14} />
    </View>
    <SkeletonLoader width={80} height={32} borderRadius={16} />
  </View>
);

/**
 * Skeleton for friends list section
 */
export const FriendsListSkeleton: React.FC<{ count?: number }> = ({ count = 3 }) => (
  <View style={styles.friendsList}>
    {Array.from({ length: count }).map((_, index) => (
      <FriendItemSkeleton key={index} />
    ))}
  </View>
);

/**
 * Full profile screen skeleton
 */
export const ProfileScreenSkeleton: React.FC = () => (
  <View style={styles.container}>
    <ProfileHeaderSkeleton />
    <StreakSkeleton />
    <AchievementsSkeleton />
  </View>
);

/**
 * Full friends screen skeleton
 */
export const FriendsScreenSkeleton: React.FC = () => (
  <View style={styles.container}>
    <SkeletonLoader width={180} height={28} style={{ marginBottom: 20 }} />
    <FriendsListSkeleton count={5} />
  </View>
);

const styles = StyleSheet.create({
  skeleton: {
    backgroundColor: '#E1E9EE',
  },
  container: {
    padding: 16,
  },
  profileHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 24,
  },
  profileHeaderText: {
    marginLeft: 16,
    flex: 1,
  },
  statCard: {
    flex: 1,
    backgroundColor: '#F8F9FA',
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    marginHorizontal: 4,
  },
  streakContainer: {
    marginBottom: 24,
  },
  streakRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  achievementCard: {
    backgroundColor: '#F8F9FA',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
  },
  achievementHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  achievementInfo: {
    flex: 1,
    marginLeft: 12,
  },
  achievementsSection: {
    marginBottom: 24,
  },
  friendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8F9FA',
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
  },
  friendInfo: {
    flex: 1,
    marginLeft: 12,
  },
  friendsList: {
    gap: 8,
  },
});

export default SkeletonLoader;

