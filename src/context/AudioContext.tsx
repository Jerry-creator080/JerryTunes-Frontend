import React, { createContext, useContext, useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { Platform, Alert } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  useAudioPlayer,
  useAudioPlayerStatus,
  setAudioModeAsync,
  requestNotificationPermissionsAsync,
  AudioPlayer,
} from 'expo-audio';
import { Paths, File } from 'expo-file-system';
import { useSleepTimer } from './SleepTimerContext';
import { useOffline } from './OfflineContext';
import { useAudioSettings } from './AudioSettingsContext';
import { useHistory } from './HistoryContext';
import {
  resolveAudioStream,
  invalidateStreamCache,
  prefetchAudioStream,
  replaceVisitorData,
} from '../services/youtubeStream';

export interface Track {
  id: string;
  title: string;
  artist: string;
  channelId?: string;
  album: string;
  trackNumber?: number;
  duration: string;
  artworkUrl?: string;
  audioUrl?: string;
}

export type PlaybackSource =
  | 'search'
  | 'playlist'
  | 'recently_played'
  | 'favorites'
  | 'downloads'
  | 'library'
  | 'quick_picks'
  | 'trending'
  | 'album'
  | 'artist';

export interface PlaybackContextData {
  source: PlaybackSource;
  id?: string;
  tracks: Track[];
}

export type PlayerState =
  | 'idle'
  | 'loading'
  | 'buffering'
  | 'ready'
  | 'playing'
  | 'paused'
  | 'ended'
  | 'error';

interface AudioContextType {
  currentTrack: Track | null;
  playbackContext: PlaybackContextData | null;
  queue: Track[];
  upcomingTracks: Track[];
  shuffleMode: boolean;
  repeatMode: 'none' | 'all' | 'one';
  autoplay: boolean;
  playerState: PlayerState;
  isResolving: boolean;
  isPlaying: boolean;
  isBuffering: boolean;
  isLoaded: boolean;
  hasNext: boolean;
  hasPrevious: boolean;
  currentTimeMs: number;
  durationMs: number;
  playbackError: string | null;
  player: AudioPlayer;

  playTrack: (track: Track, context?: PlaybackContextData) => Promise<void>;
  retryPlayback: () => Promise<void>;
  pause: () => Promise<void>;
  resume: () => Promise<void>;
  seek: (ms: number) => Promise<void>;
  next: () => Promise<void>;
  previous: () => Promise<void>;
  toggleShuffle: () => void;
  toggleRepeat: () => void;
  setAutoplay: (enabled: boolean) => void;
  playNext: (track: Track) => void;
  addToQueue: (track: Track) => void;
  removeFromQueue: (index: number) => void;
  reorderQueue: (fromIndex: number, toIndex: number) => void;
  setFullQueue: (tracks: Track[]) => void;
  clearQueue: () => void;
  restoreQueueState: (snapshot: { queue: Track[]; playbackContext: PlaybackContextData | null; shuffledIndices: number[] }) => void;
  getQueueSnapshot: () => { queue: Track[]; playbackContext: PlaybackContextData | null; shuffledIndices: number[] };
  clearPlaybackError: () => void;
}

const AudioContext = createContext<AudioContextType | undefined>(undefined);

const PLAYBACK_SESSION_KEY = '@JerryTunes_playback_session';
const STALL_TIMEOUT_MS = 18000;

function generateShuffledIndices(length: number, firstIndex: number = -1): number[] {
  const indices = Array.from({ length }, (_, i) => i);
  if (firstIndex >= 0 && firstIndex < length) {
    indices.splice(firstIndex, 1);
  }
  for (let i = indices.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }
  if (firstIndex >= 0 && firstIndex < length) {
    indices.unshift(firstIndex);
  }
  return indices;
}

function getValidArtworkUrl(url?: string): string | undefined {
  if (!url || typeof url !== 'string') return undefined;
  const trimmed = url.trim();
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return trimmed;
  }
  return undefined;
}

function getLocalDownloadedAudioUri(trackId: string): string | null {
  if (Platform.OS === 'web' || !trackId) return null;
  try {
    const safeId = String(trackId).replace(/[^a-zA-Z0-9_-]/g, '_');
    const primary = new File(Paths.document, `track_${safeId}.mp3`);
    if (primary.exists && (primary.size ?? 0) > 1024) {
      return primary.uri;
    }
    const legacy = new File(Paths.document, `track_${trackId}.mp3`);
    if (legacy.exists && (legacy.size ?? 0) > 1024) {
      return legacy.uri;
    }
  } catch {
    // Ignore FS errors
  }
  return null;
}

