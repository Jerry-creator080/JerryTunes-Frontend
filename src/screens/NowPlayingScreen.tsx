import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Dimensions, FlatList, Alert, Animated, PanResponder, ActivityIndicator, Platform } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useAudio } from '../context/AudioContext';
import { useLibrary } from '../context/LibraryContext';
import { useSleepTimer } from '../context/SleepTimerContext';
import { useOffline } from '../context/OfflineContext';
import { useAudioSettings } from '../context/AudioSettingsContext';
import { SleepTimerModal } from '../components/SleepTimerModal';
import { ActionSheet } from '../components/ActionSheet';
import { Artwork } from '../components/Artwork';
import { QueueItemRow } from '../components/QueueItemRow';
import Slider from '@react-native-community/slider';
import { Ionicons, MaterialIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { LyricsView } from '../components/LyricsView';
import { useTheme } from '../theme/useTheme';
import { palette } from '../theme/colors';
import { BrandGradient } from '../components/BrandGradient';

const { width, height: SCREEN_HEIGHT } = Dimensions.get('window');
const ARTWORK_SIZE = Math.min(width - 56, 340);

const parseDurationToMs = (durationStr: string): number => {
  if (!durationStr) return 0;
  const parts = durationStr.split(':').map(Number);
  if (parts.some(isNaN)) return 0;
  if (parts.length === 2) {
    return (parts[0] * 60 + parts[1]) * 1000;
  } else if (parts.length === 3) {
    return (parts[0] * 3600 + parts[1] * 60 + parts[2]) * 1000;
  }
  return 0;
};

export const NowPlayingScreen = () => {
  const {
    currentTrack,
    player,
    playerState,
    isResolving,
    isPlaying,
    isBuffering,
    hasNext,
    currentTimeMs,
    durationMs,
    playbackError,
    playbackContext,
    upcomingTracks,
    autoplay,
    setAutoplay,
    pause,
    resume,
    retryPlayback,
    seek,
    next,
    previous,
    playTrack,
    clearQueue,
    removeFromQueue,
    reorderQueue,
    restoreQueueState,
    getQueueSnapshot,
    shuffleMode,
    repeatMode,
    toggleShuffle,
    toggleRepeat,
  } = useAudio();

  const [localTrackId, setLocalTrackId] = useState(currentTrack?.id);
  const [staleLock, setStaleLock] = useState(false);
  const [viewMode, setViewMode] = useState<'artwork' | 'lyrics' | 'queue'>('artwork');
  const [draggingQueueIndex, setDraggingQueueIndex] = useState<number | null>(null);
  const [volume, setVolume] = useState(() => {
    try {
      return typeof player.volume === 'number' ? player.volume : 1.0;
    } catch {
      return 1.0;
    }
  });

  const [isScrubbing, setIsScrubbing] = useState(false);
  const [scrubPosition, setScrubPosition] = useState(0);

  const [undoAction, setUndoAction] = useState<{
    type: 'clear' | 'remove';
    snapshot: ReturnType<typeof getQueueSnapshot>;
    timer?: any;
  } | null>(null);

  const { isFavorite, toggleFavorite } = useLibrary();
  const { remainingMinutes, isEndOfTrack, timerEndMs } = useSleepTimer();
  const { isDownloaded, isDownloading, downloadTrack, deleteTrack } = useOffline();
  const { streamingQuality, equalizerPreset, getQualityLabel, getPresetLabel } = useAudioSettings();
  const { colors, palette, typography, isDark } = useTheme();
  const accentTextColor = isDark ? palette.brandRoseSoft : palette.brandMagentaDeep;

  const [showOptionsSheet, setShowOptionsSheet] = useState(false);
  const [showSleepTimerModal, setShowSleepTimerModal] = useState(false);

  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();

  // Gesture animations: panY (swipe down to collapse) & swipeX (swipe left/right to skip track)
  const panY = useRef(new Animated.Value(0)).current;
  const swipeX = useRef(new Animated.Value(0)).current;
  const nextRef = useRef(next);
  const previousRef = useRef(previous);
  const hasNextRef = useRef(hasNext);
  const goBackRef = useRef(() => navigation.goBack());

  useEffect(() => {
    panY.setValue(0);
    swipeX.setValue(0);
  }, [panY, swipeX]);

  useEffect(() => {
    nextRef.current = next;
    previousRef.current = previous;
    hasNextRef.current = hasNext;
    goBackRef.current = () => navigation.goBack();
  }, [next, previous, hasNext, navigation]);

  // Header vertical swipe-down responder (works in Artwork, Lyrics, and Queue modes)
  const headerPanResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) =>
        g.dy > 10 && Math.abs(g.dy) > Math.abs(g.dx) * 1.2,
      onPanResponderMove: (_, g) => {
        if (g.dy > 0) {
          panY.setValue(g.dy);
        }
      },
      onPanResponderRelease: (_, g) => {
        if (g.dy > 80 || g.vy > 0.65) {
          Animated.timing(panY, {
            toValue: SCREEN_HEIGHT,
            duration: 160,
            useNativeDriver: true,
          }).start(() => {
            goBackRef.current();
          });
        } else {
          Animated.spring(panY, {
            toValue: 0,
            tension: 90,
            friction: 10,
            useNativeDriver: true,
          }).start();
        }
      },
      onPanResponderTerminate: () => {
        Animated.spring(panY, {
          toValue: 0,
          tension: 90,
          friction: 10,
          useNativeDriver: true,
        }).start();
      },
    })
  ).current;

  // Artwork area responder: handles swipe-down to collapse AND swipe-left/right to change track
  const activeGestureAxisRef = useRef<'none' | 'x' | 'y'>('none');
  const artworkPanResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => {
        const absX = Math.abs(g.dx);
        const absY = Math.abs(g.dy);
        if (g.dy > 14 && absY > absX * 1.3) {
          activeGestureAxisRef.current = 'y';
          return true;
        }
        if (absX > 14 && absX > absY * 1.3) {
          activeGestureAxisRef.current = 'x';
          return true;
        }
        return false;
      },
      onPanResponderGrant: () => {
        // Keep axis determined in onMoveShouldSetPanResponder
      },
      onPanResponderMove: (_, g) => {
        if (activeGestureAxisRef.current === 'y') {
          if (g.dy > 0) panY.setValue(g.dy);
        } else if (activeGestureAxisRef.current === 'x') {
          const limit = 120;
          const dx = g.dx;
          const factor = dx < 0 && !hasNextRef.current ? 0.35 : 1;
          const damped =
            Math.abs(dx) < limit
              ? dx * factor
              : (dx > 0 ? 1 : -1) * (limit + (Math.abs(dx) - limit) * 0.35) * factor;
          swipeX.setValue(damped);
        }
      },
      onPanResponderRelease: (_, g) => {
        const axis = activeGestureAxisRef.current;
        activeGestureAxisRef.current = 'none';

        if (axis === 'y') {
          if (g.dy > 90 || g.vy > 0.65) {
            Animated.timing(panY, {
              toValue: SCREEN_HEIGHT,
              duration: 160,
              useNativeDriver: true,
            }).start(() => {
              goBackRef.current();
            });
          } else {
            Animated.spring(panY, {
              toValue: 0,
              tension: 90,
              friction: 10,
              useNativeDriver: true,
            }).start();
          }
          return;
        }

        if (axis === 'x') {
          if ((g.dx < -60 || g.vx < -0.6) && hasNextRef.current) {
            Animated.timing(swipeX, {
              toValue: -width,
              duration: 140,
              useNativeDriver: true,
            }).start(() => {
              nextRef.current();
              swipeX.setValue(width * 0.35);
              Animated.spring(swipeX, {
                toValue: 0,
                tension: 80,
                friction: 10,
                useNativeDriver: true,
              }).start();
            });
          } else if (g.dx > 60 || g.vx > 0.6) {
            Animated.timing(swipeX, {
              toValue: width,
              duration: 140,
              useNativeDriver: true,
            }).start(() => {
              previousRef.current();
              swipeX.setValue(-width * 0.35);
              Animated.spring(swipeX, {
                toValue: 0,
                tension: 80,
                friction: 10,
                useNativeDriver: true,
              }).start();
            });
          } else {
            Animated.spring(swipeX, {
              toValue: 0,
              tension: 90,
              friction: 9,
              useNativeDriver: true,
            }).start();
          }
        }
      },
      onPanResponderTerminate: () => {
        activeGestureAxisRef.current = 'none';
        Animated.parallel([
          Animated.spring(panY, { toValue: 0, tension: 90, friction: 10, useNativeDriver: true }),
          Animated.spring(swipeX, { toValue: 0, tension: 90, friction: 10, useNativeDriver: true }),
        ]).start();
      },
    })
  ).current;

  const navigateFromModal = (screenName: string, params?: any) => {
    const state = navigation.getState?.();
    const tabsRoute = state?.routes?.find((r: any) => r.name === 'Tabs');
    const activeTabName =
      tabsRoute?.state?.routeNames?.[tabsRoute.state.index ?? 0] || 'HomeTab';

    navigation.goBack();
    setTimeout(() => {
      navigation.navigate('Tabs', {
        screen: activeTabName,
        params: {
          screen: screenName,
          params,
        },
      });
    }, 60);
  };

  useEffect(() => {
    return () => {
      if (undoAction?.timer) clearTimeout(undoAction.timer);
    };
  }, [undoAction]);

  const handleClearWithUndo = () => {
    if (upcomingTracks.length === 0) return;
    const snapshot = getQueueSnapshot();
    clearQueue();
    if (undoAction?.timer) clearTimeout(undoAction.timer);
    const timer = setTimeout(() => {
      setUndoAction(null);
    }, 6000);
    setUndoAction({ type: 'clear', snapshot, timer });
  };

  const handleRemoveWithUndo = (index: number) => {
    const snapshot = getQueueSnapshot();
    removeFromQueue(index);
    if (undoAction?.timer) clearTimeout(undoAction.timer);
    const timer = setTimeout(() => {
      setUndoAction(null);
    }, 6000);
    setUndoAction({ type: 'remove', snapshot, timer });
  };

  const handleUndo = () => {
    if (!undoAction) return;
    if (undoAction.timer) clearTimeout(undoAction.timer);
    restoreQueueState(undoAction.snapshot);
    setUndoAction(null);
  };

  useEffect(() => {
    if (currentTrack?.id !== localTrackId) {
      setLocalTrackId(currentTrack?.id);
      setStaleLock(true);
    }
  }, [currentTrack?.id, localTrackId]);

  useEffect(() => {
    if (staleLock && currentTimeMs < 1000) {
      setStaleLock(false);
    }
  }, [currentTimeMs, staleLock]);

  const position = isResolving || staleLock ? 0 : currentTimeMs;
  const parsedDuration = currentTrack?.duration ? parseDurationToMs(currentTrack.duration) : 0;
  const duration = parsedDuration > 0 ? parsedDuration : durationMs;
  const displayPosition = isScrubbing ? scrubPosition : position;

  const isFav = currentTrack ? isFavorite(currentTrack.id) : false;

  if (!currentTrack) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background, paddingTop: insets.top, justifyContent: 'center', alignItems: 'center' }]}>
        <Text style={{ color: colors.text, fontSize: 16, marginBottom: 16 }}>No track playing</Text>
        <TouchableOpacity
          style={[styles.retryPillBtn, { backgroundColor: colors.primary }]}
          onPress={() => navigation.goBack()}
        >
          <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>Close</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const formatTime = (ms: number) => {
    const totalSeconds = Math.floor(Math.max(0, ms) / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes}:${seconds < 10 ? '0' : ''}${seconds}`;
  };

  const handleRewind10 = async () => {
    const target = Math.max(0, displayPosition - 10000);
    setScrubPosition(target);
    await seek(target);
  };

  const handleForward10 = async () => {
    const target = Math.min(duration > 0 ? duration : displayPosition + 10000, displayPosition + 10000);
    setScrubPosition(target);
    await seek(target);
  };

  const handleVolumeChange = (val: number) => {
    setVolume(val);
    try {
      player.volume = val;
    } catch (e) {
      // Ignored
    }
  };

  const isCurrentDownloaded = isDownloaded(currentTrack.id, 'mp3');
  const isCurrentDownloading = isDownloading(currentTrack.id, 'mp3');

  const playerOptions = [
    {
      label:
        timerEndMs || isEndOfTrack
          ? `Sleep Timer: ${isEndOfTrack ? 'End of Song' : `${remainingMinutes}m left`}`
          : 'Set Sleep Timer',
      onPress: () => setShowSleepTimerModal(true),
    },
    {
      label: `Audio Quality: ${getQualityLabel(streamingQuality)}`,
      onPress: () => navigateFromModal('Settings'),
    },
    {
      label: `Sound Profile: ${getPresetLabel(equalizerPreset)}`,
      onPress: () => navigateFromModal('Settings'),
    },
    ...(currentTrack?.album
      ? [
          {
            label: `Go to Album: ${currentTrack.album}`,
            onPress: () =>
              navigateFromModal('AlbumDetail', {
                albumId: undefined,
                albumData: {
                  title: currentTrack.album,
                  artist: currentTrack.artist,
                  artworkUrl: currentTrack.artworkUrl,
                },
              }),
          },
        ]
      : []),
    ...(currentTrack?.artist
      ? [
          {
            label: `Go to Artist: ${currentTrack.artist}`,
            onPress: () =>
              navigateFromModal('Artist', {
                artistName: currentTrack.artist,
                channelId: currentTrack.channelId,
              }),
          },
        ]
      : []),
    {
      label: isCurrentDownloading
        ? 'Downloading Audio (MP3)...'
        : isCurrentDownloaded
        ? 'Remove Offline Audio (MP3)'
        : 'Download Track (MP3)',
      onPress: () => {
        if (isCurrentDownloaded) {
          Alert.alert('Remove Download', `Remove "${currentTrack.title}" from offline storage?`, [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Remove', style: 'destructive', onPress: () => deleteTrack(currentTrack.id, 'mp3') },
          ]);
        } else {
          downloadTrack(currentTrack, 'mp3');
        }
      },
      destructive: isCurrentDownloaded,
    },
    {
      label: 'Watch Music Video',
      onPress: () => navigation.navigate('Video', { track: currentTrack }),
    },
  ];

  return (
    <Animated.View
      style={[
        styles.container,
        {
          backgroundColor: colors.background,
          paddingTop: insets.top + 6,
          paddingBottom: insets.bottom + 8,
          transform: [{ translateY: panY }],
        },
      ]}
    >
      {/* Top Header Bar (Swipe Down Handle) */}
      <View style={styles.topHeader} {...headerPanResponder.panHandlers}>
        <TouchableOpacity
          style={[styles.circleBtn, { backgroundColor: colors.pillBackground }]}
          onPress={() => navigation.goBack()}
          activeOpacity={0.7}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Ionicons name="chevron-down" size={22} color={colors.text} />
        </TouchableOpacity>

        {timerEndMs || isEndOfTrack ? (
          <TouchableOpacity
            style={styles.sleepTimerHeaderPill}
            onPress={() => setShowSleepTimerModal(true)}
            activeOpacity={0.7}
          >
            <Ionicons name="moon" size={13} color={palette.amber} style={{ marginRight: 4 }} />
            <Text style={styles.sleepTimerHeaderText}>
              {isEndOfTrack ? 'End of Song' : `${remainingMinutes}m left`}
            </Text>
          </TouchableOpacity>
        ) : (
          <View style={[styles.dragPill, { backgroundColor: colors.border }]} />
        )}

        <TouchableOpacity
          style={[styles.circleBtn, { backgroundColor: colors.pillBackground }]}
          onPress={() => setShowOptionsSheet(true)}
          activeOpacity={0.7}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Ionicons name="ellipsis-horizontal" size={20} color={colors.text} />
        </TouchableOpacity>
      </View>

      {/* Main Middle Content: Artwork | Lyrics | Queue */}
      <View style={styles.middleContent}>
        {viewMode === 'artwork' ? (
          <View style={styles.artworkWrapper} {...artworkPanResponder.panHandlers}>
            {/* Ambient Brand Glow Backdrop */}
            <View
              style={[
                styles.ambientMeshGlow,
                { backgroundColor: colors.ambientGlow },
              ]}
              pointerEvents="none"
            />

            <Animated.View
              style={[
                styles.artworkContainer,
                { transform: [{ translateX: swipeX }] },
              ]}
            >
              <Artwork
                key={currentTrack.id}
                url={currentTrack.artworkUrl}
                size={ARTWORK_SIZE}
                style={styles.artwork}
              />
            </Animated.View>

            <View style={styles.trackInfoRow}>
              <View style={styles.trackTitleCol}>
                <Text style={[styles.songTitle, { color: colors.text, fontFamily: typography.families.bold }]} numberOfLines={1}>
                  {currentTrack.title}
                </Text>
                <TouchableOpacity
                  onPress={() =>
                    currentTrack.artist &&
                    navigateFromModal('Artist', {
                      artistName: currentTrack.artist,
                      channelId: currentTrack.channelId,
                    })
                  }
                  disabled={!currentTrack.artist}
                  activeOpacity={0.7}
                >
                  <Text
                    style={[
                      styles.artistName,
                      { color: playbackError ? colors.danger : colors.textSecondary },
                    ]}
                    numberOfLines={1}
                  >
                    {playerState === 'loading'
                      ? 'Resolving stream...'
                      : playerState === 'buffering'
                      ? 'Buffering audio...'
                      : playbackError
                      ? 'Playback error — tap Retry below'
                      : currentTrack.artist}
                  </Text>
                </TouchableOpacity>
                <View style={styles.badgeRow}>
                  <View
                    style={[
                      styles.qualityPill,
                      { backgroundColor: colors.primarySurface, borderColor: colors.primaryBorder },
                    ]}
                  >
                    <Ionicons
                      name="musical-notes"
                      size={10}
                      color={accentTextColor}
                      style={{ marginRight: 4 }}
                    />
                    <Text
                      style={[
                        styles.qualityPillText,
                        { color: accentTextColor },
                      ]}
                    >
                      {isCurrentDownloaded
                        ? 'OFFLINE • MP3'
                        : `${streamingQuality.toUpperCase()} • ${
                            streamingQuality === 'ultra'
                              ? '320k'
                              : streamingQuality === 'high'
                              ? '256k'
                              : '128k'
                          }`}
                    </Text>
                  </View>
                  {equalizerPreset !== 'flat' && (
                    <View
                      style={[
                        styles.eqPill,
                        { backgroundColor: colors.pillBackground, borderColor: colors.border },
                      ]}
                    >
                      <Text style={[styles.eqPillText, { color: colors.textSecondary }]}>
                        {getPresetLabel(equalizerPreset)}
                      </Text>
                    </View>
                  )}
                </View>
              </View>

              <TouchableOpacity
                style={styles.heartBtn}
                onPress={() => toggleFavorite(currentTrack)}
                activeOpacity={0.7}
                hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                accessibilityRole="button"
                accessibilityLabel={isFav ? 'Remove from favorites' : 'Add to favorites'}
              >
                <Ionicons
                  name={isFav ? 'heart' : 'heart-outline'}
                  size={28}
                  color={isFav ? colors.primary : colors.text}
                />
              </TouchableOpacity>
            </View>
          </View>
        ) : viewMode === 'lyrics' ? (
          <View style={styles.subViewContainer}>
            <View style={[styles.compactHeader, { borderBottomColor: colors.border }]}>
              <Artwork url={currentTrack.artworkUrl} size={44} style={styles.compactArt} />
              <View style={styles.compactTitleCol}>
                <Text style={[styles.compactSongTitle, { color: colors.text }]} numberOfLines={1}>
                  {currentTrack.title}
                </Text>
                <Text style={[styles.compactArtistName, { color: colors.textSecondary }]} numberOfLines={1}>
                  {currentTrack.artist}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => toggleFavorite(currentTrack)}
                style={styles.compactHeartBtn}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Ionicons
                  name={isFav ? 'heart' : 'heart-outline'}
                  size={22}
                  color={isFav ? colors.primary : colors.text}
                />
              </TouchableOpacity>
            </View>

            <View style={styles.lyricsArea}>
              <LyricsView
                title={currentTrack.title}
                artist={currentTrack.artist}
                duration={duration}
                currentTimeMs={displayPosition}
                onSeek={seekMs => seek(seekMs)}
              />
            </View>
          </View>
        ) : (
          <View style={styles.subViewContainer}>
            <View style={[styles.compactHeader, { borderBottomColor: colors.border }]}>
              <Artwork url={currentTrack.artworkUrl} size={44} style={styles.compactArt} />
              <View style={styles.compactTitleCol}>
                <Text style={[styles.compactSongTitle, { color: colors.text }]} numberOfLines={1}>
                  {currentTrack.title}
                </Text>
                <Text style={[styles.compactArtistName, { color: colors.textSecondary }]} numberOfLines={1}>
                  {currentTrack.artist}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => toggleFavorite(currentTrack)}
                style={styles.compactHeartBtn}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Ionicons
                  name={isFav ? 'heart' : 'heart-outline'}
                  size={22}
                  color={isFav ? colors.primary : colors.text}
                />
              </TouchableOpacity>
            </View>

            <View style={styles.queueActionsRow}>
              <TouchableOpacity
                style={[
                  styles.actionPill,
                  { backgroundColor: colors.pillBackground },
                  shuffleMode && { backgroundColor: colors.primary },
                ]}
                onPress={toggleShuffle}
                activeOpacity={0.7}
              >
                <Ionicons
                  name="shuffle"
                  size={18}
                  color={shuffleMode ? '#FFFFFF' : colors.text}
                />
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.actionPill,
                  { backgroundColor: colors.pillBackground },
                  repeatMode !== 'none' && { backgroundColor: colors.primary },
                ]}
                onPress={toggleRepeat}
                activeOpacity={0.7}
              >
                <Ionicons
                  name={repeatMode === 'one' ? 'repeat-outline' : 'repeat'}
                  size={18}
                  color={repeatMode !== 'none' ? '#FFFFFF' : colors.text}
                />
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.actionPill,
                  { backgroundColor: colors.pillBackground },
                  autoplay && { backgroundColor: colors.primary },
                ]}
                onPress={() => setAutoplay(!autoplay)}
                activeOpacity={0.7}
              >
                <Ionicons
                  name="infinite"
                  size={18}
                  color={autoplay ? '#FFFFFF' : colors.text}
                />
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.actionPill, { backgroundColor: colors.pillBackground }]}
                onPress={() => setShowOptionsSheet(true)}
                activeOpacity={0.7}
              >
                <Ionicons name="options-outline" size={18} color={colors.text} />
              </TouchableOpacity>

              <View style={{ flex: 1 }} />

              <TouchableOpacity onPress={handleClearWithUndo} style={styles.clearBtn}>
                <Text style={[styles.clearBtnText, { color: colors.textSecondary }]}>Clear</Text>
              </TouchableOpacity>
            </View>

            {undoAction && (
              <View
                style={[
                  styles.undoToast,
                  { backgroundColor: colors.surfaceElevated, borderColor: colors.border },
                ]}
              >
                <Ionicons
                  name="arrow-undo-circle"
                  size={20}
                  color={colors.primary}
                  style={{ marginRight: 8 }}
                />
                <Text style={[styles.undoText, { color: colors.text }]}>
                  {undoAction.type === 'clear' ? 'Queue cleared' : 'Song removed'}
                </Text>
                <TouchableOpacity onPress={handleUndo} style={styles.undoButton}>
                  <Text style={[styles.undoButtonText, { color: accentTextColor }]}>Undo</Text>
                </TouchableOpacity>
              </View>
            )}

            <View style={styles.queueSectionHeader}>
              <Text style={[styles.queueSectionTitle, { color: colors.text }]}>
                Up Next ({upcomingTracks.length})
              </Text>
            </View>

            <FlatList
              data={upcomingTracks}
              keyExtractor={(item, index) => `${item.id}-${index}`}
              scrollEnabled={draggingQueueIndex === null}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.queueListContent}
              renderItem={({ item, index }) => (
                <QueueItemRow
                  item={item}
                  index={index}
                  totalCount={upcomingTracks.length}
                  isDragging={draggingQueueIndex === index}
                  onPress={() => playTrack(item, playbackContext || undefined)}
                  onRemove={(idx) => handleRemoveWithUndo(idx)}
                  onDragStart={(idx) => setDraggingQueueIndex(idx)}
                  onDragMove={() => {}}
                  onDragEnd={(fromIdx, toIdx) => {
                    setDraggingQueueIndex(null);
                    if (fromIdx !== toIdx) {
                      reorderQueue(fromIdx, toIdx);
                    }
                  }}
                />
              )}
              ListEmptyComponent={
                <View style={styles.emptyQueueBox}>
                  <Text style={[styles.emptyQueueText, { color: colors.textSecondary }]}>
                    No upcoming tracks in queue
                  </Text>
                </View>
              }
            />
          </View>
        )}
      </View>

      {/* Lower Controls Area: Error Banner, Scrubber, 5 Buttons, Volume, 3 Actions */}
      <View style={styles.bottomControlsArea}>
        {playbackError && (
          <View style={styles.errorBanner}>
            <Ionicons name="alert-circle" size={16} color={colors.danger} style={{ marginRight: 8 }} />
            <Text style={styles.errorBannerText} numberOfLines={2}>
              {playbackError}
            </Text>
            <TouchableOpacity onPress={retryPlayback} style={styles.errorRetryBtn} activeOpacity={0.8}>
              <Text style={styles.errorRetryText}>Retry</Text>
            </TouchableOpacity>
          </View>
        )}
        <View style={styles.scrubberContainer}>
          <Slider
            style={styles.slider}
            minimumValue={0}
            maximumValue={duration > 0 ? duration : 1}
            value={Math.min(displayPosition, duration > 0 ? duration : 1)}
            onValueChange={val => {
              if (!isScrubbing) setIsScrubbing(true);
              setScrubPosition(val);
            }}
            onSlidingComplete={async val => {
              setScrubPosition(val);
              await seek(val);
              setTimeout(() => {
                setIsScrubbing(false);
              }, 500);
            }}
            minimumTrackTintColor={colors.primary}
            maximumTrackTintColor={colors.border}
            thumbTintColor={isDark ? palette.brandRoseSoft : colors.primary}
          />
          <View style={styles.timeRow}>
            <Text style={[styles.timeLabel, { color: colors.textMuted }]}>{formatTime(displayPosition)}</Text>
            <Text style={[styles.timeLabel, { color: colors.textMuted }]}>
              -{formatTime(Math.max(0, duration - displayPosition))}
            </Text>
          </View>
        </View>

        <View style={styles.controlsRow}>
          <TouchableOpacity
            onPress={handleRewind10}
            style={styles.controlSubBtn}
            activeOpacity={0.7}
            accessibilityLabel="Rewind 10 seconds"
          >
            <MaterialIcons name="replay-10" size={30} color={colors.text} />
          </TouchableOpacity>

          <TouchableOpacity
            onPress={previous}
            style={styles.controlSubBtn}
            activeOpacity={0.7}
            accessibilityLabel="Previous track"
          >
            <Ionicons name="play-skip-back" size={28} color={colors.text} />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.largePlayBtnWrap}
            onPress={() => {
              if (Platform.OS !== 'web') {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
              }
              if (playerState === 'error') retryPlayback();
              else if (isPlaying || isBuffering) pause();
              else resume();
            }}
            activeOpacity={0.85}
            accessibilityLabel={isPlaying ? 'Pause' : 'Play'}
          >
            <BrandGradient horizontal={false} style={styles.largePlayBtn}>
              {isBuffering ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Ionicons
                  name={playerState === 'error' ? 'refresh' : isPlaying ? 'pause' : 'play'}
                  size={34}
                  color="#FFFFFF"
                  style={{ marginLeft: isPlaying || playerState === 'error' ? 0 : 3 }}
                />
              )}
            </BrandGradient>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={next}
            disabled={!hasNext}
            style={[styles.controlSubBtn, !hasNext && { opacity: 0.4 }]}
            activeOpacity={0.7}
            accessibilityLabel="Next track"
          >
            <Ionicons name="play-skip-forward" size={28} color={colors.text} />
          </TouchableOpacity>

          <TouchableOpacity
            onPress={handleForward10}
            style={styles.controlSubBtn}
            activeOpacity={0.7}
            accessibilityLabel="Skip forward 10 seconds"
          >
            <MaterialIcons name="forward-10" size={30} color={colors.text} />
          </TouchableOpacity>
        </View>

        <View style={styles.volumeRow}>
          <Ionicons name="volume-low" size={17} color={colors.textMuted} />
          <Slider
            style={styles.volumeSlider}
            minimumValue={0}
            maximumValue={1}
            value={volume}
            onValueChange={handleVolumeChange}
            minimumTrackTintColor={colors.primary}
            maximumTrackTintColor={colors.border}
            thumbTintColor={isDark ? palette.brandRoseSoft : colors.primary}
          />
          <Ionicons name="volume-high" size={17} color={colors.textMuted} />
        </View>

        <View style={styles.bottomActionsRow}>
          <TouchableOpacity
            style={[
              styles.actionBtn,
              viewMode === 'lyrics' && {
                backgroundColor: colors.primary,
              },
            ]}
            onPress={() => setViewMode(viewMode === 'lyrics' ? 'artwork' : 'lyrics')}
            activeOpacity={0.7}
            accessibilityLabel="Toggle lyrics view"
          >
            <Ionicons
              name="chatbubble-ellipses"
              size={20}
              color={viewMode === 'lyrics' ? '#FFFFFF' : colors.textSecondary}
            />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.actionBtn}
            onPress={() => navigation.navigate('Video', { track: currentTrack })}
            activeOpacity={0.7}
            accessibilityLabel="Watch music video"
          >
            <Ionicons name="videocam-outline" size={22} color={colors.textSecondary} />
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.actionBtn,
              viewMode === 'queue' && {
                backgroundColor: colors.primary,
              },
            ]}
            onPress={() => setViewMode(viewMode === 'queue' ? 'artwork' : 'queue')}
            activeOpacity={0.7}
            accessibilityLabel="Toggle queue view"
          >
            <Ionicons
              name="list"
              size={22}
              color={viewMode === 'queue' ? '#FFFFFF' : colors.textSecondary}
            />
          </TouchableOpacity>
        </View>
      </View>

      <ActionSheet
        visible={showOptionsSheet}
        title={currentTrack?.title}
        options={playerOptions}
        onClose={() => setShowOptionsSheet(false)}
      />

      <SleepTimerModal
        visible={showSleepTimerModal}
        onClose={() => setShowSleepTimerModal(false)}
      />
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#121214',
    paddingHorizontal: 20,
    justifyContent: 'space-between',
  },
  retryPillBtn: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 24,
    paddingVertical: 10,
    borderRadius: 20,
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 44,
    zIndex: 20,
  },
  circleBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dragPill: {
    width: 36,
    height: 5,
    borderRadius: 3,
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
  },
  sleepTimerHeaderPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 149, 0, 0.16)',
    borderWidth: 0.5,
    borderColor: 'rgba(255, 149, 0, 0.35)',
  },
  sleepTimerHeaderText: {
    color: '#FF9500',
    fontSize: 12,
    fontWeight: '700',
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 6,
    flexWrap: 'wrap',
  },
  qualityPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    marginRight: 6,
    borderWidth: 0.5,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  qualityPillText: {
    color: '#D4D4D8',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  eqPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 0.5,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  eqPillText: {
    color: '#A1A1AA',
    fontSize: 10,
    fontWeight: '600',
  },
  middleContent: {
    flex: 1,
    justifyContent: 'center',
    marginVertical: 10,
  },
  artworkWrapper: {
    alignItems: 'center',
    width: '100%',
    position: 'relative',
  },
  ambientMeshGlow: {
    position: 'absolute',
    top: 10,
    width: ARTWORK_SIZE - 8,
    height: ARTWORK_SIZE - 8,
    borderRadius: (ARTWORK_SIZE - 8) / 2,
  },
  artworkContainer: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.55,
    shadowRadius: 24,
    elevation: 12,
  },
  artwork: {
    borderRadius: 24,
  },
  trackInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    marginTop: 24,
    paddingHorizontal: 4,
    zIndex: 10,
  },
  trackTitleCol: {
    flex: 1,
    marginRight: 12,
  },
  songTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: -0.3,
  },
  artistName: {
    fontSize: 16,
    fontWeight: '500',
    color: '#9E9EA4',
    marginTop: 4,
  },
  heartBtn: {
    padding: 8,
    zIndex: 15,
  },
  subViewContainer: {
    flex: 1,
    width: '100%',
  },
  compactHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255, 255, 255, 0.1)',
  },
  compactArt: {
    borderRadius: 8,
  },
  compactTitleCol: {
    flex: 1,
    marginLeft: 12,
    marginRight: 8,
  },
  compactSongTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  compactArtistName: {
    fontSize: 13,
    color: '#9E9EA4',
    marginTop: 2,
  },
  compactHeartBtn: {
    padding: 6,
  },
  lyricsArea: {
    flex: 1,
  },
  queueActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 12,
  },
  actionPill: {
    width: 40,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionPillActive: {
    backgroundColor: '#FFFFFF',
  },
  clearBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  clearBtnText: {
    color: '#A1A1AA',
    fontSize: 13,
    fontWeight: '600',
  },
  undoToast: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#27272A',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginVertical: 8,
    borderWidth: 0.5,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  undoText: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '500',
  },
  undoButton: {
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  undoButtonText: {
    fontSize: 13,
    fontWeight: '700',
  },
  queueSectionHeader: {
    paddingVertical: 6,
  },
  queueSectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: 0.3,
  },
  queueListContent: {
    paddingBottom: 16,
  },
  queueItemContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255, 255, 255, 0.05)',
  },
  queueItemRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
  },
  queueItemArt: {
    borderRadius: 6,
  },
  queueItemInfo: {
    flex: 1,
    marginLeft: 12,
    marginRight: 8,
  },
  queueItemTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  queueItemArtist: {
    fontSize: 12,
    color: '#9E9EA4',
    marginTop: 2,
  },
  queueItemActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingLeft: 4,
  },
  queueControlBtn: {
    padding: 6,
  },
  emptyQueueBox: {
    paddingVertical: 24,
    alignItems: 'center',
  },
  emptyQueueText: {
    color: '#71717A',
    fontSize: 13,
  },
  bottomControlsArea: {
    width: '100%',
    paddingTop: 8,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 69, 58, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255, 69, 58, 0.45)',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 8,
  },
  errorBannerText: {
    flex: 1,
    color: '#FCA5A5',
    fontSize: 12,
    fontWeight: '500',
    marginRight: 8,
  },
  errorRetryBtn: {
    backgroundColor: '#FF453A',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 10,
  },
  errorRetryText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  scrubberContainer: {
    width: '100%',
    marginBottom: 12,
  },
  slider: {
    width: '100%',
    height: 30,
  },
  timeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
    marginTop: -4,
  },
  timeLabel: {
    fontSize: 12,
    fontWeight: '500',
    color: '#8E8E93',
    fontVariant: ['tabular-nums'],
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 6,
    marginVertical: 4,
  },
  controlSubBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  largePlayBtnWrap: {
    shadowColor: palette.brandPinkStart,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 14,
    elevation: 10,
  },
  largePlayBtn: {
    width: 70,
    height: 70,
    borderRadius: 35,
    alignItems: 'center',
    justifyContent: 'center',
  },
  volumeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    marginTop: 12,
    marginBottom: 8,
  },
  volumeSlider: {
    flex: 1,
    marginHorizontal: 10,
    height: 24,
  },
  bottomActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 30,
    paddingTop: 8,
  },
  actionBtn: {
    width: 44,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionBtnActive: {
    backgroundColor: '#FFFFFF',
  },
});
