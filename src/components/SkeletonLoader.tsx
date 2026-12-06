import React, { useEffect, useRef } from 'react';
import { View, Animated, StyleSheet } from 'react-native';
import { useTheme } from '../theme/useTheme';

export const TrackSkeleton = () => {
  const { colors, spacing, radius } = useTheme();
  const opacity = useRef(new Animated.Value(0.35)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 0.72,
          duration: 750,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0.35,
          duration: 750,
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);

  return (
    <View style={[styles.container, { padding: spacing.md }]}>
      <Animated.View
        style={[
          styles.artwork,
          { backgroundColor: colors.surfaceElevated, borderRadius: radius.md, opacity },
        ]}
      />
      <View style={[styles.infoContainer, { marginLeft: spacing.md }]}>
        <Animated.View
          style={[
            styles.titleLine,
            { backgroundColor: colors.surfaceElevated, borderRadius: radius.sm, opacity },
          ]}
        />
        <Animated.View
          style={[
            styles.artistLine,
            { backgroundColor: colors.surfaceElevated, borderRadius: radius.sm, opacity },
          ]}
        />
      </View>
      <Animated.View
        style={[
          styles.icon,
          { backgroundColor: colors.surfaceElevated, borderRadius: radius.round, opacity },
        ]}
      />
    </View>
  );
};

export const TrackListSkeleton = ({ count = 6 }: { count?: number }) => {
  return (
    <View>
      {Array.from({ length: count }).map((_, i) => (
        <TrackSkeleton key={`skeleton-${i}`} />
      ))}
    </View>
  );
};

export const HomeFeedSkeleton = () => {
  const { colors } = useTheme();
  const opacity = useRef(new Animated.Value(0.35)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 0.72,
          duration: 800,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0.35,
          duration: 800,
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);

  return (
    <View style={styles.homeWrap}>
      {/* Spotlight Hero Skeleton */}
      <Animated.View
        style={[
          styles.heroSkeleton,
          { backgroundColor: colors.surfaceElevated, opacity },
        ]}
      />

      {/* Quick Picks Card Skeleton */}
      <View style={[styles.quickPickSkeletonCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        {[0, 1, 2, 3].map((i) => (
          <View key={i} style={styles.quickRow}>
            <Animated.View style={[styles.artwork, { backgroundColor: colors.surfaceElevated, borderRadius: 12, opacity }]} />
            <View style={styles.infoContainer}>
              <Animated.View style={[styles.titleLine, { backgroundColor: colors.surfaceElevated, borderRadius: 6, opacity }]} />
              <Animated.View style={[styles.artistLine, { backgroundColor: colors.surfaceElevated, borderRadius: 6, opacity }]} />
            </View>
          </View>
        ))}
      </View>

      {/* Albums Row Skeleton */}
      <View style={styles.cardsRow}>
        {[0, 1, 2].map((i) => (
          <View key={i} style={styles.cardCol}>
            <Animated.View style={[styles.albumSkeleton, { backgroundColor: colors.surfaceElevated, opacity }]} />
            <Animated.View style={[styles.cardTitleLine, { backgroundColor: colors.surfaceElevated, opacity }]} />
            <Animated.View style={[styles.cardSubLine, { backgroundColor: colors.surfaceElevated, opacity }]} />
          </View>
        ))}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  artwork: {
    width: 48,
    height: 48,
  },
  infoContainer: {
    flex: 1,
    justifyContent: 'center',
    marginLeft: 12,
  },
  titleLine: {
    width: '68%',
    height: 14,
    marginBottom: 8,
  },
  artistLine: {
    width: '42%',
    height: 11,
  },
  icon: {
    width: 24,
    height: 24,
    marginLeft: 16,
  },
  homeWrap: {
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  heroSkeleton: {
    height: 112,
    borderRadius: 26,
    marginBottom: 20,
  },
  quickPickSkeletonCard: {
    borderRadius: 22,
    borderWidth: 0.75,
    padding: 12,
    gap: 12,
    marginBottom: 24,
  },
  quickRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  cardsRow: {
    flexDirection: 'row',
    gap: 14,
    overflow: 'hidden',
  },
  cardCol: {
    width: 144,
  },
  albumSkeleton: {
    width: 144,
    height: 144,
    borderRadius: 20,
    marginBottom: 10,
  },
  cardTitleLine: {
    width: '80%',
    height: 13,
    borderRadius: 6,
    marginBottom: 6,
  },
  cardSubLine: {
    width: '55%',
    height: 11,
    borderRadius: 6,
  },
});
