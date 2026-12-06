import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Dimensions,
  ActivityIndicator,
  Keyboard,
  RefreshControl,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { Artwork } from './Artwork';
import { BrandGradient } from './BrandGradient';
import { HomeFeedSkeleton } from './SkeletonLoader';
import { useTheme } from '../theme/useTheme';
import { useUserPreferences } from '../context/UserPreferencesContext';
import {
  fetchYouTubeSuggestions,
  searchYouTubeVideos,
  SearchTrackItem,
} from '../services/searchService';

const { width } = Dimensions.get('window');
const VIDEO_CARD_WIDTH = width - 32;
const VIDEO_HISTORY_KEY = '@JerryTunes_video_search_history';

interface VideoSectionProps {
  recommendedVideos: SearchTrackItem[];
  feedLoading: boolean;
  refreshing: boolean;
  onRefreshFeed: () => void;
  bottomPadding: number;
  isOfflineOnly: boolean;
  onPlayVideo: (video: SearchTrackItem) => void;
  onOpenOptions: (video: SearchTrackItem) => void;
}

export const VideoSection: React.FC<VideoSectionProps> = ({
  recommendedVideos,
  feedLoading,
  refreshing,
  onRefreshFeed,
  bottomPadding,
  isOfflineOnly,
  onPlayVideo,
  onOpenOptions,
}) => {
  const { colors, palette, typography, isDark } = useTheme();
  const { country } = useUserPreferences();
  const accentTextColor = isDark ? palette.brandRoseSoft : palette.brandMagentaDeep;

  const [query, setQuery] = useState('');
  const [isInputFocused, setIsInputFocused] = useState(false);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [results, setResults] = useState<SearchTrackItem[]>([]);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const [videoHistory, setVideoHistory] = useState<string[]>([]);

  const inputRef = useRef<any>(null);
  const resultsTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const suggestTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const resultsAbortRef = useRef<AbortController | null>(null);
  const suggestAbortRef = useRef<AbortController | null>(null);
  const requestSeqRef = useRef(0);
  const suggestSeqRef = useRef(0);

  useEffect(() => {
    AsyncStorage.getItem(VIDEO_HISTORY_KEY)
      .then((raw) => {
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) setVideoHistory(parsed);
        }
      })
      .catch(() => {});

    return () => {
      if (resultsTimerRef.current) clearTimeout(resultsTimerRef.current);
      if (suggestTimerRef.current) clearTimeout(suggestTimerRef.current);
      resultsAbortRef.current?.abort();
      suggestAbortRef.current?.abort();
    };
  }, []);

  const saveVideoHistory = useCallback((nextHistory: string[]) => {
    setVideoHistory(nextHistory);
    AsyncStorage.setItem(VIDEO_HISTORY_KEY, JSON.stringify(nextHistory)).catch(() => {});
  }, []);

  const runVideoSearch = useCallback(
    async (rawText: string, saveToHistory: boolean = false) => {
      const clean = rawText.trim();
      if (!clean) {
        resultsAbortRef.current?.abort();
        setResults([]);
        setSearching(false);
        setError(null);
        setHasSearched(false);
        return;
      }

      if (isOfflineOnly) {
        setSearching(false);
        setError('Offline Mode is active. Disable Offline Mode in Settings to search YouTube videos.');
        setHasSearched(true);
        return;
      }

      resultsAbortRef.current?.abort();
      const controller = new AbortController();
      resultsAbortRef.current = controller;
      const seq = ++requestSeqRef.current;

      setSearching(true);
      setError(null);

      try {
        const found = await searchYouTubeVideos(clean, {
          countryCode: country?.code || 'US',
          signal: controller.signal,
          limit: 24,
        });
        if (controller.signal.aborted || seq !== requestSeqRef.current) return;
        setResults(found);
        setHasSearched(true);
        if (saveToHistory && found.length > 0) {
          saveVideoHistory([
            clean,
            ...videoHistory.filter((q) => q.toLowerCase() !== clean.toLowerCase()),
          ].slice(0, 8));
        }
      } catch (err: any) {
        if (err?.name === 'AbortError' || controller.signal.aborted || seq !== requestSeqRef.current) {
          return;
        }
        setError(err?.message || 'Unable to load YouTube video results.');
        setHasSearched(true);
      } finally {
        if (!controller.signal.aborted && seq === requestSeqRef.current) {
          setSearching(false);
        }
      }
    },
    [country?.code, isOfflineOnly, saveVideoHistory, videoHistory]
  );

  const runSuggestions = useCallback(
    async (rawText: string) => {
      const clean = rawText.trim();
      if (!clean || isOfflineOnly) {
        suggestAbortRef.current?.abort();
        setSuggestions([]);
        return;
      }

      suggestAbortRef.current?.abort();
      const controller = new AbortController();
      suggestAbortRef.current = controller;
      const seq = ++suggestSeqRef.current;

      const items = await fetchYouTubeSuggestions(clean, controller.signal);
      if (controller.signal.aborted || seq !== suggestSeqRef.current) return;
      setSuggestions(items);
    },
    [isOfflineOnly]
  );

  const handleQueryChange = (text: string) => {
    setQuery(text);
    if (resultsTimerRef.current) clearTimeout(resultsTimerRef.current);
    if (suggestTimerRef.current) clearTimeout(suggestTimerRef.current);

    if (!text.trim()) {
      resultsAbortRef.current?.abort();
      suggestAbortRef.current?.abort();
      setSuggestions([]);
      setResults([]);
      setSearching(false);
      setError(null);
      setHasSearched(false);
      return;
    }

    // Fast autocomplete suggestions (150ms) + smooth video search-as-you-type (320ms)
    // Intentionally keep previous results visible during typing so UI never flickers.
    suggestTimerRef.current = setTimeout(() => {
      runSuggestions(text);
    }, 150);

    setSearching(true);
    resultsTimerRef.current = setTimeout(() => {
      runVideoSearch(text, false);
    }, 320);
  };

  const handleClear = () => {
    if (resultsTimerRef.current) clearTimeout(resultsTimerRef.current);
    if (suggestTimerRef.current) clearTimeout(suggestTimerRef.current);
    resultsAbortRef.current?.abort();
    suggestAbortRef.current?.abort();
    setQuery('');
    setSuggestions([]);
    setResults([]);
    setSearching(false);
    setError(null);
    setHasSearched(false);
    inputRef.current?.focus();
  };

  const handleSelectSuggestion = (text: string) => {
    if (resultsTimerRef.current) clearTimeout(resultsTimerRef.current);
    if (suggestTimerRef.current) clearTimeout(suggestTimerRef.current);
    Keyboard.dismiss();
    setIsInputFocused(false);
    setSuggestions([]);
    setQuery(text);
    runVideoSearch(text, true);
  };

  const isSearchingMode = query.trim().length > 0;
  const displayedVideos = isSearchingMode ? results : recommendedVideos;

  return (
    <View style={styles.wrapper}>
      {/* Dedicated YouTube-Style Video Search Bar */}
      <View style={styles.searchHeader}>
        <View
          style={[
            styles.searchBar,
            {
              backgroundColor: colors.surface,
              borderColor: isInputFocused ? colors.primary : colors.border,
            },
          ]}
        >
          <Ionicons name="logo-youtube" size={20} color={colors.primary} style={{ marginRight: 10 }} />
          <TextInput
            ref={inputRef}
            style={[styles.searchInput, { color: colors.text, fontFamily: typography.families.medium }]}
            placeholder="Search YouTube videos..."
            placeholderTextColor={colors.textMuted}
            value={query}
            onChangeText={handleQueryChange}
            onFocus={() => setIsInputFocused(true)}
            onBlur={() => setTimeout(() => setIsInputFocused(false), 160)}
            returnKeyType="search"
            onSubmitEditing={() => {
              if (query.trim()) handleSelectSuggestion(query.trim());
            }}
            autoCapitalize="none"
            autoCorrect={false}
          />
          {searching && (
            <ActivityIndicator size="small" color={colors.primary} style={{ marginRight: 8 }} />
          )}
          {query.length > 0 && (
            <TouchableOpacity
              onPress={handleClear}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              accessibilityLabel="Clear video search"
            >
              <Ionicons name="close-circle" size={20} color={colors.textMuted} />
            </TouchableOpacity>
          )}
        </View>

        {/* Live YouTube Autocomplete Suggestions */}
        {isInputFocused && suggestions.length > 0 && (
          <View
            style={[
              styles.suggestionsCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            {suggestions.slice(0, 6).map((sug, idx) => (
              <View
                key={`vsug-${idx}-${sug}`}
                style={[
                  styles.suggestionRow,
                  idx < Math.min(suggestions.length, 6) - 1 && {
                    borderBottomWidth: StyleSheet.hairlineWidth,
                    borderBottomColor: colors.border,
                  },
                ]}
              >
                <TouchableOpacity
                  style={styles.suggestionMainTap}
                  onPress={() => handleSelectSuggestion(sug)}
                  activeOpacity={0.7}
                >
                  <Ionicons name="search" size={16} color={colors.textMuted} style={{ marginRight: 12 }} />
                  <Text style={[styles.suggestionText, { color: colors.text }]} numberOfLines={1}>
                    {sug}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => handleQueryChange(sug)}
                  style={styles.fillArrowBtn}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Ionicons name="arrow-up-outline" size={16} color={colors.textMuted} style={{ transform: [{ rotate: '-45deg' }] }} />
                </TouchableOpacity>
              </View>
            ))}
          </View>
        )}

        {/* Recent Video Searches when input focused & empty */}
        {isInputFocused && !isSearchingMode && videoHistory.length > 0 && (
          <View
            style={[
              styles.suggestionsCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <View style={styles.historyHeader}>
              <Text style={[styles.historyLabel, { color: colors.textSecondary }]}>RECENT VIDEO SEARCHES</Text>
              <TouchableOpacity onPress={() => saveVideoHistory([])}>
                <Text style={[styles.clearText, { color: accentTextColor }]}>Clear</Text>
              </TouchableOpacity>
            </View>
            {videoHistory.slice(0, 5).map((item, idx) => (
              <TouchableOpacity
                key={`vhist-${idx}-${item}`}
                style={[
                  styles.suggestionRow,
                  idx < Math.min(videoHistory.length, 5) - 1 && {
                    borderBottomWidth: StyleSheet.hairlineWidth,
                    borderBottomColor: colors.border,
                  },
                ]}
                onPress={() => handleSelectSuggestion(item)}
              >
                <Ionicons name="time-outline" size={16} color={colors.textMuted} style={{ marginRight: 12 }} />
                <Text style={[styles.suggestionText, { color: colors.text, flex: 1 }]} numberOfLines={1}>
                  {item}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        )}
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={{ paddingBottom: bottomPadding, paddingHorizontal: 16 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        refreshControl={
          !isSearchingMode && !isOfflineOnly ? (
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefreshFeed}
              tintColor={colors.primary}
              colors={[palette.brandPinkStart, palette.brandPinkEnd]}
            />
          ) : undefined
        }
      >
        {!isSearchingMode && (
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionSubTag, { color: accentTextColor }]}>VIDEO MODE</Text>
            <Text style={[styles.sectionTitle, { color: colors.text, fontFamily: typography.families.extrabold }]}>
              Recommended Videos
            </Text>
          </View>
        )}

        {isSearchingMode && (
          <View style={styles.resultsBar}>
            <Text style={[styles.resultsBarText, { color: colors.textSecondary }]} numberOfLines={1}>
              {searching && displayedVideos.length === 0
                ? `Searching "${query.trim()}"...`
                : `YouTube results for "${query.trim()}"`}
            </Text>
            {searching && displayedVideos.length > 0 && (
              <Text style={[styles.updatingTag, { color: accentTextColor }]}>Updating...</Text>
            )}
          </View>
        )}

        {error && displayedVideos.length === 0 ? (
          <View style={styles.emptyBox}>
            <Ionicons name="alert-circle-outline" size={42} color={colors.danger} style={{ marginBottom: 10 }} />
            <Text style={[styles.emptyTitle, { color: colors.text }]}>Video Search Unavailable</Text>
            <Text style={[styles.emptyDesc, { color: colors.textSecondary }]}>{error}</Text>
            <TouchableOpacity
              onPress={() => runVideoSearch(query, false)}
              style={styles.retryWrap}
              activeOpacity={0.85}
            >
              <BrandGradient style={styles.retryBtn}>
                <Text style={styles.retryText}>Retry</Text>
              </BrandGradient>
            </TouchableOpacity>
          </View>
        ) : (!isSearchingMode && feedLoading && displayedVideos.length === 0) ||
          (isSearchingMode && searching && displayedVideos.length === 0) ? (
          <HomeFeedSkeleton />
        ) : displayedVideos.length === 0 ? (
          <View style={styles.emptyBox}>
            <Ionicons name="videocam-outline" size={44} color={colors.textMuted} style={{ marginBottom: 12 }} />
            <Text style={[styles.emptyTitle, { color: colors.text }]}>
              {isSearchingMode && hasSearched ? 'No Videos Found' : 'No Videos Loaded'}
            </Text>
            <Text style={[styles.emptyDesc, { color: colors.textSecondary }]}>
              {isSearchingMode
                ? 'Try different keywords or check your network connection.'
                : 'Pull down to refresh or type above to search YouTube videos.'}
            </Text>
          </View>
        ) : (
          displayedVideos.map((vid, index) => (
            <TouchableOpacity
              key={`vid-${vid.id}-${index}`}
              style={[styles.videoCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
              activeOpacity={0.86}
              onPress={() => {
                Keyboard.dismiss();
                onPlayVideo(vid);
              }}
            >
              <View style={styles.thumbnailWrapper}>
                <Artwork
                  url={vid.artworkUrl}
                  size={VIDEO_CARD_WIDTH}
                  iconName="videocam"
                  style={styles.videoThumbnail}
                />
                <BrandGradient style={styles.videoPlayBadge}>
                  <Ionicons name="play" size={16} color="#FFFFFF" style={{ marginLeft: 2 }} />
                </BrandGradient>
                {Boolean(vid.duration) && (
                  <View style={styles.durationBadge}>
                    <Text style={styles.durationBadgeText}>{vid.duration}</Text>
                  </View>
                )}
              </View>

              <View style={styles.videoMetaRow}>
                {vid.channelAvatar ? (
                  <Artwork url={vid.channelAvatar} size={36} iconName="person" style={styles.channelAvatarImg} />
                ) : (
                  <BrandGradient horizontal={false} style={styles.channelAvatarPlaceholder}>
                    <Ionicons name="videocam" size={16} color="#FFFFFF" />
                  </BrandGradient>
                )}
                <View style={styles.videoMetaInfo}>
                  <Text
                    style={[styles.videoTitle, { color: colors.text, fontFamily: typography.families.semibold }]}
                    numberOfLines={2}
                  >
                    {vid.title}
                  </Text>
                  <Text style={[styles.videoSubtitle, { color: colors.textSecondary }]} numberOfLines={1}>
                    {[vid.artist, vid.views, vid.uploadedAt].filter(Boolean).join(' • ') || 'YouTube Video'}
                  </Text>
                </View>
                <TouchableOpacity
                  style={styles.dotsBtn}
                  onPress={() => onOpenOptions(vid)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Ionicons name="ellipsis-vertical" size={18} color={colors.textMuted} />
                </TouchableOpacity>
              </View>
            </TouchableOpacity>
          ))
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: { flex: 1 },
  searchHeader: {
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 10,
    zIndex: 20,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 46,
    borderRadius: 23,
    borderWidth: 1,
    paddingHorizontal: 14,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
  },
  suggestionsCard: {
    marginTop: 8,
    borderRadius: 18,
    borderWidth: 0.75,
    overflow: 'hidden',
  },
  historyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 6,
  },
  historyLabel: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  clearText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  suggestionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  suggestionMainTap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  suggestionText: {
    fontSize: 14.5,
    flex: 1,
  },
  fillArrowBtn: {
    padding: 4,
    marginLeft: 8,
  },
  scroll: { flex: 1 },
  sectionHeader: {
    paddingTop: 4,
    paddingBottom: 12,
  },
  sectionSubTag: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.9,
    marginBottom: 2,
  },
  sectionTitle: {
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: -0.6,
  },
  resultsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
    paddingHorizontal: 2,
  },
  resultsBarText: {
    fontSize: 13,
    fontWeight: '600',
    flex: 1,
    marginRight: 8,
  },
  updatingTag: {
    fontSize: 12,
    fontWeight: '700',
  },
  emptyBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
    paddingVertical: 54,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 8,
  },
  emptyDesc: {
    fontSize: 13.5,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 18,
  },
  retryWrap: {
    borderRadius: 20,
    overflow: 'hidden',
  },
  retryBtn: {
    paddingHorizontal: 22,
    paddingVertical: 10,
    borderRadius: 20,
  },
  retryText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  videoCard: {
    marginBottom: 16,
    borderRadius: 22,
    borderWidth: 0.75,
    overflow: 'hidden',
  },
  thumbnailWrapper: {
    width: '100%',
    height: Math.round((VIDEO_CARD_WIDTH * 9) / 16),
    position: 'relative',
    backgroundColor: '#121016',
  },
  videoThumbnail: {
    width: '100%',
    height: '100%',
  },
  videoPlayBadge: {
    position: 'absolute',
    bottom: 12,
    left: 12,
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  durationBadge: {
    position: 'absolute',
    bottom: 12,
    right: 12,
    backgroundColor: 'rgba(10, 9, 13, 0.80)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  durationBadgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  videoMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
  },
  channelAvatarImg: {
    borderRadius: 18,
  },
  channelAvatarPlaceholder: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  videoMetaInfo: {
    flex: 1,
    marginLeft: 12,
    marginRight: 8,
  },
  videoTitle: {
    fontSize: 15,
    fontWeight: '600',
    lineHeight: 20,
  },
  videoSubtitle: {
    fontSize: 12,
    marginTop: 3,
  },
  dotsBtn: {
    padding: 6,
  },
});
