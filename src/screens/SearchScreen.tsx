import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  StyleSheet,
  ActivityIndicator,
  Text,
  TouchableOpacity,
  TextInput,
  ScrollView,
  Dimensions,
  Keyboard,
  NativeSyntheticEvent,
  NativeScrollEvent,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAudio } from '../context/AudioContext';
import { useOffline } from '../context/OfflineContext';
import { useHistory } from '../context/HistoryContext';
import { useUserPreferences } from '../context/UserPreferencesContext';
import { useTabInteraction } from '../context/TabInteractionContext';
import { TrackOptionsSheet } from '../components/TrackOptionsSheet';
import { Artwork } from '../components/Artwork';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/useTheme';
import { palette } from '../theme/colors';
import { BrandGradient } from '../components/BrandGradient';
import { getMiniPlayerBottomOffset } from '../navigation/MainNavigator';
import {
  searchMusicTracks,
  searchAlbums,
  searchArtists,
  searchPlaylists,
  SearchTrackItem,
  SearchAlbumItem,
  SearchArtistItem,
  SearchPlaylistItem,
} from '../services/searchService';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const TILE_WIDTH = (SCREEN_WIDTH - 44) / 2;

type SearchCategory = 'All' | 'Songs' | 'Albums' | 'Artists' | 'Playlists';
const CATEGORIES: SearchCategory[] = ['All', 'Songs', 'Albums', 'Artists', 'Playlists'];

const GENRE_TILES = [
  { id: 'g1', title: 'New releases', query: 'new music releases songs', icon: 'sparkles' as const, bg: palette.genreTileColors[0] },
  { id: 'g2', title: 'Charts', query: 'top hit songs music chart', icon: 'trending-up' as const, bg: palette.genreTileColors[1] },
  { id: 'g3', title: 'Chill', query: 'chill lofi acoustic music songs', icon: 'moon' as const, bg: palette.genreTileColors[3] },
  { id: 'g4', title: 'Focus & Study', query: 'instrumental focus study music', icon: 'headset' as const, bg: palette.genreTileColors[4] },
  { id: 'g5', title: 'Energize', query: 'upbeat workout pop hip hop songs', icon: 'flash' as const, bg: palette.genreTileColors[5] },
  { id: 'g6', title: 'Acoustic', query: 'acoustic unplugged songs', icon: 'musical-notes' as const, bg: palette.genreTileColors[2] },
];

interface CachedCategoryBundle {
  tracks: SearchTrackItem[];
  albums: SearchAlbumItem[];
  artists: SearchArtistItem[];
  playlists: SearchPlaylistItem[];
  loadedAll: boolean;
  loadedAlbums: boolean;
  loadedArtists: boolean;
  loadedPlaylists: boolean;
}

const emptyBundle = (): CachedCategoryBundle => ({
  tracks: [],
  albums: [],
  artists: [],
  playlists: [],
  loadedAll: false,
  loadedAlbums: false,
  loadedArtists: false,
  loadedPlaylists: false,
});