function getOrderedContextTracks(
  ctx: PlaybackContextData | null,
  shuffleMode: boolean,
  shuffledIndices: number[]
): Track[] {
  if (!ctx || ctx.tracks.length === 0) return [];
  if (shuffleMode && shuffledIndices.length === ctx.tracks.length) {
    return shuffledIndices.map(idx => ctx.tracks[idx]).filter(Boolean);
  }
  return ctx.tracks;
}

export const AudioProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentTrack, setCurrentTrack] = useState<Track | null>(null);
  const [playbackContext, setPlaybackContext] = useState<PlaybackContextData | null>(null);
  const [queue, setQueue] = useState<Track[]>([]);
  const [shuffleMode, setShuffleMode] = useState(false);
  const [repeatMode, setRepeatMode] = useState<'none' | 'all' | 'one'>('none');
  const [autoplay, setAutoplay] = useState(true);
  const [isResolving, setIsResolving] = useState(false);
  const [hasEnded, setHasEnded] = useState(false);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const [shuffledIndices, setShuffledIndices] = useState<number[]>([]);
  const [restoredPositionMs, setRestoredPositionMs] = useState<number>(0);

  const { isOfflineOnly } = useOffline();
  const { streamingQuality } = useAudioSettings();
  const { isEndOfTrack, clearTimer, setOnTimerFinish, setOnVolumeFade } = useSleepTimer();
  const { addTrackToHistory } = useHistory();

  const player = useAudioPlayer(null, {
    updateInterval: 500,
    keepAudioSessionActive: true,
    preferredForwardBufferDuration: 30,
  });
  const status = useAudioPlayerStatus(player);

  const loadedTrackIdRef = useRef<string | null>(null);
  const audioModeConfiguredRef = useRef(false);
  const notifPermissionRequestedRef = useRef(false);
  const transitionIdRef = useRef<number>(0);
  const abortControllerRef = useRef<AbortController | null>(null);
  const didFinishRef = useRef(false);
  const lastReportedPlayerErrorRef = useRef<string | null>(null);
  const recoveryAttemptsRef = useRef<Record<string, number>>({});
  const desiredPlayingRef = useRef<boolean>(false);
  const pendingSeekMsRef = useRef<number>(0);
  const stallTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastKnownPositionSecRef = useRef<number>(0);
  const sessionRestoredRef = useRef<boolean>(false);

  const stateRef = useRef({
    currentTrack,
    playbackContext,
    queue,
    repeatMode,
    shuffleMode,
    shuffledIndices,
    autoplay,
    isOfflineOnly,
    streamingQuality,
    isEndOfTrack,
    clearTimer,
    addTrackToHistory,
  });

  useEffect(() => {
    stateRef.current = {
      currentTrack,
      playbackContext,
      queue,
      repeatMode,
      shuffleMode,
      shuffledIndices,
      autoplay,
      isOfflineOnly,
      streamingQuality,
      isEndOfTrack,
      clearTimer,
      addTrackToHistory,
    };
  }, [
    currentTrack,
    playbackContext,
    queue,
    repeatMode,
    shuffleMode,
    shuffledIndices,
    autoplay,
    isOfflineOnly,
    streamingQuality,
    isEndOfTrack,
    clearTimer,
    addTrackToHistory,
  ]);

  // Derive real playerState — never report 'playing' until native player confirms ready + playing
  const playerState: PlayerState = useMemo(() => {
    if (!currentTrack) return 'idle';
    if (playbackError) return 'error';
    if (isResolving) return 'loading';
    if (hasEnded || status.playbackState === 'ended') return 'ended';
    if (status.playbackState === 'buffering' || (desiredPlayingRef.current && !status.isLoaded && !status.playing)) {
      return 'buffering';
    }
    if (status.playing && status.playbackState === 'ready') {
      return 'playing';
    }
    if (status.isLoaded && status.playbackState === 'ready') {
      return desiredPlayingRef.current ? 'ready' : 'paused';
    }
    return 'paused';
  }, [currentTrack, playbackError, isResolving, hasEnded, status.playbackState, status.playing, status.isLoaded]);

  const isPlaying = playerState === 'playing';
  const isBuffering = playerState === 'loading' || playerState === 'buffering';

  // Restore last playback session on mount (paused, ready to resume)
  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(PLAYBACK_SESSION_KEY)
      .then(raw => {
        if (!active || !raw || sessionRestoredRef.current) return;
        sessionRestoredRef.current = true;
        const saved = JSON.parse(raw);
        if (saved?.currentTrack?.id) {
          setCurrentTrack(saved.currentTrack);
          if (saved.playbackContext) setPlaybackContext(saved.playbackContext);
          if (Array.isArray(saved.queue)) setQueue(saved.queue);
          if (typeof saved.shuffleMode === 'boolean') setShuffleMode(saved.shuffleMode);
          if (saved.repeatMode === 'none' || saved.repeatMode === 'all' || saved.repeatMode === 'one') {
            setRepeatMode(saved.repeatMode);
          }
          if (typeof saved.autoplay === 'boolean') setAutoplay(saved.autoplay);
          if (Array.isArray(saved.shuffledIndices)) setShuffledIndices(saved.shuffledIndices);
          if (typeof saved.positionMs === 'number' && saved.positionMs > 0) {
            setRestoredPositionMs(saved.positionMs);
            pendingSeekMsRef.current = saved.positionMs;
          }
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Persist playback session when track, queue, or modes change
  const persistSession = useCallback((positionMsOverride?: number) => {
    const {
      currentTrack: ct,
      playbackContext: ctx,
      queue: q,
      shuffleMode: shuf,
      repeatMode: rep,
      autoplay: ap,
      shuffledIndices: shufIdx,
    } = stateRef.current;
    if (!ct) return;
    const payload = {
      currentTrack: ct,
      playbackContext: ctx ? { ...ctx, tracks: ctx.tracks.slice(0, 100) } : null,
      queue: q.slice(0, 100),
      shuffleMode: shuf,
      repeatMode: rep,
      autoplay: ap,
      shuffledIndices: shufIdx.slice(0, 100),
      positionMs: positionMsOverride ?? Math.round((lastKnownPositionSecRef.current || 0) * 1000),
      savedAt: Date.now(),
    };
    AsyncStorage.setItem(PLAYBACK_SESSION_KEY, JSON.stringify(payload)).catch(() => {});
  }, []);

  useEffect(() => {
    if (currentTrack) {
      persistSession();
    }
  }, [currentTrack, playbackContext, queue, shuffleMode, repeatMode, autoplay, persistSession]);

  // Periodically snapshot position while playing
  useEffect(() => {
    if (status.currentTime > 0) {
      lastKnownPositionSecRef.current = status.currentTime;
    }
  }, [status.currentTime]);

  useEffect(() => {
    if (!isPlaying) return;
    const interval = setInterval(() => {
      persistSession(Math.round((lastKnownPositionSecRef.current || 0) * 1000));
    }, 10000);
    return () => clearInterval(interval);
  }, [isPlaying, persistSession]);

  const ensureAudioMode = useCallback(async () => {
    if (!audioModeConfiguredRef.current) {
      try {
        await setAudioModeAsync({
          playsInSilentMode: true,
          shouldPlayInBackground: true,
          interruptionMode: 'doNotMixPersistent',
        });
        audioModeConfiguredRef.current = true;
      } catch (e) {
        console.warn('[AudioContext] Failed to set audio mode:', e);
      }
    }

    if (Platform.OS === 'android' && !notifPermissionRequestedRef.current) {
      notifPermissionRequestedRef.current = true;
      try {
        await requestNotificationPermissionsAsync();
      } catch {
        // Non-fatal
      }
    }
  }, []);

  useEffect(() => {
    ensureAudioMode();
  }, [ensureAudioMode]);

  useEffect(() => {
    setOnTimerFinish(() => {
      desiredPlayingRef.current = false;
      try {
        player.pause();
        player.volume = 1.0;
      } catch {
        // Ignored
      }
    });
    setOnVolumeFade((factor: number) => {
      try {
        player.volume = Math.max(0, Math.min(1, factor));
      } catch {
        // Ignored
      }
    });
  }, [player, setOnTimerFinish, setOnVolumeFade]);

  const updateLockScreenForTrack = useCallback(
    (track: Track | null) => {
      try {
        if (track) {
          const validArtwork = getValidArtworkUrl(track.artworkUrl);
          player.setActiveForLockScreen(
            true,
            {
              title: track.title || 'Unknown Track',
              artist: track.artist || 'JerryTunes',
              albumTitle: track.album || 'JerryTunes',
              ...(validArtwork ? { artworkUrl: validArtwork } : {}),
            },
            {
              showSeekForward: true,
              showSeekBackward: true,
              showNextTrack: true,
              showPreviousTrack: true,
              seekForwardIntervalSeconds: 10,
              seekBackwardIntervalSeconds: 10,
            }
          );
        } else {
          player.clearLockScreenControls();
        }
      } catch (e) {
        console.warn('[AudioContext] Lock screen controls update error:', e);
      }
    },
    [player]
  );

  useEffect(() => {
    updateLockScreenForTrack(currentTrack);
  }, [currentTrack, updateLockScreenForTrack]);

  const getContextUpcoming = useCallback(
    (
      ct: Track | null,
      ctx: PlaybackContextData | null,
      isShuffle: boolean,
      shuff: number[]
    ): Track[] => {
      if (!ct || !ctx || ctx.tracks.length === 0) return [];
      const ordered = getOrderedContextTracks(ctx, isShuffle, shuff);
      const currentIndex = ordered.findIndex(t => t.id === ct.id);
      if (currentIndex === -1) return [];
      return ordered.slice(currentIndex + 1);
    },
    []
  );

  const upcomingTracks = useMemo(() => {
    return [...queue, ...getContextUpcoming(currentTrack, playbackContext, shuffleMode, shuffledIndices)];
  }, [queue, currentTrack, playbackContext, shuffleMode, shuffledIndices, getContextUpcoming]);

  const clearStallWatchdog = useCallback(() => {
    if (stallTimerRef.current) {
      clearTimeout(stallTimerRef.current);
      stallTimerRef.current = null;
    }
  }, []);

  const resolveAndPlay = useCallback(
    async (
      track: Track,
      options: { forceRefresh?: boolean; seekToMs?: number; silentErrorAlert?: boolean } = {}
    ) => {
      const currentTransition = ++transitionIdRef.current;

      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      const controller = new AbortController();
      abortControllerRef.current = controller;

      clearStallWatchdog();
      setHasEnded(false);
      setPlaybackError(null);
      lastReportedPlayerErrorRef.current = null;
      setIsResolving(true);
      desiredPlayingRef.current = true;
      setCurrentTrack(track);
      loadedTrackIdRef.current = null;
      if (!options.seekToMs) {
        lastKnownPositionSecRef.current = 0;
        pendingSeekMsRef.current = 0;
        setRestoredPositionMs(0);
      } else {
        pendingSeekMsRef.current = options.seekToMs;
      }

      try {
        player.pause();
      } catch {
        // Ignored
      }

      try {
        await ensureAudioMode();

        let finalAudioUrl = options.forceRefresh ? undefined : track.audioUrl;
        let streamHeaders: Record<string, string> | undefined;

        // 1. Check local downloaded audio file first
        if (!finalAudioUrl && track.id) {
          const localUri = getLocalDownloadedAudioUri(track.id);
          if (localUri) {
            finalAudioUrl = localUri;
          }
        }

        if (stateRef.current.isOfflineOnly && !finalAudioUrl) {
          if (currentTransition === transitionIdRef.current) {
            desiredPlayingRef.current = false;
            setIsResolving(false);
            setPlaybackError('Track is not downloaded for offline playback.');
          }
          if (!options.silentErrorAlert) {
            Alert.alert(
              'Offline Mode Active',
              'This track is not downloaded for offline playback. Disable Offline Mode in Settings or download the track first.',
              [{ text: 'OK' }]
            );
          }
          return;
        }

        // 2. Resolve live stream URL (InnerTube VISIONOS -> ANDROID_VR/IOS -> Backend fallback)
        if (!finalAudioUrl && track.id) {
          const resolved = await resolveAudioStream(track, {
            quality: stateRef.current.streamingQuality,
            forceRefresh: options.forceRefresh,
            signal: controller.signal,
          });
          finalAudioUrl = resolved.audioUrl;
          streamHeaders = resolved.headers;
        }

        if (currentTransition !== transitionIdRef.current || controller.signal.aborted) {
          return;
        }

        if (!finalAudioUrl || typeof finalAudioUrl !== 'string') {
          const msg = 'No playable audio stream URL was returned.';
          desiredPlayingRef.current = false;
          setPlaybackError(msg);
          setIsResolving(false);
          if (!options.silentErrorAlert) {
            Alert.alert('Playback Error', msg);
          }
          return;
        }

        const source = streamHeaders
          ? { uri: finalAudioUrl, headers: streamHeaders }
          : finalAudioUrl;

        player.replace(source);
        loadedTrackIdRef.current = track.id;
        updateLockScreenForTrack(track);

        if (options.seekToMs && options.seekToMs > 500) {
          try {
            await player.seekTo(options.seekToMs / 1000);
          } catch {
            // Seek will also be attempted once ready
          }
        }

        player.play();
        stateRef.current.addTrackToHistory(track);
      } catch (error: any) {
        if (error?.name === 'AbortError' || controller.signal.aborted) {
          return;
        }
        const errMsg = error?.message || 'Unable to resolve audio stream.';
        console.error('[AudioContext] Error playing track:', error);
        if (currentTransition === transitionIdRef.current) {
          desiredPlayingRef.current = false;
          setPlaybackError(errMsg);
          if (!options.silentErrorAlert) {
            Alert.alert('Playback Error', `Could not play "${track.title}".\n\n${errMsg}`);
          }
        }
      } finally {
        if (currentTransition === transitionIdRef.current) {
          setIsResolving(false);
        }
      }
    },
    [clearStallWatchdog, ensureAudioMode, player, updateLockScreenForTrack]
  );

  // Buffering stall watchdog: if player wants to play but stalls in buffering/loading for >18s, recover or surface error
  useEffect(() => {
    clearStallWatchdog();
    if (!currentTrack || !desiredPlayingRef.current || playbackError || isResolving) {
      return;
    }
    if (playerState === 'buffering' || playerState === 'ready') {
      const targetId = currentTrack.id;
      stallTimerRef.current = setTimeout(async () => {
        if (!desiredPlayingRef.current || stateRef.current.currentTrack?.id !== targetId) return;
        const attempts = recoveryAttemptsRef.current[targetId] || 0;
        if (attempts < 1) {
          recoveryAttemptsRef.current[targetId] = attempts + 1;
          invalidateStreamCache(targetId);
          await resolveAndPlay(stateRef.current.currentTrack!, {
            forceRefresh: true,
            seekToMs: Math.round((lastKnownPositionSecRef.current || 0) * 1000),
            silentErrorAlert: true,
          });
        } else {
          desiredPlayingRef.current = false;
          setPlaybackError('Audio stream timed out while buffering. Tap Play to retry.');
        }
      }, STALL_TIMEOUT_MS);
    }
    return clearStallWatchdog;
  }, [currentTrack, playerState, playbackError, isResolving, clearStallWatchdog, resolveAndPlay]);

  // Apply pending seek when player transitions to ready, and prefetch next track
  useEffect(() => {
    if (playerState === 'playing' || playerState === 'ready') {
      if (currentTrack?.id) {
        recoveryAttemptsRef.current[currentTrack.id] = 0;
      }
      if (pendingSeekMsRef.current > 500) {
        const ms = pendingSeekMsRef.current;
        pendingSeekMsRef.current = 0;
        setRestoredPositionMs(0);
        player.seekTo(ms / 1000).catch(() => {});
      }
      if (upcomingTracks.length > 0 && !isOfflineOnly) {
        prefetchAudioStream(upcomingTracks[0], streamingQuality);
      }
    }
  }, [playerState, currentTrack?.id, upcomingTracks, isOfflineOnly, streamingQuality, player]);

  const getNextTrackFromContext = useCallback((offset: number): Track | null => {
    const {
      currentTrack: ct,
      playbackContext: ctx,
      shuffleMode: isShuffle,
      shuffledIndices: shuff,
      repeatMode: rm,
    } = stateRef.current;

    if (!ct || !ctx || ctx.tracks.length === 0) return null;

    const ordered = getOrderedContextTracks(ctx, isShuffle, shuff);
    const currentIndex = ordered.findIndex(t => t.id === ct.id);
    if (currentIndex === -1) return null;

    let nextIndex = currentIndex + offset;
    if (nextIndex >= ordered.length) {
      if (rm === 'all') {
        nextIndex = nextIndex % ordered.length;
      } else {
        return null;
      }
    } else if (nextIndex < 0) {
      if (rm === 'all') {
        nextIndex = ((nextIndex % ordered.length) + ordered.length) % ordered.length;
      } else {
        return null;
      }
    }

    return ordered[nextIndex] || null;
  }, []);

  const hasNext = upcomingTracks.length > 0 || (repeatMode === 'all' && Boolean(playbackContext?.tracks.length));
  const hasPrevious = Boolean(
    currentTrack &&
      ((status.currentTime || 0) > 3 ||
        getNextTrackFromContext(-1) !== null)
  );

  const handleTrackFinish = useCallback(async () => {
    const {
      currentTrack: ct,
      queue: q,
      repeatMode: rm,
      autoplay: isAutoplay,
      isEndOfTrack: endOfTrackTimer,
      clearTimer: clearSleepTimer,
    } = stateRef.current;

    if (endOfTrackTimer) {
      clearSleepTimer();
      desiredPlayingRef.current = false;
      player.pause();
      return;
    }

    if (!ct) return;

    if (rm === 'one') {
      setHasEnded(false);
      desiredPlayingRef.current = true;
      await player.seekTo(0);
      player.play();
      return;
    }

    if (q.length > 0) {
      const nextQTrack = q[0];
      setQueue(prev => prev.slice(1));
      await resolveAndPlay(nextQTrack);
      return;
    }

    if (!isAutoplay && rm !== 'all') {
      desiredPlayingRef.current = false;
      setHasEnded(true);
      return;
    }

    const nextTrack = getNextTrackFromContext(1);
    if (nextTrack) {
      await resolveAndPlay(nextTrack);
    } else {
      desiredPlayingRef.current = false;
      setHasEnded(true);
    }
  }, [getNextTrackFromContext, player, resolveAndPlay]);

  // Native playbackStatusUpdate listener (track finish + ExoPlayer errors with 1-time 403/expiry recovery)
  useEffect(() => {
    const subscription = player.addListener('playbackStatusUpdate', nativeStatus => {
      if (nativeStatus.error && nativeStatus.error !== lastReportedPlayerErrorRef.current) {
        lastReportedPlayerErrorRef.current = nativeStatus.error;
        const ct = stateRef.current.currentTrack;
        const attempts = ct?.id ? recoveryAttemptsRef.current[ct.id] || 0 : 1;

        if (ct && attempts < 1 && desiredPlayingRef.current) {
          recoveryAttemptsRef.current[ct.id] = attempts + 1;
          invalidateStreamCache(ct.id);
          const isForbidden = nativeStatus.error.includes('403') || nativeStatus.error.toLowerCase().includes('forbidden');
          (async () => {
            if (isForbidden) {
              await replaceVisitorData().catch(() => {});
            }
            await resolveAndPlay(ct, {
              forceRefresh: true,
              seekToMs: Math.round((lastKnownPositionSecRef.current || 0) * 1000),
              silentErrorAlert: true,
            });
          })();
          return;
        }

        loadedTrackIdRef.current = null;
        desiredPlayingRef.current = false;
        setIsResolving(false);
        setPlaybackError(nativeStatus.error);
      }

      if (nativeStatus.didJustFinish && !didFinishRef.current) {
        didFinishRef.current = true;
        handleTrackFinish().finally(() => {
          setTimeout(() => {
            didFinishRef.current = false;
          }, 1000);
        });
      }
    });
    return () => subscription.remove();
  }, [player, handleTrackFinish, resolveAndPlay]);

  const playTrack = useCallback(
    async (track: Track, newContext?: PlaybackContextData) => {
      const { currentTrack: ct, shuffleMode: isShuffle } = stateRef.current;

      if (newContext) {
        setPlaybackContext(newContext);
        if (isShuffle) {
          const startIndex = newContext.tracks.findIndex(t => t.id === track.id);
          setShuffledIndices(generateShuffledIndices(newContext.tracks.length, startIndex));
        } else {
          setShuffledIndices([]);
        }
      }

      if (ct && ct.id === track.id && loadedTrackIdRef.current === track.id && player.isLoaded && !playbackError) {
        await ensureAudioMode();
        setHasEnded(false);
        desiredPlayingRef.current = true;
        if (!player.playing) {
          player.play();
        }
        return;
      }

      await resolveAndPlay(track);
    },
    [ensureAudioMode, playbackError, player, resolveAndPlay]
  );

  const retryPlayback = useCallback(async () => {
    const ct = stateRef.current.currentTrack;
    if (!ct) return;
    recoveryAttemptsRef.current[ct.id] = 0;
    invalidateStreamCache(ct.id);
    await resolveAndPlay(ct, {
      forceRefresh: true,
      seekToMs: Math.round((lastKnownPositionSecRef.current || 0) * 1000),
    });
  }, [resolveAndPlay]);

  const next = useCallback(async () => {
    const { queue: q } = stateRef.current;
    if (q.length > 0) {
      const nextQTrack = q[0];
      setQueue(prev => prev.slice(1));
      await resolveAndPlay(nextQTrack);
      return;
    }

    const nextTrack = getNextTrackFromContext(1);
    if (nextTrack) {
      await resolveAndPlay(nextTrack);
    }
  }, [getNextTrackFromContext, resolveAndPlay]);

  const previous = useCallback(async () => {
    if (player.currentTime > 3 && loadedTrackIdRef.current === stateRef.current.currentTrack?.id) {
      await player.seekTo(0);
      desiredPlayingRef.current = true;
      player.play();
      return;
    }

    const prevTrack = getNextTrackFromContext(-1);
    if (prevTrack) {
      await resolveAndPlay(prevTrack);
    } else if (stateRef.current.currentTrack) {
      if (loadedTrackIdRef.current === stateRef.current.currentTrack.id && player.isLoaded) {
        await player.seekTo(0);
        desiredPlayingRef.current = true;
        player.play();
      } else {
        await resolveAndPlay(stateRef.current.currentTrack);
      }
    }
  }, [getNextTrackFromContext, player, resolveAndPlay]);

  const toggleShuffle = useCallback(() => {
    setShuffleMode(prev => {
      const nextShuffle = !prev;
      const { currentTrack: ct, playbackContext: ctx } = stateRef.current;
      if (ctx && ctx.tracks.length > 0) {
        if (nextShuffle) {
          const startIndex = ct ? ctx.tracks.findIndex(t => t.id === ct.id) : -1;
          setShuffledIndices(generateShuffledIndices(ctx.tracks.length, startIndex));
        } else {
          setShuffledIndices([]);
        }
      }
      return nextShuffle;
    });
  }, []);

  const toggleRepeat = useCallback(() => {
    setRepeatMode(prev => (prev === 'none' ? 'all' : prev === 'all' ? 'one' : 'none'));
  }, []);

  const playNext = useCallback((track: Track) => {
    setQueue(prev => [track, ...prev]);
  }, []);

  const addToQueue = useCallback((track: Track) => {
    setQueue(prev => [...prev, track]);
  }, []);

  const removeFromQueue = useCallback((index: number) => {
    const {
      queue: q,
      currentTrack: ct,
      playbackContext: ctx,
      shuffleMode: isShuffle,
      shuffledIndices: shuff,
    } = stateRef.current;

    if (index < q.length) {
      setQueue(prev => prev.filter((_, i) => i !== index));
      return;
    }

    if (!ct || !ctx) return;
    const ordered = getOrderedContextTracks(ctx, isShuffle, shuff);
    const currentIdx = ordered.findIndex(t => t.id === ct.id);
    if (currentIdx === -1) return;

    const targetOrderedIdx = currentIdx + 1 + (index - q.length);
    if (targetOrderedIdx < 0 || targetOrderedIdx >= ordered.length) return;

    const newOrdered = [...ordered];
    newOrdered.splice(targetOrderedIdx, 1);

    setPlaybackContext({ ...ctx, tracks: newOrdered });
    if (isShuffle) {
      setShuffledIndices(newOrdered.map((_, i) => i));
    }
  }, []);

  const reorderQueue = useCallback(
    (fromIndex: number, toIndex: number) => {
      const {
        queue: q,
        currentTrack: ct,
        playbackContext: ctx,
        shuffleMode: isShuffle,
        shuffledIndices: shuff,
      } = stateRef.current;

      const ctxUpcoming = getContextUpcoming(ct, ctx, isShuffle, shuff);
      const combined = [...q, ...ctxUpcoming];
      if (
        fromIndex < 0 ||
        fromIndex >= combined.length ||
        toIndex < 0 ||
        toIndex >= combined.length
      ) {
        return;
      }

      if (fromIndex < q.length && toIndex < q.length) {
        setQueue(prev => {
          const copy = [...prev];
          const [moved] = copy.splice(fromIndex, 1);
          copy.splice(toIndex, 0, moved);
          return copy;
        });
        return;
      }

      const [moved] = combined.splice(fromIndex, 1);
      combined.splice(toIndex, 0, moved);
      setQueue(combined);

      if (ct && ctx) {
        const ordered = getOrderedContextTracks(ctx, isShuffle, shuff);
        const currentIdx = ordered.findIndex(t => t.id === ct.id);
        if (currentIdx >= 0) {
          const kept = ordered.slice(0, currentIdx + 1);
          setPlaybackContext({ ...ctx, tracks: kept });
          if (isShuffle) {
            setShuffledIndices(kept.map((_, i) => i));
          }
        }
      }
    },
    [getContextUpcoming]
  );

  const setFullQueue = useCallback((tracks: Track[]) => {
    setQueue(tracks);
  }, []);

  const clearQueue = useCallback(() => {
    setQueue([]);
    const {
      currentTrack: ct,
      playbackContext: ctx,
      shuffleMode: isShuffle,
      shuffledIndices: shuff,
    } = stateRef.current;

    if (ct && ctx) {
      const ordered = getOrderedContextTracks(ctx, isShuffle, shuff);
      const currentIdx = ordered.findIndex(t => t.id === ct.id);
      if (currentIdx >= 0) {
        const kept = ordered.slice(0, currentIdx + 1);
        setPlaybackContext({ ...ctx, tracks: kept });
        if (isShuffle) {
          setShuffledIndices(kept.map((_, i) => i));
        }
      }
    }
  }, []);

  const getQueueSnapshot = useCallback(() => {
    const { queue: q, playbackContext: ctx, shuffledIndices: shuff } = stateRef.current;
    return {
      queue: [...q],
      playbackContext: ctx ? { ...ctx, tracks: [...ctx.tracks] } : null,
      shuffledIndices: [...shuff],
    };
  }, []);

  const restoreQueueState = useCallback(
    (snapshot: { queue: Track[]; playbackContext: PlaybackContextData | null; shuffledIndices: number[] }) => {
      setQueue(snapshot.queue);
      setPlaybackContext(snapshot.playbackContext);
      setShuffledIndices(snapshot.shuffledIndices);
    },
    []
  );

  const pause = useCallback(async () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    desiredPlayingRef.current = false;
    clearStallWatchdog();
    setIsResolving(false);
    try {
      player.pause();
    } catch {
      // Ignored
    }
    persistSession(Math.round((lastKnownPositionSecRef.current || 0) * 1000));
  }, [clearStallWatchdog, persistSession, player]);

  const resume = useCallback(async () => {
    const ct = stateRef.current.currentTrack;
    if (!ct) return;

    if (playbackError || loadedTrackIdRef.current !== ct.id || !player.isLoaded) {
      const seekMs = restoredPositionMs > 500
        ? restoredPositionMs
        : Math.round((lastKnownPositionSecRef.current || 0) * 1000);
      await resolveAndPlay(ct, {
        forceRefresh: Boolean(playbackError),
        seekToMs: seekMs > 500 ? seekMs : undefined,
      });
      return;
    }

    await ensureAudioMode();
    setHasEnded(false);
    desiredPlayingRef.current = true;
    player.play();
  }, [ensureAudioMode, playbackError, player, resolveAndPlay, restoredPositionMs]);

  const seek = useCallback(
    async (ms: number) => {
      const clampedMs = Math.max(0, ms);
      lastKnownPositionSecRef.current = clampedMs / 1000;
      if (loadedTrackIdRef.current !== stateRef.current.currentTrack?.id || !player.isLoaded) {
        pendingSeekMsRef.current = clampedMs;
        setRestoredPositionMs(clampedMs);
        return;
      }
      try {
        await player.seekTo(clampedMs / 1000);
      } catch (e) {
        console.warn('[AudioContext] Seek failed:', e);
      }
    },
    [player]
  );

  const clearPlaybackError = useCallback(() => {
    setPlaybackError(null);
  }, []);

  const currentTimeMs =
    loadedTrackIdRef.current === currentTrack?.id && player.isLoaded
      ? (status.currentTime || 0) * 1000
      : restoredPositionMs;

  const value = useMemo<AudioContextType>(
    () => ({
      currentTrack,
      playbackContext,
      queue,
      upcomingTracks,
      shuffleMode,
      repeatMode,
      autoplay,
      playerState,
      isResolving,
      isPlaying,
      isBuffering,
      isLoaded: status.isLoaded,
      hasNext,
      hasPrevious,
      currentTimeMs,
      durationMs: (status.duration || 0) * 1000,
      playbackError,
      player,
      playTrack,
      retryPlayback,
      pause,
      resume,
      seek,
      next,
      previous,
      toggleShuffle,
      toggleRepeat,
      setAutoplay,
      playNext,
      addToQueue,
      removeFromQueue,
      reorderQueue,
      setFullQueue,
      clearQueue,
      restoreQueueState,
      getQueueSnapshot,
      clearPlaybackError,
    }),
    [
      currentTrack,
      playbackContext,
      queue,
      upcomingTracks,
      shuffleMode,
      repeatMode,
      autoplay,
      playerState,
      isResolving,
      isPlaying,
      isBuffering,
      status.isLoaded,
      hasNext,
      hasPrevious,
      currentTimeMs,
      status.duration,
      playbackError,
      player,
      playTrack,
      retryPlayback,
      pause,
      resume,
      seek,
      next,
      previous,
      toggleShuffle,
      toggleRepeat,
      playNext,
      addToQueue,
      removeFromQueue,
      reorderQueue,
      setFullQueue,
      clearQueue,
      restoreQueueState,
      getQueueSnapshot,
      clearPlaybackError,
    ]
  );

  return <AudioContext.Provider value={value}>{children}</AudioContext.Provider>;
};

export const useAudio = () => {
  const context = useContext(AudioContext);
  if (context === undefined) {
    throw new Error('useAudio must be used within an AudioProvider');
  }
  return context;
};
