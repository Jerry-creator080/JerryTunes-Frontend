import React, { useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Animated,
  PanResponder,
  Vibration,
  Platform,
} from 'react-native';
import { useAudio } from '../context/AudioContext';
import { Artwork } from './Artwork';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useTheme } from '../theme/useTheme';
import { BrandGradient } from './BrandGradient';
import { getMiniPlayerBottomOffset } from '../navigation/MainNavigator';

interface MiniPlayerProps {
  navigationRef?: any;
}

export const MiniPlayer: React.FC<MiniPlayerProps> = ({ navigationRef }) => {
  const {
    currentTrack,
    pause,
    resume,
    retryPlayback,
    playerState,
    isPlaying,
    isBuffering,
    hasNext,
    hasPrevious,
    currentTimeMs,
    durationMs,
    playbackError,
    next,
    previous,
  } = useAudio();

  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const { getGlassStyle, isDark, colors, palette, typography } = useTheme();

  const panX = useRef(new Animated.Value(0)).current;
  const spinAnim = useRef(new Animated.Value(0)).current;
  const nextRef = useRef(next);
  const prevRef = useRef(previous);
  const hasNextRef = useRef(hasNext);
  const hasPrevRef = useRef(hasPrevious);

  useEffect(() => {
    nextRef.current = next;
    prevRef.current = previous;
    hasNextRef.current = hasNext;
    hasPrevRef.current = hasPrevious;
  }, [next, previous, hasNext, hasPrevious]);

  useEffect(() => {
    let loop: Animated.CompositeAnimation | null = null;
    if (isBuffering) {
      loop = Animated.loop(
        Animated.timing(spinAnim, {
          toValue: 1,
          duration: 900,
          useNativeDriver: true,
        })
      );
      loop.start();
    } else {
      spinAnim.setValue(0);
    }
    return () => {
      if (loop) loop.stop();
    };
  }, [isBuffering, spinAnim]);

  const spin = spinAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, gestureState) => {
        return (
          Math.abs(gestureState.dx) > 14 &&
          Math.abs(gestureState.dx) > Math.abs(gestureState.dy) * 1.4
        );
      },
      onMoveShouldSetPanResponderCapture: (_, gestureState) => {
        return (
          Math.abs(gestureState.dx) > 16 &&
          Math.abs(gestureState.dx) > Math.abs(gestureState.dy) * 1.5
        );
      },
      onPanResponderMove: (_, gestureState) => {
        const limit = 80;
        const dx = gestureState.dx;
        const canMove = (dx < 0 && hasNextRef.current) || (dx > 0 && true);
        const factor = canMove ? 1 : 0.35;
        const damped =
          Math.abs(dx) < limit
            ? dx * factor
            : (dx > 0 ? 1 : -1) * (limit + (Math.abs(dx) - limit) * 0.25) * factor;
        panX.setValue(damped);
      },
      onPanResponderRelease: (_, gestureState) => {
        const threshold = 52;
        const swipeLeft = gestureState.dx < -threshold || gestureState.vx < -0.55;
        const swipeRight = gestureState.dx > threshold || gestureState.vx > 0.55;

        if (swipeLeft && hasNextRef.current) {
          if (Platform.OS !== 'web') {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => Vibration.vibrate(10));
          }
          Animated.timing(panX, {
            toValue: -200,
            duration: 130,
            useNativeDriver: true,
          }).start(() => {
            nextRef.current();
            panX.setValue(120);
            Animated.spring(panX, {
              toValue: 0,
              tension: 80,
              friction: 9,
              useNativeDriver: true,
            }).start();
          });
        } else if (swipeRight) {
          if (Platform.OS !== 'web') {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => Vibration.vibrate(10));
          }
          Animated.timing(panX, {
            toValue: 200,
            duration: 130,
            useNativeDriver: true,
          }).start(() => {
            prevRef.current();
            panX.setValue(-120);
            Animated.spring(panX, {
              toValue: 0,
              tension: 80,
              friction: 9,
              useNativeDriver: true,
            }).start();
          });
        } else {
          Animated.spring(panX, {
            toValue: 0,
            tension: 90,
            friction: 8,
            useNativeDriver: true,
          }).start();
        }
      },
      onPanResponderTerminate: () => {
        Animated.spring(panX, {
          toValue: 0,
          tension: 90,
          friction: 8,
          useNativeDriver: true,
        }).start();
      },
    })
  ).current;

  if (!currentTrack) return null;

  const handleOpenNowPlaying = () => {
    if (navigationRef && navigationRef.isReady && navigationRef.isReady()) {
      navigationRef.navigate('NowPlaying');
    } else {
      try {
        navigation.navigate('NowPlaying');
      } catch {
        // Fallback
      }
    }
  };

  const handlePlayPausePress = () => {
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    }
    if (playerState === 'error') {
      retryPlayback();
    } else if (isPlaying || isBuffering) {
      pause();
    } else {
      resume();
    }
  };

  const bottomOffset = getMiniPlayerBottomOffset(insets.bottom);
  const glass = getGlassStyle('bar');
  const progressRatio =
    durationMs > 0 ? Math.max(0, Math.min(1, currentTimeMs / durationMs)) : 0;

  const subtitleText =
    playerState === 'loading'
      ? 'Resolving stream...'
      : playerState === 'buffering'
      ? 'Buffering audio...'
      : playbackError
      ? 'Playback error — tap Play to retry'
      : currentTrack.artist;

  return (
    <View
      style={[
        styles.floatingCard,
        {
          bottom: bottomOffset,
          backgroundColor: glass.backgroundColor,
          borderColor: playbackError ? colors.danger : glass.borderColor,
          borderWidth: glass.borderWidth,
          shadowColor: glass.shadowColor,
          shadowOffset: glass.shadowOffset,
          shadowOpacity: glass.shadowOpacity,
          shadowRadius: glass.shadowRadius,
          elevation: glass.elevation,
        },
      ]}
    >
      {/* Draggable Music Info Area */}
      <View style={styles.touchArea} {...panResponder.panHandlers}>
        <TouchableOpacity
          style={styles.innerRow}
          activeOpacity={0.9}
          onPress={handleOpenNowPlaying}
        >
          <Animated.View
            style={[
              styles.slidingContent,
              {
                transform: [{ translateX: panX }],
              },
            ]}
          >
            <Artwork
              key={currentTrack.id}
              url={currentTrack.artworkUrl}
              size={44}
              style={styles.artwork}
            />

            <View style={styles.info}>
              <Text
                style={[styles.title, { color: colors.text, fontFamily: typography.families.bold }]}
                numberOfLines={1}
              >
                {currentTrack.title}
              </Text>
              <Text
                style={[
                  styles.artist,
                  {
                    color: playbackError ? colors.danger : colors.textSecondary,
                    fontFamily: typography.families.medium,
                  },
                ]}
                numberOfLines={1}
              >
                {subtitleText}
              </Text>
            </View>
          </Animated.View>
        </TouchableOpacity>
      </View>

      {/* 3-Button Controls Row: Previous + Play/Pause + Next */}
      <View style={styles.controls}>
        <TouchableOpacity
          onPress={() => previous()}
          style={styles.iconButton}
          activeOpacity={0.7}
          hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }}
          accessibilityLabel="Previous track"
        >
          <Ionicons name="play-back" size={18} color={colors.text} />
        </TouchableOpacity>

        <TouchableOpacity
          onPress={handlePlayPausePress}
          style={[styles.playPauseBtn, { backgroundColor: colors.primarySurface }]}
          activeOpacity={0.75}
          hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }}
          accessibilityLabel={isPlaying ? 'Pause' : 'Play'}
        >
          {isBuffering && (
            <Animated.View
              style={[
                styles.bufferingRing,
                {
                  borderTopColor: palette.brandPinkStart,
                  borderRightColor: palette.brandPinkEnd,
                  transform: [{ rotate: spin }],
                },
              ]}
            />
          )}
          <Ionicons
            name={playerState === 'error' ? 'refresh' : isPlaying ? 'pause' : 'play'}
            size={isBuffering ? 16 : 19}
            color={
              playbackError
                ? colors.danger
                : isDark
                ? palette.brandRoseSoft
                : palette.brandMagentaDeep
            }
            style={{ marginLeft: isPlaying || playerState === 'error' ? 0 : 2 }}
          />
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => next()}
          style={[styles.iconButton, !hasNext && { opacity: 0.4 }]}
          disabled={!hasNext}
          activeOpacity={0.7}
          hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }}
          accessibilityLabel="Next track"
        >
          <Ionicons name="play-forward" size={18} color={colors.text} />
        </TouchableOpacity>
      </View>

      {/* Live Brand Playback Progress Track */}
      <View style={[styles.progressTrack, { backgroundColor: colors.border }]}>
        <BrandGradient style={[styles.progressFill, { width: `${progressRatio * 100}%` }]} />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  floatingCard: {
    position: 'absolute',
    left: 14,
    right: 14,
    height: 62,
    borderRadius: 22,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 9,
    paddingRight: 8,
    zIndex: 9999,
    overflow: 'hidden',
  },
  touchArea: {
    flex: 1,
    height: '100%',
    justifyContent: 'center',
  },
  innerRow: {
    flex: 1,
    justifyContent: 'center',
  },
  slidingContent: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  artwork: {
    borderRadius: 12,
  },
  info: {
    flex: 1,
    marginLeft: 11,
    marginRight: 6,
    justifyContent: 'center',
  },
  title: {
    fontSize: 13.5,
    fontWeight: '700',
    letterSpacing: -0.25,
  },
  artist: {
    fontSize: 11.5,
    marginTop: 2,
    fontWeight: '500',
  },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingRight: 2,
  },
  playPauseBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  bufferingRing: {
    position: 'absolute',
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  iconButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressTrack: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 2.5,
  },
  progressFill: {
    height: '100%',
  },
});