export const SearchScreen = () => {
  const [searchQuery, setSearchQuery] = useState('');
  const [bundle, setBundle] = useState<CachedCategoryBundle>(emptyBundle);
  const [activeFilter, setActiveFilter] = useState<SearchCategory>('All');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchHistory, setSearchHistory] = useState<string[]>([]);
  const [selectedTrack, setSelectedTrack] = useState<any>(null);

  const { playTrack, currentTrack, isPlaying, isBuffering, pause, resume } = useAudio();
  const { isOfflineOnly, offlineTracks, downloadedAlbums, offlineMetadata } = useOffline();
  const { history } = useHistory();
  const { country } = useUserPreferences();
  const { registerSearchRetapHandler } = useTabInteraction();
  const { colors, palette: themePalette, typography, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();

  const searchTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchAbortRef = useRef<AbortController | null>(null);
  const requestSeqRef = useRef(0);
  const loadedQueryKeyRef = useRef<string>('');
  const queryCacheRef = useRef<Map<string, CachedCategoryBundle>>(new Map());

  const inputRef = useRef<any>(null);
  const pagerRef = useRef<any>(null);
  const idleScrollRef = useRef<any>(null);
  const pageScrollRefs = useRef<Record<string, any>>({});
  const scrollOffsetsRef = useRef<Record<string, number>>({});
  const returningFromDetailRef = useRef(false);
  const activeFilterRef = useRef<SearchCategory>('All');
  const searchQueryRef = useRef('');

  useEffect(() => {
    activeFilterRef.current = activeFilter;
  }, [activeFilter]);

  useEffect(() => {
    searchQueryRef.current = searchQuery;
  }, [searchQuery]);

  useEffect(() => {
    AsyncStorage.getItem('@Koda_search_history')
      .then((stored) => {
        if (stored) {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed)) setSearchHistory(parsed);
        }
      })
      .catch(() => {});

    return () => {
      if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
      searchAbortRef.current?.abort();
    };
  }, []);

  const focusSearchInput = useCallback(() => {
    const input = inputRef.current;
    if (!input) return;
    // On Android, briefly blurring an already-focused input guarantees the IME re-opens
    if (input.isFocused?.()) {
      input.blur();
      setTimeout(() => {
        inputRef.current?.focus();
      }, 45);
    } else {
      setTimeout(() => {
        inputRef.current?.focus();
      }, 45);
    }
  }, []);

  // Second-tap on bottom Search tab: scroll to top, focus search input, open keyboard
  useEffect(() => {
    return registerSearchRetapHandler(() => {
      if (searchQueryRef.current.trim().length === 0) {
        idleScrollRef.current?.scrollTo({ y: 0, animated: true });
      } else {
        pageScrollRefs.current[activeFilterRef.current]?.scrollTo({ y: 0, animated: true });
      }
      focusSearchInput();
    });
  }, [registerSearchRetapHandler, focusSearchInput]);

  // Smart back navigation: returning from a search result detail restores scroll + focuses input
  useEffect(() => {
    const unsub = navigation.addListener('focus', () => {
      if (returningFromDetailRef.current) {
        returningFromDetailRef.current = false;
        const cat = activeFilterRef.current;
        const savedY = scrollOffsetsRef.current[cat] || 0;
        const idx = CATEGORIES.indexOf(cat);
        if (idx >= 0) {
          pagerRef.current?.scrollTo({ x: idx * SCREEN_WIDTH, animated: false });
        }
        setTimeout(() => {
          pageScrollRefs.current[cat]?.scrollTo({ y: savedY, animated: false });
          focusSearchInput();
        }, 90);
      }
    });
    return unsub;
  }, [navigation, focusSearchInput]);

  const saveHistory = useCallback((newHistory: string[]) => {
    setSearchHistory(newHistory);
    AsyncStorage.setItem('@Koda_search_history', JSON.stringify(newHistory)).catch(() => {});
  }, []);

  const updateQueryBundle = useCallback((queryKey: string, nextBundle: CachedCategoryBundle) => {
    if (queryCacheRef.current.size >= 30) {
      const oldest = queryCacheRef.current.keys().next().value;
      if (oldest) queryCacheRef.current.delete(oldest);
    }
    queryCacheRef.current.set(queryKey, nextBundle);
    setBundle(nextBundle);
  }, []);

  const executeSearch = useCallback(
    async (text: string, filterOverride?: SearchCategory, saveToHist: boolean = false) => {
      const query = text.trim();
      const filter = filterOverride || activeFilterRef.current;
      const countryCode = country?.code || 'US';

      if (!query) {
        searchAbortRef.current?.abort();
        loadedQueryKeyRef.current = '';
        setBundle(emptyBundle());
        setLoading(false);
        setError(null);
        return;
      }

      if (isOfflineOnly) {
        const qLower = query.toLowerCase();
        const resolvedOffline = offlineTracks.map((ot) => {
          return (
            offlineMetadata[ot.id] ||
            history.find((h) => h.id === ot.id) || {
              id: ot.id,
              title: `Track ${ot.id}`,
              artist: 'Offline Track',
              duration: '',
              artworkUrl: '',
            }
          );
        });

        const matchedSongs = resolvedOffline.filter(
          (t) => t.title?.toLowerCase().includes(qLower) || t.artist?.toLowerCase().includes(qLower)
        );
        const matchedLocalAlbums = downloadedAlbums.filter(
          (a) => a.title?.toLowerCase().includes(qLower) || a.artist?.toLowerCase().includes(qLower)
        );

        setBundle({
          tracks: matchedSongs as any,
          albums: matchedLocalAlbums as any,
          artists: [],
          playlists: [],
          loadedAll: true,
          loadedAlbums: true,
          loadedArtists: true,
          loadedPlaylists: true,
        });
        setLoading(false);
        setError(null);
        return;
      }

      const queryKey = `${countryCode}:${query.toLowerCase()}`;
      const existingCached = queryCacheRef.current.get(queryKey) || emptyBundle();

      // If this category for this query is already cached, render immediately with zero network call
      if (
        (filter === 'All' && existingCached.loadedAll) ||
        (filter === 'Songs' && existingCached.loadedAll) ||
        (filter === 'Albums' && existingCached.loadedAlbums) ||
        (filter === 'Artists' && existingCached.loadedArtists) ||
        (filter === 'Playlists' && existingCached.loadedPlaylists)
      ) {
        loadedQueryKeyRef.current = queryKey;
        setBundle(existingCached);
        setLoading(false);
        setError(null);
        return;
      }

      searchAbortRef.current?.abort();
      const controller = new AbortController();
      searchAbortRef.current = controller;
      const seq = ++requestSeqRef.current;

      setLoading(true);
      setError(null);

      try {
        const baseBundle: CachedCategoryBundle =
          loadedQueryKeyRef.current === queryKey ? { ...existingCached } : emptyBundle();

        if (filter === 'All' || filter === 'Songs') {
          const [tracks, albums, artists] = await Promise.all([
            searchMusicTracks(query, { countryCode, signal: controller.signal, limit: 25 }),
            searchAlbums(query, { countryCode, signal: controller.signal, limit: 8 }).catch(() => []),
            searchArtists(query, { countryCode, signal: controller.signal, limit: 8 }).catch(() => []),
          ]);
          if (controller.signal.aborted || seq !== requestSeqRef.current) return;

          const next: CachedCategoryBundle = {
            ...baseBundle,
            tracks,
            albums: albums.length > 0 ? albums : baseBundle.albums,
            artists: artists.length > 0 ? artists : baseBundle.artists,
            loadedAll: true,
          };
          loadedQueryKeyRef.current = queryKey;
          updateQueryBundle(queryKey, next);
        } else if (filter === 'Albums') {
          const albums = await searchAlbums(query, { countryCode, signal: controller.signal, limit: 16 });
          if (controller.signal.aborted || seq !== requestSeqRef.current) return;
          const next: CachedCategoryBundle = {
            ...baseBundle,
            albums,
            loadedAlbums: true,
          };
          loadedQueryKeyRef.current = queryKey;
          updateQueryBundle(queryKey, next);
        } else if (filter === 'Artists') {
          const [artists, tracks] = await Promise.all([
            searchArtists(query, { countryCode, signal: controller.signal, limit: 12 }),
            baseBundle.tracks.length > 0
              ? Promise.resolve(baseBundle.tracks)
              : searchMusicTracks(query, { countryCode, signal: controller.signal, limit: 12 }).catch(() => []),
          ]);
          if (controller.signal.aborted || seq !== requestSeqRef.current) return;
          const next: CachedCategoryBundle = {
            ...baseBundle,
            artists,
            tracks,
            loadedArtists: true,
          };
          loadedQueryKeyRef.current = queryKey;
          updateQueryBundle(queryKey, next);
        } else if (filter === 'Playlists') {
          const playlists = await searchPlaylists(query, { countryCode, signal: controller.signal });
          if (controller.signal.aborted || seq !== requestSeqRef.current) return;
          const next: CachedCategoryBundle = {
            ...baseBundle,
            playlists,
            loadedPlaylists: true,
          };
          loadedQueryKeyRef.current = queryKey;
          updateQueryBundle(queryKey, next);
        }

        if (saveToHist) {
          saveHistory([
            query,
            ...searchHistory.filter((q) => q.toLowerCase() !== query.toLowerCase()),
          ].slice(0, 10));
        }
      } catch (e: any) {
        if (e?.name === 'AbortError' || controller.signal.aborted || seq !== requestSeqRef.current) {
          return;
        }
        setError(e?.message || 'Network error searching tracks');
      } finally {
        if (!controller.signal.aborted && seq === requestSeqRef.current) {
          setLoading(false);
        }
      }
    },
    [
      country?.code,
      isOfflineOnly,
      offlineTracks,
      offlineMetadata,
      history,
      downloadedAlbums,
      updateQueryBundle,
      saveHistory,
      searchHistory,
    ]
  );

  const handleClearSearch = () => {
    if (searchTimeoutRef.current) {
      clearTimeout(searchTimeoutRef.current);
      searchTimeoutRef.current = null;
    }
    searchAbortRef.current?.abort();
    loadedQueryKeyRef.current = '';
    setSearchQuery('');
    setBundle(emptyBundle());
    setLoading(false);
    setError(null);
    inputRef.current?.clear();
    inputRef.current?.focus();
  };

  const handleSearch = (text: string) => {
    setSearchQuery(text);
    if (searchTimeoutRef.current) {
      clearTimeout(searchTimeoutRef.current);
      searchTimeoutRef.current = null;
    }

    if (!text.trim()) {
      searchAbortRef.current?.abort();
      loadedQueryKeyRef.current = '';
      setBundle(emptyBundle());
      setLoading(false);
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);
    searchTimeoutRef.current = setTimeout(() => {
      executeSearch(text, activeFilterRef.current, false);
    }, 280);
  };

  const handleFilterSelect = (filter: SearchCategory) => {
    const idx = CATEGORIES.indexOf(filter);
    setActiveFilter(filter);
    activeFilterRef.current = filter;
    if (idx >= 0) {
      pagerRef.current?.scrollTo({ x: idx * SCREEN_WIDTH, animated: true });
    }
    if (searchQuery.trim()) {
      executeSearch(searchQuery.trim(), filter, false);
    }
  };

  const handlePagerMomentumEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const offsetX = e.nativeEvent.contentOffset.x;
    const pageIndex = Math.round(offsetX / SCREEN_WIDTH);
    const nextCat = CATEGORIES[pageIndex];
    if (nextCat && nextCat !== activeFilterRef.current) {
      setActiveFilter(nextCat);
      activeFilterRef.current = nextCat;
      if (searchQuery.trim()) {
        executeSearch(searchQuery.trim(), nextCat, false);
      }
    }
  };

  const selectQuery = (q: string) => {
    Keyboard.dismiss();
    setSearchQuery(q);
    executeSearch(q, activeFilterRef.current, true);
  };

  const openResultScreen = (screenName: 'Artist' | 'AlbumDetail' | 'PlaylistDetail', params: Record<string, any>) => {
    returningFromDetailRef.current = true;
    navigation.navigate(screenName, { ...params, fromSearch: true });
  };

  const handleInstantPlayToggle = (item: SearchTrackItem) => {
    Keyboard.dismiss();
    if (currentTrack?.id === item.id) {
      if (isPlaying || isBuffering) pause();
      else resume();
    } else {
      playTrack(item as any, { source: 'search', tracks: bundle.tracks as any });
    }
  };

  const topTrack = bundle.tracks[0] || null;
  const topArtistMatch = bundle.artists[0] || null;
  const scrollBottomPad = getMiniPlayerBottomOffset(insets.bottom) + 84;
  const accentTextColor = isDark ? themePalette.brandRoseSoft : themePalette.brandMagentaDeep;

  const renderSongRow = (item: SearchTrackItem, idx: number, arr: SearchTrackItem[]) => {
    const isItemPlaying = currentTrack?.id === item.id && isPlaying;
    const isItemActive = currentTrack?.id === item.id;

    return (
      <TouchableOpacity
        key={`res-${item.id}-${idx}`}
        style={[
          styles.songResultRow,
          idx < arr.length - 1 && {
            borderBottomWidth: StyleSheet.hairlineWidth,
            borderBottomColor: colors.border,
          },
          isItemActive && { backgroundColor: colors.primarySurface },
        ]}
        activeOpacity={0.72}
        onPress={() => {
          Keyboard.dismiss();
          playTrack(item as any, { source: 'search', tracks: arr as any });
        }}
      >
        <TouchableOpacity
          style={[
            styles.instantPlayBtn,
            { backgroundColor: colors.pillBackground },
            isItemActive && { backgroundColor: colors.primary },
          ]}
          onPress={() => handleInstantPlayToggle(item)}
          activeOpacity={0.75}
        >
          {isItemActive && isBuffering ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Ionicons
              name={isItemPlaying ? 'pause' : 'play'}
              size={13}
              color={isItemActive ? '#FFFFFF' : colors.text}
              style={{ marginLeft: isItemPlaying ? 0 : 2 }}
            />
          )}
        </TouchableOpacity>

        <Artwork url={item.artworkUrl} size={46} style={styles.songResultArt} />
        <View style={styles.songResultInfo}>
          <Text
            style={[
              styles.songResultTitle,
              {
                color: isItemActive ? accentTextColor : colors.text,
                fontFamily: isItemActive ? typography.families.bold : typography.families.semibold,
              },
            ]}
            numberOfLines={1}
          >
            {item.title}
          </Text>
          <Text style={[styles.songResultArtist, { color: colors.textSecondary }]} numberOfLines={1}>
            {item.artist}
          </Text>
        </View>
        {Boolean(item.duration) && (
          <Text style={[styles.songResultDuration, { color: colors.textMuted }]}>
            {item.duration}
          </Text>
        )}
        <TouchableOpacity
          style={styles.dotsBtn}
          onPress={() => setSelectedTrack(item)}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Ionicons name="ellipsis-horizontal" size={18} color={colors.textMuted} />
        </TouchableOpacity>
      </TouchableOpacity>
    );
  };

  const renderCategoryPage = (category: SearchCategory) => {
    const hasTracks = bundle.tracks.length > 0;
    const hasAlbums = bundle.albums.length > 0;
    const hasArtists = bundle.artists.length > 0;
    const hasPlaylists = bundle.playlists.length > 0;

    const categoryHasData =
      category === 'All'
        ? hasTracks || hasAlbums || hasArtists
        : category === 'Songs'
        ? hasTracks
        : category === 'Albums'
        ? hasAlbums
        : category === 'Artists'
        ? hasArtists || hasTracks
        : hasPlaylists;

    return (
      <ScrollView
        key={`page-${category}`}
        ref={(el) => {
          pageScrollRefs.current[category] = el;
        }}
        style={{ width: SCREEN_WIDTH }}
        contentContainerStyle={{ paddingBottom: scrollBottomPad, paddingHorizontal: 16 }}
        showsVerticalScrollIndicator={false}
        nestedScrollEnabled
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        scrollEventThrottle={32}
        onScroll={(e) => {
          scrollOffsetsRef.current[category] = e.nativeEvent.contentOffset.y;
        }}
      >
        {loading && !categoryHasData ? (
          <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 48 }} />
        ) : error && !categoryHasData ? (
          <View style={styles.centerBox}>
            <Text style={[styles.errorText, { color: colors.danger }]}>{error}</Text>
            <TouchableOpacity
              style={styles.retryBtnWrap}
              onPress={() => executeSearch(searchQuery, category, false)}
              activeOpacity={0.85}
            >
              <BrandGradient style={styles.retryBtn}>
                <Text style={styles.retryBtnText}>Retry</Text>
              </BrandGradient>
            </TouchableOpacity>
          </View>
        ) : !categoryHasData ? (
          <View style={styles.centerBox}>
            <Text style={[styles.emptyTitle, { color: colors.text }]}>No {category.toLowerCase()} found</Text>
            <Text style={[styles.emptySubtitle, { color: colors.textSecondary }]}>
              {isOfflineOnly
                ? 'No downloaded items match your search. Try another query or disable Offline Mode.'
                : 'Try searching for a different song, artist, or album.'}
            </Text>
          </View>
        ) : (
          <View>
            {loading && (
              <View style={styles.inlineLoadingRow}>
                <ActivityIndicator size="small" color={colors.primary} style={{ marginRight: 8 }} />
                <Text style={[styles.inlineLoadingText, { color: colors.textSecondary }]}>Updating results...</Text>
              </View>
            )}

            {/* Top Result Card on All */}
            {category === 'All' && (topArtistMatch || topTrack) && (
              <View style={styles.topResultSection}>
                <Text style={[styles.subSectionTitle, { color: colors.text, fontFamily: typography.families.bold }]}>
                  Top result
                </Text>

                <TouchableOpacity
                  style={[styles.topResultCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
                  activeOpacity={0.85}
                  onPress={() => {
                    if (topArtistMatch) {
                      openResultScreen('Artist', {
                        artistName: topArtistMatch.name,
                        channelId: topTrack?.channelId,
                      });
                    } else if (topTrack) {
                      handleInstantPlayToggle(topTrack);
                    }
                  }}
                >
                  <Artwork
                    url={topArtistMatch?.artworkUrl || topTrack?.artworkUrl}
                    size={66}
                    iconName={topArtistMatch ? 'person' : 'musical-notes'}
                    style={topArtistMatch ? styles.topResultArt : [styles.topResultArt, { borderRadius: 14 }]}
                  />
                  <View style={styles.topResultInfo}>
                    <Text
                      style={[styles.topResultName, { color: colors.text, fontFamily: typography.families.bold }]}
                      numberOfLines={1}
                    >
                      {topArtistMatch ? topArtistMatch.name : topTrack?.title}
                    </Text>
                    <Text style={[styles.topResultCategory, { color: colors.textSecondary }]} numberOfLines={1}>
                      {topArtistMatch
                        ? `Artist${topArtistMatch.genre ? ` • ${topArtistMatch.genre}` : ''}`
                        : `Song • ${topTrack?.artist || 'Music'}`}
                    </Text>
                  </View>
                  {topTrack && (
                    <TouchableOpacity
                      style={styles.topResultPlayBtnWrap}
                      onPress={() => handleInstantPlayToggle(topTrack)}
                      activeOpacity={0.85}
                    >
                      <BrandGradient horizontal={false} style={styles.topResultPlayBtn}>
                        <Ionicons
                          name={currentTrack?.id === topTrack.id && isPlaying ? 'pause' : 'play'}
                          size={19}
                          color="#FFFFFF"
                          style={{ marginLeft: currentTrack?.id === topTrack.id && isPlaying ? 0 : 2 }}
                        />
                      </BrandGradient>
                    </TouchableOpacity>
                  )}
                </TouchableOpacity>
              </View>
            )}

            {/* Compact 2-Column Matched Albums Grid on All (avoids horizontal swipe conflict!) */}
            {category === 'All' && hasAlbums && (
              <View style={styles.matchedAlbumsSection}>
                <View style={styles.sectionHeaderRow}>
                  <Text style={[styles.subSectionTitle, { color: colors.text, fontFamily: typography.families.bold, marginBottom: 0 }]}>
                    Albums
                  </Text>
                  <TouchableOpacity onPress={() => handleFilterSelect('Albums')}>
                    <Text style={[styles.clearText, { color: accentTextColor }]}>See all</Text>
                  </TouchableOpacity>
                </View>
                <View style={styles.albumsGrid}>
                  {bundle.albums.slice(0, 4).map((alb, idx) => (
                    <TouchableOpacity
                      key={`grid-alb-${alb.id}-${idx}`}
                      style={[styles.albumGridCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
                      activeOpacity={0.78}
                      onPress={() => openResultScreen('AlbumDetail', { albumId: alb.id, albumData: alb })}
                    >
                      <Artwork url={alb.artworkUrl} size={TILE_WIDTH - 20} style={styles.albumGridArt} />
                      <Text
                        style={[styles.albumChipTitle, { color: colors.text, fontFamily: typography.families.semibold }]}
                        numberOfLines={1}
                      >
                        {alb.title}
                      </Text>
                      <Text style={[styles.albumChipArtist, { color: colors.textSecondary }]} numberOfLines={1}>
                        {alb.artist}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            )}

            {/* Albums Tab */}
            {category === 'Albums' && (
              <View style={styles.resultsListSection}>
                <Text style={[styles.subSectionTitle, { color: colors.text, fontFamily: typography.families.bold }]}>
                  Albums
                </Text>
                <View style={[styles.groupedListCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                  {bundle.albums.slice(0, 16).map((alb, idx, arr) => (
                    <TouchableOpacity
                      key={`alb-res-${alb.id}-${idx}`}
                      style={[
                        styles.playlistResultRow,
                        idx < arr.length - 1 && {
                          borderBottomWidth: StyleSheet.hairlineWidth,
                          borderBottomColor: colors.border,
                        },
                      ]}
                      activeOpacity={0.7}
                      onPress={() => openResultScreen('AlbumDetail', { albumId: alb.id, albumData: alb })}
                    >
                      <Artwork url={alb.artworkUrl} size={50} style={styles.playlistResultArt} />
                      <View style={styles.songResultInfo}>
                        <Text style={[styles.songResultTitle, { color: colors.text }]} numberOfLines={1}>
                          {alb.title}
                        </Text>
                        <Text style={[styles.songResultArtist, { color: colors.textSecondary }]} numberOfLines={1}>
                          {alb.artist} {alb.releaseYear ? `• ${alb.releaseYear}` : ''}{' '}
                          {alb.trackCount ? `• ${alb.trackCount} tracks` : ''}
                        </Text>
                      </View>
                      <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            )}

            {/* Artists Tab */}
            {category === 'Artists' && (
              <View style={styles.resultsListSection}>
                {hasArtists && (
                  <View style={{ marginBottom: 18 }}>
                    <Text style={[styles.subSectionTitle, { color: colors.text, fontFamily: typography.families.bold }]}>
                      Artists
                    </Text>
                    <View style={[styles.groupedListCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                      {bundle.artists.map((art, idx, arr) => (
                        <TouchableOpacity
                          key={`art-res-${art.id}-${idx}`}
                          style={[
                            styles.playlistResultRow,
                            idx < arr.length - 1 && {
                              borderBottomWidth: StyleSheet.hairlineWidth,
                              borderBottomColor: colors.border,
                            },
                          ]}
                          activeOpacity={0.75}
                          onPress={() => openResultScreen('Artist', { artistName: art.name })}
                        >
                          <Artwork url={art.artworkUrl} size={50} iconName="person" style={{ borderRadius: 25 }} />
                          <View style={styles.songResultInfo}>
                            <Text style={[styles.songResultTitle, { color: colors.text }]} numberOfLines={1}>
                              {art.name}
                            </Text>
                            <Text style={[styles.songResultArtist, { color: colors.textSecondary }]} numberOfLines={1}>
                              {art.genre || 'Artist'}
                            </Text>
                          </View>
                          <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                )}

                {hasTracks && (
                  <View>
                    <Text style={[styles.subSectionTitle, { color: colors.text, fontFamily: typography.families.bold }]}>
                      Artist Tracks
                    </Text>
                    <View style={[styles.groupedListCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                      {bundle.tracks.slice(0, 12).map(renderSongRow)}
                    </View>
                  </View>
                )}
              </View>
            )}

            {/* Playlists Tab */}
            {category === 'Playlists' && (
              <View style={styles.resultsListSection}>
                <Text style={[styles.subSectionTitle, { color: colors.text, fontFamily: typography.families.bold }]}>
                  Playlists
                </Text>
                <View style={[styles.groupedListCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                  {bundle.playlists.slice(0, 15).map((pl, idx, arr) => (
                    <TouchableOpacity
                      key={`pl-${pl.id}-${idx}`}
                      style={[
                        styles.playlistResultRow,
                        idx < arr.length - 1 && {
                          borderBottomWidth: StyleSheet.hairlineWidth,
                          borderBottomColor: colors.border,
                        },
                      ]}
                      activeOpacity={0.7}
                      onPress={() =>
                        openResultScreen('Artist', {
                          artistName: pl.artist || pl.title,
                          channelId: pl.channelId,
                        })
                      }
                    >
                      <Artwork url={pl.artworkUrl} size={50} style={styles.playlistResultArt} />
                      <View style={styles.songResultInfo}>
                        <Text style={[styles.songResultTitle, { color: colors.text }]} numberOfLines={1}>
                          {pl.title}
                        </Text>
                        <Text style={[styles.songResultArtist, { color: colors.textSecondary }]} numberOfLines={1}>
                          {pl.artist || 'YouTube Music'} {pl.videoCount ? `• ${pl.videoCount} tracks` : ''}
                        </Text>
                      </View>
                      <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            )}

            {/* Songs List on All & Songs */}
            {(category === 'All' || category === 'Songs') && hasTracks && (
              <View style={styles.resultsListSection}>
                <Text style={[styles.subSectionTitle, { color: colors.text, fontFamily: typography.families.bold }]}>
                  Songs
                </Text>
                <View style={[styles.groupedListCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                  {bundle.tracks.slice(0, category === 'Songs' ? 25 : 15).map(renderSongRow)}
                </View>
              </View>
            )}
          </View>
        )}
      </ScrollView>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      {isOfflineOnly && (
        <View style={styles.offlineSearchNotice}>
          <Ionicons name="cloud-offline" size={16} color={themePalette.amber} style={{ marginRight: 6 }} />
          <Text style={styles.offlineNoticeText}>Offline Search — Searching downloaded files</Text>
        </View>
      )}

      {/* Search Header */}
      <View style={styles.headerArea}>
        <Text
          style={[
            styles.pageTitle,
            { color: colors.text, fontFamily: typography.families.extrabold },
          ]}
        >
          Search
        </Text>

        <View
          style={[
            styles.searchBarContainer,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Ionicons name="search" size={19} color={colors.primary} style={{ marginRight: 10 }} />
          <TextInput
            ref={inputRef}
            style={[styles.searchInput, { color: colors.text, fontFamily: typography.families.medium }]}
            placeholder={isOfflineOnly ? 'Search downloaded tracks & albums' : 'Songs, artists, albums...'}
            placeholderTextColor={colors.textMuted}
            value={searchQuery}
            onChangeText={handleSearch}
            onSubmitEditing={() => {
              if (searchQuery.trim()) {
                executeSearch(searchQuery.trim(), activeFilter, true);
              }
            }}
            returnKeyType="search"
            autoCapitalize="none"
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity
              onPress={handleClearSearch}
              style={styles.inputActionBtn}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
              activeOpacity={0.7}
              accessibilityLabel="Clear search"
            >
              <Ionicons name="close-circle" size={20} color={colors.textMuted} />
            </TouchableOpacity>
          )}
        </View>

        {searchQuery.trim().length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filtersScroll}>
            {CATEGORIES.map((filter) => {
              const isSelected = activeFilter === filter;
              return (
                <TouchableOpacity
                  key={filter}
                  onPress={() => handleFilterSelect(filter)}
                  activeOpacity={0.8}
                  style={styles.filterChipWrap}
                >
                  {isSelected ? (
                    <BrandGradient style={styles.filterChipActive}>
                      <Text style={[styles.filterChipText, { color: '#FFFFFF', fontFamily: typography.families.bold }]}>
                        {filter}
                      </Text>
                    </BrandGradient>
                  ) : (
                    <View
                      style={[
                        styles.filterChip,
                        { backgroundColor: colors.surface, borderColor: colors.border },
                      ]}
                    >
                      <Text style={[styles.filterChipText, { color: colors.textSecondary }]}>
                        {filter}
                      </Text>
                    </View>
                  )}
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        )}
      </View>

      {searchQuery.trim().length === 0 ? (
        <ScrollView
          ref={idleScrollRef}
          contentContainerStyle={{ paddingBottom: scrollBottomPad, paddingHorizontal: 16 }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
        >
          {/* Recent Searches (Trending Searches completely removed) */}
          {searchHistory.length > 0 && (
            <View style={styles.recentSection}>
              <View style={styles.sectionHeaderRow}>
                <Text
                  style={[
                    styles.sectionHeaderTitle,
                    { color: colors.text, fontFamily: typography.families.bold },
                  ]}
                >
                  Recent
                </Text>
                <TouchableOpacity onPress={() => saveHistory([])}>
                  <Text style={[styles.clearText, { color: accentTextColor }]}>Clear</Text>
                </TouchableOpacity>
              </View>

              <View style={[styles.groupedListCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                {searchHistory.map((query, idx) => (
                  <View
                    key={`hist-${idx}`}
                    style={[
                      styles.recentRow,
                      idx < searchHistory.length - 1 && {
                        borderBottomWidth: StyleSheet.hairlineWidth,
                        borderBottomColor: colors.border,
                      },
                    ]}
                  >
                    <TouchableOpacity
                      style={{ flex: 1, flexDirection: 'row', alignItems: 'center' }}
                      activeOpacity={0.7}
                      onPress={() => selectQuery(query)}
                    >
                      <Ionicons name="time-outline" size={18} color={colors.textMuted} style={{ marginRight: 12 }} />
                      <Text style={[styles.recentQueryText, { color: colors.text }]} numberOfLines={1}>
                        {query}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => saveHistory(searchHistory.filter((_, i) => i !== idx))}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      style={{ padding: 4 }}
                      accessibilityLabel={`Remove ${query} from history`}
                    >
                      <Ionicons name="close" size={16} color={colors.textMuted} />
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            </View>
          )}

          {!isOfflineOnly && (
            <View style={styles.genresSection}>
              <Text
                style={[
                  styles.sectionHeaderTitle,
                  { color: colors.text, fontFamily: typography.families.bold },
                ]}
              >
                Browse music
              </Text>

              <View style={styles.genresGrid}>
                {GENRE_TILES.map((tile) => (
                  <TouchableOpacity
                    key={tile.id}
                    style={[styles.genreTile, { backgroundColor: tile.bg }]}
                    activeOpacity={0.82}
                    onPress={() => selectQuery(tile.query)}
                  >
                    <View style={styles.genreIconCircle}>
                      <Ionicons name={tile.icon} size={18} color="#FFFFFF" />
                    </View>
                    <Text style={[styles.genreTileTitle, { fontFamily: typography.families.bold }]}>
                      {tile.title}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          )}
        </ScrollView>
      ) : (
        /* Horizontal Swipeable Category Pager (All <-> Songs <-> Albums <-> Artists <-> Playlists) */
        <ScrollView
          ref={pagerRef}
          horizontal
          pagingEnabled
          directionalLockEnabled
          nestedScrollEnabled
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          onMomentumScrollEnd={handlePagerMomentumEnd}
          style={styles.pager}
        >
          {CATEGORIES.map((category) => renderCategoryPage(category))}
        </ScrollView>
      )}

      <TrackOptionsSheet
        track={selectedTrack}
        onClose={() => setSelectedTrack(null)}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  pager: { flex: 1 },
  offlineSearchNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(245, 158, 11, 0.14)',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(245, 158, 11, 0.3)',
  },
  offlineNoticeText: {
    color: '#F59E0B',
    fontSize: 12,
    fontWeight: '600',
  },
  headerArea: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 12,
  },
  pageTitle: {
    fontSize: 32,
    fontWeight: '800',
    letterSpacing: -0.8,
    marginBottom: 12,
  },
  searchBarContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 50,
    borderRadius: 25,
    paddingHorizontal: 16,
    borderWidth: 0.75,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    fontWeight: '500',
  },
  inputActionBtn: {
    padding: 4,
  },
  filtersScroll: {
    flexDirection: 'row',
    marginTop: 12,
  },
  filterChipWrap: {
    marginRight: 7,
    borderRadius: 18,
    overflow: 'hidden',
  },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 18,
    borderWidth: 0.75,
  },
  filterChipActive: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 18,
  },
  filterChipText: {
    fontSize: 13,
    fontWeight: '600',
  },
  recentSection: {
    marginTop: 6,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  sectionHeaderTitle: {
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  clearText: {
    fontSize: 14,
    fontWeight: '600',
  },
  groupedListCard: {
    borderRadius: 22,
    borderWidth: 0.75,
    overflow: 'hidden',
  },
  recentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  recentQueryText: {
    fontSize: 15,
    fontWeight: '500',
  },
  genresSection: {
    marginTop: 22,
  },
  genresGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 12,
  },
  genreTile: {
    width: TILE_WIDTH,
    height: 98,
    borderRadius: 20,
    padding: 14,
    justifyContent: 'space-between',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.16,
    shadowRadius: 8,
    elevation: 4,
  },
  genreIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  genreTileTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: -0.2,
  },
  centerBox: {
    marginTop: 60,
    alignItems: 'center',
  },
  errorText: {
    fontSize: 14,
    textAlign: 'center',
    paddingHorizontal: 20,
  },
  retryBtnWrap: {
    marginTop: 14,
    borderRadius: 20,
    overflow: 'hidden',
  },
  retryBtn: {
    paddingHorizontal: 24,
    paddingVertical: 10,
    borderRadius: 20,
  },
  retryBtnText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '700',
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  emptySubtitle: {
    fontSize: 13.5,
    marginTop: 6,
    textAlign: 'center',
    paddingHorizontal: 20,
  },
  inlineLoadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  inlineLoadingText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  topResultSection: {
    marginTop: 4,
  },
  subSectionTitle: {
    fontSize: 19,
    fontWeight: '700',
    marginBottom: 10,
    letterSpacing: -0.3,
  },
  topResultCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 22,
    padding: 14,
    borderWidth: 0.75,
    marginBottom: 18,
  },
  topResultArt: {
    borderRadius: 33,
  },
  topResultInfo: {
    flex: 1,
    marginLeft: 14,
  },
  topResultName: {
    fontSize: 18,
    fontWeight: '700',
  },
  topResultCategory: {
    fontSize: 13,
    marginTop: 3,
  },
  topResultPlayBtnWrap: {
    borderRadius: 22,
    overflow: 'hidden',
  },
  topResultPlayBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  matchedAlbumsSection: {
    marginBottom: 18,
  },
  albumsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  albumGridCard: {
    width: TILE_WIDTH,
    borderRadius: 16,
    borderWidth: 0.75,
    padding: 10,
  },
  albumGridArt: {
    borderRadius: 12,
    marginBottom: 8,
  },
  albumChipTitle: {
    fontSize: 13,
    fontWeight: '600',
  },
  albumChipArtist: {
    fontSize: 11.5,
    marginTop: 2,
  },
  resultsListSection: {
    marginTop: 4,
  },
  songResultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  instantPlayBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  songResultArt: {
    borderRadius: 10,
  },
  songResultInfo: {
    flex: 1,
    marginLeft: 10,
    marginRight: 8,
  },
  songResultTitle: {
    fontSize: 14.5,
    fontWeight: '600',
  },
  songResultArtist: {
    fontSize: 12.5,
    marginTop: 2,
  },
  songResultDuration: {
    fontSize: 12,
    marginRight: 6,
    fontVariant: ['tabular-nums'],
  },
  dotsBtn: {
    padding: 6,
  },
  playlistResultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  playlistResultArt: {
    borderRadius: 12,
  },
});
