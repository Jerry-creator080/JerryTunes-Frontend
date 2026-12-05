import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Dimensions,
  ScrollView,
  Share,
  Alert,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useAudio } from '../context/AudioContext';
import { useOffline } from '../context/OfflineContext';
import { useLibrary } from '../context/LibraryContext';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import Slider from '@react-native-community/slider';
import { resolveVideoStream } from '../services/youtubeStream';
import { useTheme } from '../theme/useTheme';
import { palette } from '../theme/colors';
import { BrandGradient } from '../components/BrandGradient';

const FOLLOWED_ARTISTS_KEY = '@JerryTunes_followed_artists';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const VIDEO_HEIGHT = (SCREEN_WIDTH * 9) / 16;

export const VideoScreen = ({ route, navigation }: any) => {
  const { track } = route.params;
  const { pause: pauseAudio } = useAudio();
  const {
    downloadTrack,
    cancelTrackDownload,
    deleteTrack,
    isDownloaded,
    isDownloading,
    downloadProgress,
    getLocalUri,
  } = useOffline();
  const { isFavorite, toggleFavorite } = useLibrary();
  const { colors, palette, isDark } = useTheme();
  const insets = useSafeAreaInsets();

  const [videoSource, setVideoSource] = useState<{ uri: string; headers?: Record<string, string> } | string | null>(null);
  const [loadingStream, setLoadingStream] = useState(true);
  const [streamError, setStreamError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [isSubscribed, setIsSubscribed] = useState(false);

  // UI state
  const [showsControls, setShowsControls] = useState(true);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [scrubValue, setScrubValue] = useState(0);
  const [isVideoPlaying, setIsVideoPlaying] = useState(false);
  const [isVideoMuted, setIsVideoMuted] = useState(false);
  const [videoTimeSec, setVideoTimeSec] = useState(0);
  const [videoDurationSec, setVideoDurationSec] = useState(0);
  const [is2xBoosting, setIs2xBoosting] = useState(false);
  const [skipBadge, setSkipBadge] = useState<{ side: 'left' | 'right'; seconds: number } | null>(null);

  const videoViewRef = useRef<VideoView | null>(null);
  const hasAutoPlayedRef = useRef(false);
  const isScrubbingRef = useRef(false);
  const lastTapRef = useRef<{ time: number; x: number }>({ time: 0, x: 0 });
  const controlsTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const skipBadgeTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    isScrubbingRef.current = isScrubbing;
  }, [isScrubbing]);

  // Pause background audio and load subscription state when video opens
  useEffect(() => {
    pauseAudio();
    if (track?.artist) {
      AsyncStorage.getItem(FOLLOWED_ARTISTS_KEY)
        .then(stored => {
          if (stored) {
            const list = JSON.parse(stored) as string[];
            setIsSubscribed(list.includes(track.artist));
          }
        })
        .catch(() => {});
    }
  }, [pauseAudio, track?.artist]);

  const handleToggleSubscribe = async () => {
    if (!track?.artist) return;
    try {
      const stored = await AsyncStorage.getItem(FOLLOWED_ARTISTS_KEY);
      let list: string[] = stored ? JSON.parse(stored) : [];
      if (isSubscribed) {
        list = list.filter(a => a !== track.artist);
        setIsSubscribed(false);
      } else {
        list = [...list, track.artist];
        setIsSubscribed(true);
      }
      await AsyncStorage.setItem(FOLLOWED_ARTISTS_KEY, JSON.stringify(list));
    } catch {
      // Ignored
    }
  };

  // Fetch direct video stream (or play downloaded offline MP4 file)
  useEffect(() => {
    const controller = new AbortController();
    let isCancelled = false;
    hasAutoPlayedRef.current = false;

    const resolveStream = async () => {
      setLoadingStream(true);
      setStreamError(null);
      setVideoSource(null);

      const localVideo = getLocalUri(track.id, 'mp4_1080') || getLocalUri(track.id, 'mp4_720');
      if (localVideo) {
        setVideoSource(localVideo);
        setLoadingStream(false);
        return;
      }

      try {
        const resolved = await resolveVideoStream(track, controller.signal);
        if (isCancelled) return;
        setVideoSource(
          resolved.headers
            ? { uri: resolved.videoUrl, headers: resolved.headers }
            : resolved.videoUrl
        );
      } catch (err: any) {
        if (!isCancelled && err?.name !== 'AbortError') {
          setStreamError(err?.message || 'Error loading video stream');
        }
      } finally {
        if (!isCancelled) setLoadingStream(false);
      }
    };

    resolveStream();

    return () => {
      isCancelled = true;
      controller.abort();
    };
  }, [track.id, track.title, track.artist, reloadNonce, getLocalUri]);

  const videoPlayer = useVideoPlayer(videoSource, player => {
    player.loop = false;
    player.timeUpdateEventInterval = 0.5;
    if (videoSource) {
      player.play();
    }
  });

  // Trigger autoplay whenever async videoSource arrives after initial mount
  useEffect(() => {
    if (!videoPlayer || !videoSource) return;
    hasAutoPlayedRef.current = false;
    try {
      videoPlayer.play();
    } catch {
      // statusChange handler below will also trigger play once readyToPlay fires
    }
  }, [videoPlayer, videoSource]);

  const scheduleAutoHideControls = useCallback(() => {
    if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
    controlsTimeoutRef.current = setTimeout(() => {
      if (videoPlayer?.playing && !isScrubbingRef.current) {
        setShowsControls(false);
      }
    }, 3200);
  }, [videoPlayer]);

  const resetControlsTimer = useCallback(() => {
    setShowsControls(true);
    scheduleAutoHideControls();
  }, [scheduleAutoHideControls]);

  useEffect(() => {
    if (!videoPlayer) return;
    const playSub = videoPlayer.addListener('playingChange', ({ isPlaying }) => {
      setIsVideoPlaying(isPlaying);
      if (isPlaying) {
        scheduleAutoHideControls();
      }
    });
    const muteSub = videoPlayer.addListener('mutedChange', ({ muted }) => {
      setIsVideoMuted(muted);
    });
    const timeSub = videoPlayer.addListener('timeUpdate', ({ currentTime }) => {
      if (!isScrubbingRef.current) {
        setVideoTimeSec(currentTime);
      }
      if (videoPlayer.duration > 0) {
        setVideoDurationSec(videoPlayer.duration);
      }
    });
    const statusSub = videoPlayer.addListener('statusChange', ({ status, error }) => {
      if (status === 'readyToPlay') {
        if (videoPlayer.duration > 0) {
          setVideoDurationSec(videoPlayer.duration);
        }
        if (!hasAutoPlayedRef.current) {
          hasAutoPlayedRef.current = true;
          try {
            videoPlayer.play();
          } catch {
            // Ignored
          }
        }
      }
      if (status === 'error' && error?.message) {
        setStreamError(error.message);
      }
    });
    return () => {
      playSub.remove();
      muteSub.remove();
      timeSub.remove();
      statusSub.remove();
    };
  }, [videoPlayer, scheduleAutoHideControls]);

  useEffect(() => {
    return () => {
      if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
      if (skipBadgeTimeoutRef.current) clearTimeout(skipBadgeTimeoutRef.current);
      if (holdTimerRef.current) clearTimeout(holdTimerRef.current);
    };
  }, []);

  const triggerSkipBadge = (side: 'left' | 'right', seconds: number) => {
    if (skipBadgeTimeoutRef.current) clearTimeout(skipBadgeTimeoutRef.current);
    setSkipBadge({ side, seconds });
    skipBadgeTimeoutRef.current = setTimeout(() => {
      setSkipBadge(null);
    }, 850);
  };

  const handleViewportTap = (e: any) => {
    const tapX = e.nativeEvent.locationX;
    const now = Date.now();
    const timeDelta = now - lastTapRef.current.time;
    const distanceDelta = Math.abs(tapX - lastTapRef.current.x);

    if (timeDelta < 320 && distanceDelta < 80) {
      if (tapX < SCREEN_WIDTH * 0.4) {
        videoPlayer.seekBy(-10);
        triggerSkipBadge('left', -10);
      } else if (tapX > SCREEN_WIDTH * 0.6) {
        videoPlayer.seekBy(10);
        triggerSkipBadge('right', 10);
      } else {
        if (videoPlayer.playing) videoPlayer.pause();
        else videoPlayer.play();
      }
      lastTapRef.current = { time: 0, x: 0 };
    } else {
      lastTapRef.current = { time: now, x: tapX };
      if (showsControls && videoPlayer.playing) {
        if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
        setShowsControls(false);
      } else {
        resetControlsTimer();
      }
    }
  };

  const handlePressIn = () => {
    if (showsControls || !videoSource) return;
    holdTimerRef.current = setTimeout(() => {
      if (videoPlayer) {
        videoPlayer.playbackRate = 2.0;
        setIs2xBoosting(true);
      }
    }, 420);
  };

  const handlePressOut = () => {
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    if (is2xBoosting) {
      if (videoPlayer) videoPlayer.playbackRate = 1.0;
      setIs2xBoosting(false);
    }
  };

  const handleEnterFullscreen = async () => {
    try {
      await videoViewRef.current?.enterFullscreen();
    } catch {
      Alert.alert('Fullscreen Unavailable', 'Fullscreen mode is not supported on this view.');
    }
  };

  const formatTime = (seconds: number) => {
    const total = Math.floor(Math.max(0, seconds));
    const mins = Math.floor(total / 60);
    const secs = total % 60;
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  };

  const isFav = isFavorite(track.id);
  const isDown = isDownloaded(track.id, 'mp4_720') || isDownloaded(track.id, 'mp4_1080');
  const isVideoDownloading = isDownloading(track.id, 'mp4_720') || isDownloading(track.id, 'mp4_1080');
  const dlPercent = Math.round((downloadProgress[track.id] || 0) * 100);
  const isOfflineVideo = Boolean(getLocalUri(track.id, 'mp4_1080') || getLocalUri(track.id, 'mp4_720'));

  return (
    <View style={[styles.container, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      {/* 16:9 Video Player Viewport */}
      <View style={styles.videoViewport}>
        {videoSource ? (
          <VideoView
            ref={videoViewRef}
            player={videoPlayer}
            style={styles.videoView}
            nativeControls={false}
            contentFit="contain"
            fullscreenOptions={{ enable: true }}
          />
        ) : loadingStream ? (
          <View style={styles.centerViewport}>
            <ActivityIndicator size="large" color={palette.brandElectricViolet} />
            <Text style={styles.viewportMsg}>Loading video stream...</Text>
          </View>
        ) : (
          <View style={styles.centerViewport}>
            <Ionicons name="alert-circle-outline" size={34} color={palette.danger} />
            <Text style={styles.viewportMsg}>{streamError || 'Video unplayable'}</Text>
            <TouchableOpacity
              style={styles.retryBtn}
              onPress={() => setReloadNonce(n => n + 1)}
              activeOpacity={0.85}
            >
              <BrandGradient style={styles.retryBtnGradient}>
                <Ionicons name="refresh" size={15} color="#FFFFFF" />
                <Text style={styles.retryBtnText}>Retry</Text>
              </BrandGradient>
            </TouchableOpacity>
          </View>
        )}

        {/* 2X Speed Active Badge */}
        {is2xBoosting && (
          <View style={styles.boostBadge}>
            <Ionicons name="flash" size={15} color={palette.brandSoftLavender} style={{ marginRight: 4 }} />
            <Text style={styles.boostBadgeText}>2X Speed</Text>
          </View>
        )}

        {/* Double-tap Skip Indicator */}
        {skipBadge && (
          <View style={[styles.skipBadgeBox, skipBadge.side === 'left' ? styles.skipLeft : styles.skipRight]}>
            <Ionicons
              name={skipBadge.side === 'left' ? 'play-back' : 'play-forward'}
              size={22}
              color="#FFFFFF"
            />
            <Text style={styles.skipBadgeText}>
              {skipBadge.seconds > 0 ? `+${skipBadge.seconds}s` : `${skipBadge.seconds}s`}
            </Text>
          </View>
        )}

        {/* Gesture Backdrop (kept separate from slider & buttons so dragging never conflicts) */}
        <TouchableOpacity
          style={[styles.gestureOverlay, showsControls && { backgroundColor: 'rgba(5, 5, 10, 0.44)' }]}
          activeOpacity={1}
          onPress={handleViewportTap}
          onPressIn={handlePressIn}
          onPressOut={handlePressOut}
        />

        {/* Overlaid Interactive Controls Layer */}
        {showsControls && (
          <View style={styles.controlsLayer} pointerEvents="box-none">
            <View style={styles.topRow} pointerEvents="box-none">
              <TouchableOpacity
                onPress={() => navigation.goBack()}
                style={styles.circleBtn}
                accessibilityLabel="Close video player"
              >
                <Ionicons name="chevron-down" size={22} color="#FFFFFF" />
              </TouchableOpacity>

              <View style={{ flex: 1 }} pointerEvents="none" />

              <TouchableOpacity
                onPress={() => {
                  videoPlayer.muted = !videoPlayer.muted;
                  setIsVideoMuted(videoPlayer.muted);
                  resetControlsTimer();
                }}
                style={[styles.circleBtn, { marginRight: 8 }]}
                accessibilityLabel={isVideoMuted ? 'Unmute video' : 'Mute video'}
              >
                <Ionicons name={isVideoMuted ? 'volume-mute' : 'volume-high'} size={19} color="#FFFFFF" />
              </TouchableOpacity>

              {videoSource && (
                <TouchableOpacity
                  onPress={handleEnterFullscreen}
                  style={styles.circleBtn}
                  accessibilityLabel="Enter fullscreen"
                >
                  <Ionicons name="expand-outline" size={19} color="#FFFFFF" />
                </TouchableOpacity>
              )}
            </View>

            <View style={styles.centerButtonsRow} pointerEvents="box-none">
              <TouchableOpacity
                onPress={() => {
                  videoPlayer.seekBy(-10);
                  triggerSkipBadge('left', -10);
                  resetControlsTimer();
                }}
                style={styles.subSkipBtn}
                accessibilityLabel="Rewind 10 seconds"
              >
                <Ionicons name="play-back" size={26} color="#FFFFFF" />
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => {
                  if (videoPlayer.playing) videoPlayer.pause();
                  else videoPlayer.play();
                  resetControlsTimer();
                }}
                style={styles.mainPlayBtnShadow}
                accessibilityLabel={isVideoPlaying ? 'Pause video' : 'Play video'}
              >
                <BrandGradient horizontal={false} style={styles.mainPlayBtn}>
                  <Ionicons name={isVideoPlaying ? 'pause' : 'play'} size={30} color="#FFFFFF" />
                </BrandGradient>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => {
                  videoPlayer.seekBy(10);
                  triggerSkipBadge('right', 10);
                  resetControlsTimer();
                }}
                style={styles.subSkipBtn}
                accessibilityLabel="Skip forward 10 seconds"
              >
                <Ionicons name="play-forward" size={26} color="#FFFFFF" />
              </TouchableOpacity>
            </View>

            <View style={styles.bottomScrubberRow}>
              <Text style={styles.timeText}>{formatTime(isScrubbing ? scrubValue : videoTimeSec)}</Text>
              <Slider
                style={styles.scrubberSlider}
                minimumValue={0}
                maximumValue={videoDurationSec > 0 ? videoDurationSec : 1}
                value={isScrubbing ? scrubValue : videoTimeSec}
                onSlidingStart={() => {
                  isScrubbingRef.current = true;
                  setIsScrubbing(true);
                  if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
                }}
                onValueChange={val => {
                  setScrubValue(val);
                }}
                onSlidingComplete={val => {
                  videoPlayer.currentTime = val;
                  setVideoTimeSec(val);
                  isScrubbingRef.current = false;
                  setIsScrubbing(false);
                  resetControlsTimer();
                }}
                minimumTrackTintColor={palette.brandElectricViolet}
                maximumTrackTintColor="rgba(255,255,255,0.28)"
                thumbTintColor={palette.brandSoftLavender}
              />
              <Text style={styles.timeText}>{formatTime(videoDurationSec)}</Text>
            </View>
          </View>
        )}
      </View>

      {/* Video Details & Actions */}
      <ScrollView
        style={styles.detailsScroll}
        contentContainerStyle={{ paddingBottom: insets.bottom + 80 }}
        showsVerticalScrollIndicator={false}
      >
        <Text style={[styles.videoTitle, { color: colors.text }]}>{track.title}</Text>
        <Text style={[styles.videoStats, { color: colors.textSecondary }]}>
          {isOfflineVideo ? 'Offline Video' : 'JerryTunes Video'} • {track.artist || 'Creator'} •{' '}
          {track.duration || 'HD'}
        </Text>

        {/* Action Pills Row */}
        <View style={styles.actionPillsRow}>
          <TouchableOpacity
            style={[
              styles.pill,
              { backgroundColor: colors.pillBackground, borderColor: colors.border },
              isFav && { backgroundColor: colors.primarySurface, borderColor: colors.primaryBorder },
            ]}
            onPress={() => toggleFavorite(track)}
          >
            <Ionicons
              name={isFav ? 'heart' : 'heart-outline'}
              size={18}
              color={isFav ? palette.brandElectricViolet : colors.text}
            />
            <Text style={[styles.pillText, { color: isFav ? palette.brandElectricViolet : colors.text }]}>
              {isFav ? 'Liked' : 'Like'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.pill,
              { backgroundColor: colors.pillBackground, borderColor: colors.border },
              isDown && { backgroundColor: colors.primarySurface, borderColor: colors.primaryBorder },
            ]}
            onPress={() => {
              if (isVideoDownloading) {
                cancelTrackDownload(track.id, 'mp4_720');
                cancelTrackDownload(track.id, 'mp4_1080');
                return;
              }
              if (isDown) {
                Alert.alert('Remove Video', `Remove downloaded video for "${track.title}"?`, [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'Remove',
                    style: 'destructive',
                    onPress: () => {
                      deleteTrack(track.id, 'mp4_720');
                      deleteTrack(track.id, 'mp4_1080');
                    },
                  },
                ]);
              } else {
                downloadTrack(track, 'mp4_720');
              }
            }}
          >
            {isVideoDownloading ? (
              <ActivityIndicator size="small" color={palette.brandElectricViolet} />
            ) : (
              <Ionicons
                name={isDown ? 'checkmark-circle' : 'arrow-down-circle-outline'}
                size={18}
                color={isDown ? palette.brandElectricViolet : colors.text}
              />
            )}
            <Text style={[styles.pillText, { color: isDown ? palette.brandElectricViolet : colors.text }]}>
              {isVideoDownloading
                ? dlPercent > 0
                  ? `${dlPercent}%`
                  : 'Saving...'
                : isDown
                ? 'Saved Offline'
                : 'Download MP4'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.pill, { backgroundColor: colors.pillBackground, borderColor: colors.border }]}
            onPress={() =>
              Share.share({
                message: `Watch "${track.title}" by ${track.artist} on JerryTunes!`,
                title: track.title,
              }).catch(() => {})
            }
          >
            <Ionicons name="share-outline" size={18} color={colors.text} />
            <Text style={[styles.pillText, { color: colors.text }]}>Share</Text>
          </TouchableOpacity>
        </View>

        {/* Download Progress Indicator when downloading */}
        {isVideoDownloading && (
          <View style={[styles.progressTrack, { backgroundColor: colors.border }]}>
            <BrandGradient
              style={[styles.progressFill, { width: `${Math.max(4, dlPercent)}%` }]}
            />
          </View>
        )}

        {/* Channel Info Card */}
        <View style={[styles.channelCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <BrandGradient horizontal={false} style={styles.channelAvatar}>
            <Ionicons name="person" size={18} color="#FFFFFF" />
          </BrandGradient>
          <View style={styles.channelInfo}>
            <Text style={[styles.channelName, { color: colors.text }]} numberOfLines={1}>
              {track.artist || 'Creator Channel'}
            </Text>
            <Text style={[styles.channelSubs, { color: colors.textSecondary }]}>
              Official Channel • Video
            </Text>
          </View>
          <TouchableOpacity
            style={[
              styles.subscribeBtn,
              {
                backgroundColor: isSubscribed ? colors.primarySurface : palette.brandRoyalPurple,
                borderWidth: isSubscribed ? 1 : 0,
                borderColor: colors.primaryBorder,
              },
            ]}
            onPress={handleToggleSubscribe}
          >
            <Text
              style={[
                styles.subscribeText,
                {
                  color: isSubscribed
                    ? isDark
                      ? palette.brandSoftLavender
                      : palette.brandRoyalPurple
                    : '#FFFFFF',
                },
              ]}
            >
              {isSubscribed ? 'Subscribed' : 'Subscribe'}
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  videoViewport: {
    width: SCREEN_WIDTH,
    height: VIDEO_HEIGHT,
    backgroundColor: '#000000',
    position: 'relative',
  },
  videoView: {
    width: '100%',
    height: '100%',
  },
  centerViewport: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  viewportMsg: {
    color: '#A1A1AA',
    fontSize: 13,
    marginTop: 8,
    textAlign: 'center',
  },
  retryBtn: {
    marginTop: 14,
    borderRadius: 18,
    overflow: 'hidden',
  },
  retryBtnGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  retryBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  gestureOverlay: {
    ...StyleSheet.absoluteFill,
  },
  controlsLayer: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'space-between',
    padding: 12,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  circleBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerButtonsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 34,
  },
  subSkipBtn: {
    padding: 8,
  },
  mainPlayBtnShadow: {
    shadowColor: palette.brandRoyalPurple,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.45,
    shadowRadius: 10,
    elevation: 8,
  },
  mainPlayBtn: {
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomScrubberRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  scrubberSlider: {
    flex: 1,
    marginHorizontal: 8,
    height: 32,
  },
  timeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontVariant: ['tabular-nums'],
  },
  boostBadge: {
    position: 'absolute',
    top: 14,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(15, 10, 28, 0.88)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: palette.brandElectricViolet,
    zIndex: 99,
  },
  boostBadgeText: {
    color: palette.brandSoftLavender,
    fontSize: 12,
    fontWeight: '700',
  },
  skipBadgeBox: {
    position: 'absolute',
    top: '36%',
    backgroundColor: 'rgba(15, 10, 28, 0.82)',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 98,
  },
  skipLeft: {
    left: 24,
  },
  skipRight: {
    right: 24,
  },
  skipBadgeText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
    marginTop: 4,
  },
  detailsScroll: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  videoTitle: {
    fontSize: 18,
    fontWeight: '700',
    lineHeight: 23,
  },
  videoStats: {
    fontSize: 12,
    marginTop: 5,
  },
  actionPillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 16,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 20,
    borderWidth: 0.75,
    gap: 6,
  },
  pillText: {
    fontSize: 13,
    fontWeight: '600',
  },
  progressTrack: {
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
    marginTop: 12,
  },
  progressFill: {
    height: '100%',
    borderRadius: 2,
  },
  channelCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    padding: 14,
    marginTop: 18,
    borderWidth: 0.75,
  },
  channelAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  channelInfo: {
    flex: 1,
    marginLeft: 12,
  },
  channelName: {
    fontSize: 14,
    fontWeight: '700',
  },
  channelSubs: {
    fontSize: 11,
    marginTop: 2,
  },
  subscribeBtn: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 16,
  },
  subscribeText: {
    fontSize: 12,
    fontWeight: '700',
  },
});
