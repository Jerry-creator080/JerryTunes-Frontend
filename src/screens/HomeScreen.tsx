import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  FlatList,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  RefreshControl,
  Platform,
  Modal,
  TouchableWithoutFeedback,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useAudio } from '../context/AudioContext';
import { useHistory } from '../context/HistoryContext';
import { useOffline } from '../context/OfflineContext';
import { useUserPreferences } from '../context/UserPreferencesContext';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TrackOptionsSheet } from '../components/TrackOptionsSheet';
import { Artwork } from '../components/Artwork';
import { JerryTunesLogo } from '../components/JerryTunesLogo';
import { BrandGradient } from '../components/BrandGradient';
import { HomeFeedSkeleton } from '../components/SkeletonLoader';
import { VideoSection } from '../components/VideoSection';
import { useTheme } from '../theme/useTheme';
import { getMiniPlayerBottomOffset } from '../navigation/MainNavigator';
import { getPersonalizedGreeting } from '../utils/greetings';
import {
  fetchPersonalizedHomeFeed,
  HomeChartItem,
} from '../services/recommendations';
import type {
  SearchTrackItem,
  SearchAlbumItem,
  SearchArtistItem,
} from '../services/searchService';

export const HomeScreen = ({ navigation }: any) => {
  const [selectedTrack, setSelectedTrack] = useState<any>(null);
  const [feedMode, setFeedMode] = useState<'music' | 'video'>('music');

  const [quickPicks, setQuickPicks] = useState<SearchTrackItem[]>([]);
  const [topAlbums, setTopAlbums] = useState<SearchAlbumItem[]>([]);
  const [topArtists, setTopArtists] = useState<SearchArtistItem[]>([]);
  const [charts, setCharts] = useState<HomeChartItem[]>([]);
  const [videos, setVideos] = useState<SearchTrackItem[]>([]);
  const [personalizedTitle, setPersonalizedTitle] = useState('Quick Picks');
  const [regionalTitle, setRegionalTitle] = useState('Top Albums');

  const [feedLoading, setFeedLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [feedError, setFeedError] = useState<string | null>(null);
  const [activeChartModal, setActiveChartModal] = useState<HomeChartItem | null>(null);

  const { playTrack, currentTrack, isPlaying } = useAudio();
  const { history } = useHistory();
  const { isOfflineOnly, setOfflineOnly, offlineTracks, downloadedAlbums, offlineMetadata } = useOffline();
  const { country, musicLanguages, musicGenres } = useUserPreferences();
  const { colors, palette, typography, isDark, getGlassStyle } = useTheme();
  const insets = useSafeAreaInsets();
  const cardGlass = getGlassStyle('card');

  const abortRef = useRef<AbortController | null>(null);

  const resolvedOfflineTracks = offlineTracks.map((ot) => {
    return (
      offlineMetadata[ot.id] ||
      history.find((h) => h.id === ot.id) || {
        id: ot.id,
        title: `Track ${ot.id}`,
        artist: 'Downloaded Track',
        duration: '',
      }
    );
  });

  const greeting = getPersonalizedGreeting(country, musicLanguages);

  const loadFeed = useCallback(
    async (isRefresh = false) => {
      if (isOfflineOnly) return;
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      if (isRefresh) setRefreshing(true);
      else setFeedLoading(true);
      setFeedError(null);

      try {
        const feed = await fetchPersonalizedHomeFeed({
          country,
          musicLanguages,
          musicGenres,
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        setQuickPicks(feed.quickPicks);
        setTopAlbums(feed.topAlbums);
        setTopArtists(feed.topArtists);
        setCharts(feed.charts);
        setVideos(feed.videos);
        setPersonalizedTitle(feed.personalizedTitle);
        setRegionalTitle(feed.regionalTitle);
      } catch (err: any) {
        if (err?.name === 'AbortError' || controller.signal.aborted) return;
        setFeedError(err?.message || 'Unable to connect to music server');
      } finally {
        if (!controller.signal.aborted) {
          setFeedLoading(false);
          setRefreshing(false);
        }
      }
    },
    [isOfflineOnly, country, musicLanguages, musicGenres]
  );

  useEffect(() => {
    if (!isOfflineOnly) {
      loadFeed(false);
    }
    return () => {
      abortRef.current?.abort();
    };
  }, [isOfflineOnly, loadFeed]);

  const handleModeSwitch = (mode: 'music' | 'video') => {
    if (mode === feedMode) return;
    if (Platform.OS !== 'web') {
      Haptics.selectionAsync().catch(() => {});
    }
    setFeedMode(mode);
  };

  const scrollBottomPad = getMiniPlayerBottomOffset(insets.bottom) + 84;
  const accentTextColor = isDark ? palette.brandRoseSoft : palette.brandMagentaDeep;

  const spotlightSource = history.length > 0 ? history : quickPicks;
  const spotlightTrack = spotlightSource[0];
  const secondaryArtUrl = spotlightSource[1]?.artworkUrl || topAlbums[0]?.artworkUrl;

  return (
    <View style={[styles.screenWrapper, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      {/* Clean Koda-Inspired Header (No White Pill) */}
      <View style={styles.topHeader}>
        <View style={styles.logoArea}>
          <JerryTunesLogo size="header" isDark={isDark} />
        </View>

        <View style={styles.headerRight}>
          <TouchableOpacity
            style={[
              styles.headerCircleBtn,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
            onPress={() =>
              navigation.navigate('LibraryTab', {
                screen: 'LibraryFolder',
                params: { folderKey: 'downloads', title: 'Downloads' },
              })
            }
            activeOpacity={0.75}
            accessibilityLabel="Open Downloads"
          >
            <Ionicons name="arrow-down-outline" size={18} color={colors.text} />
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.headerCircleBtn,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
            onPress={() => navigation.navigate('Settings')}
            activeOpacity={0.75}
            accessibilityLabel="Open Settings"
          >
            <Ionicons name="settings-outline" size={18} color={colors.text} />
          </TouchableOpacity>

          <View
            style={[
              styles.modePillShell,
              { backgroundColor: colors.surfaceElevated, borderColor: colors.border },
            ]}
          >
            <TouchableOpacity
              onPress={() => handleModeSwitch('music')}
              activeOpacity={0.85}
              accessibilityLabel="Music mode"
              style={styles.modeSegmentTouch}
            >
              {feedMode === 'music' ? (
                <BrandGradient style={styles.modeSegmentActive}>
                  <Ionicons name="musical-notes" size={15} color="#FFFFFF" />
                </BrandGradient>
              ) : (
                <View style={styles.modeSegmentIdle}>
                  <Ionicons name="musical-notes-outline" size={15} color={colors.textMuted} />
                </View>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => handleModeSwitch('video')}
              activeOpacity={0.85}
              accessibilityLabel="Video mode"
              style={styles.modeSegmentTouch}
            >
              {feedMode === 'video' ? (
                <BrandGradient style={styles.modeSegmentActive}>
                  <Ionicons name="videocam" size={15} color="#FFFFFF" />
                </BrandGradient>
              ) : (
                <View style={styles.modeSegmentIdle}>
                  <Ionicons name="videocam-outline" size={15} color={colors.textMuted} />
                </View>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>

      {feedMode === 'music' ? (
        <ScrollView
          style={styles.container}
          contentContainerStyle={{ paddingBottom: scrollBottomPad }}
          showsVerticalScrollIndicator={false}
          refreshControl={
            !isOfflineOnly ? (
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => loadFeed(true)}
                tintColor={colors.primary}
                colors={[palette.brandPinkStart, palette.brandPinkEnd]}
              />
            ) : undefined
          }
        >
          {/* Country & Local-Time Personalized Greeting */}
          <View style={styles.greetingContainer}>
            <Text
              style={[
                styles.greetingText,
                { color: colors.text, fontFamily: typography.families.extrabold },
              ]}
              numberOfLines={2}
              adjustsFontSizeToFit
              minimumFontScale={0.82}
            >
              {greeting.primary}
            </Text>
            <Text style={[styles.greetingSub, { color: colors.textSecondary }]} numberOfLines={1}>
              {greeting.subtitle}
            </Text>
          </View>

          {isOfflineOnly && (
            <View
              style={[
                styles.offlineBanner,
                { backgroundColor: 'rgba(245, 158, 11, 0.14)', borderColor: 'rgba(245, 158, 11, 0.35)' },
              ]}
            >
              <View style={styles.offlineBannerLeft}>
                <Ionicons name="cloud-offline" size={20} color={palette.amber} style={{ marginRight: 10 }} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.offlineBannerTitle, { color: palette.amber }]}>Offline Mode Active</Text>
                  <Text style={[styles.offlineBannerSubtitle, { color: colors.textSecondary }]}>
                    Playing on-device downloaded tracks & albums
                  </Text>
                </View>
              </View>
              <TouchableOpacity onPress={() => setOfflineOnly(false)} style={styles.offlineBannerBtn}>
                <Text style={styles.offlineBannerBtnText}>Turn Off</Text>
              </TouchableOpacity>
            </View>
          )}

          {isOfflineOnly ? (
            <View>
              {resolvedOfflineTracks.length > 0 && (
                <View style={styles.sectionContainer}>
                  <TouchableOpacity
                    style={styles.clickableSectionHeader}
                    onPress={() =>
                      navigation.navigate('LibraryTab', {
                        screen: 'LibraryFolder',
                        params: { folderKey: 'downloads', title: 'Downloads' },
                      })
                    }
                    activeOpacity={0.7}
                  >
                    <Text
                      style={[
                        styles.sectionTitle,
                        { color: colors.text, fontFamily: typography.families.bold, paddingHorizontal: 0, marginBottom: 0 },
                      ]}
                    >
                      Downloaded Songs
                    </Text>
                    <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} style={{ marginLeft: 4 }} />
                  </TouchableOpacity>

                  <FlatList
                    horizontal
                    data={resolvedOfflineTracks}
                    keyExtractor={(item, index) => `off-song-${item.id}-${index}`}
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.horizontalListPadding}
                    renderItem={({ item }) => (
                      <TouchableOpacity
                        style={styles.albumCard}
                        activeOpacity={0.78}
                        onPress={() => playTrack(item, { source: 'downloads', tracks: resolvedOfflineTracks })}
                      >
                        <Artwork url={item.artworkUrl} size={144} style={styles.albumArt} />
                        <Text
                          style={[styles.albumTitle, { color: colors.text, fontFamily: typography.families.semibold }]}
                          numberOfLines={1}
                        >
                          {item.title}
                        </Text>
                        <Text style={[styles.albumArtist, { color: colors.textSecondary }]} numberOfLines={1}>
                          {item.artist}
                        </Text>
                      </TouchableOpacity>
                    )}
                  />
                </View>
              )}

              {downloadedAlbums.length > 0 && (
                <View style={styles.sectionContainer}>
                  <View style={styles.sectionHeaderCol}>
                    <Text style={[styles.sectionSubTag, { color: accentTextColor }]}>SAVED LOCALLY</Text>
                    <Text
                      style={[
                        styles.sectionTitle,
                        { color: colors.text, fontFamily: typography.families.bold, paddingHorizontal: 0, marginBottom: 0 },
                      ]}
                    >
                      Downloaded Albums
                    </Text>
                  </View>

                  <FlatList
                    horizontal
                    data={downloadedAlbums}
                    keyExtractor={(item) => `off-alb-${item.id}`}
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.horizontalListPadding}
                    renderItem={({ item }) => (
                      <TouchableOpacity
                        style={styles.albumCard}
                        activeOpacity={0.78}
                        onPress={() => navigation.navigate('AlbumDetail', { albumId: item.id, albumData: item })}
                      >
                        <Artwork url={item.artworkUrl} size={144} style={styles.albumArt} />
                        <Text
                          style={[styles.albumTitle, { color: colors.text, fontFamily: typography.families.semibold }]}
                          numberOfLines={1}
                        >
                          {item.title}
                        </Text>
                        <Text style={[styles.albumArtist, { color: colors.textSecondary }]} numberOfLines={1}>
                          {item.artist} • {item.downloadedTrackIds?.length || item.totalTracks} tracks
                        </Text>
                      </TouchableOpacity>
                    )}
                  />
                </View>
              )}

              {resolvedOfflineTracks.length === 0 && downloadedAlbums.length === 0 && (
                <View style={styles.emptyOfflineBox}>
                  <Ionicons name="cloud-offline-outline" size={48} color={colors.textMuted} style={{ marginBottom: 12 }} />
                  <Text style={[styles.emptyOfflineTitle, { color: colors.text }]}>No Downloads Available</Text>
                  <Text style={[styles.emptyOfflineDesc, { color: colors.textSecondary }]}>
                    You haven't downloaded any tracks or albums yet. Turn off Offline Mode to browse and stream online music.
                  </Text>
                  <TouchableOpacity
                    style={styles.emptyTurnOffWrap}
                    onPress={() => setOfflineOnly(false)}
                    activeOpacity={0.85}
                  >
                    <BrandGradient style={styles.emptyTurnOffBtn}>
                      <Text style={styles.emptyTurnOffBtnText}>Disable Offline Mode</Text>
                    </BrandGradient>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          ) : (
            <View>
              {feedLoading && topAlbums.length === 0 && quickPicks.length === 0 && <HomeFeedSkeleton />}

              {feedError && topAlbums.length === 0 && quickPicks.length === 0 && !feedLoading && (
                <View style={styles.emptyOfflineBox}>
                  <Ionicons name="cloud-offline-outline" size={44} color={colors.textMuted} style={{ marginBottom: 12 }} />
                  <Text style={[styles.emptyOfflineTitle, { color: colors.text }]}>Couldn't Load Home Feed</Text>
                  <Text style={[styles.emptyOfflineDesc, { color: colors.textSecondary }]}>{feedError}</Text>
                  <TouchableOpacity
                    style={styles.emptyTurnOffWrap}
                    onPress={() => loadFeed(false)}
                    activeOpacity={0.85}
                  >
                    <BrandGradient style={styles.emptyTurnOffBtn}>
                      <Text style={styles.emptyTurnOffBtnText}>Retry</Text>
                    </BrandGradient>
                  </TouchableOpacity>
                </View>
              )}

              {/* Jump Back In / Personalized Spotlight */}
              {spotlightTrack && (
                <View style={styles.heroSection}>
                  <TouchableOpacity
                    style={[
                      styles.heroCard,
                      {
                        backgroundColor: cardGlass.backgroundColor,
                        borderColor: colors.primaryBorder,
                        shadowColor: cardGlass.shadowColor,
                        shadowOffset: cardGlass.shadowOffset,
                        shadowOpacity: cardGlass.shadowOpacity,
                        shadowRadius: cardGlass.shadowRadius,
                        elevation: cardGlass.elevation,
                      },
                    ]}
                    activeOpacity={0.86}
                    onPress={() =>
                      playTrack(spotlightTrack as any, {
                        source: history.length > 0 ? 'recently_played' : 'quick_picks',
                        tracks: spotlightSource as any,
                      })
                    }
                  >
                    <View style={styles.heroCollage}>
                      {secondaryArtUrl && (
                        <Artwork url={secondaryArtUrl} size={50} style={styles.heroThumbBack} />
                      )}
                      <Artwork url={spotlightTrack.artworkUrl} size={64} style={styles.heroThumbFront} />
                    </View>

                    <View style={styles.heroInfo}>
                      <Text style={[styles.heroTag, { color: accentTextColor }]} numberOfLines={1}>
                        {history.length > 0 ? 'JUMP BACK IN' : 'PERSONALIZED MIX'}
                      </Text>
                      <Text
                        style={[styles.heroTitle, { color: colors.text, fontFamily: typography.families.bold }]}
                        numberOfLines={1}
                      >
                        {spotlightTrack.title}
                      </Text>
                      <Text style={[styles.heroSubtitle, { color: colors.textSecondary }]} numberOfLines={1}>
                        {spotlightTrack.artist} • {spotlightSource.length} tracks
                      </Text>
                    </View>

                    <BrandGradient style={styles.heroPlayCircle}>
                      <Ionicons
                        name={currentTrack?.id === spotlightTrack.id && isPlaying ? 'pause' : 'play'}
                        size={20}
                        color="#FFFFFF"
                        style={{ marginLeft: currentTrack?.id === spotlightTrack.id && isPlaying ? 0 : 2 }}
                      />
                    </BrandGradient>
                  </TouchableOpacity>
                </View>
              )}

              {/* Personalized Quick Picks */}
              {quickPicks.length > 0 && (
                <View style={styles.sectionContainer}>
                  <View style={styles.sectionHeaderCol}>
                    <Text style={[styles.sectionSubTag, { color: accentTextColor }]}>
                      PICKED FOR YOU
                    </Text>
                    <Text
                      style={[
                        styles.sectionTitle,
                        { color: colors.text, fontFamily: typography.families.bold, paddingHorizontal: 0, marginBottom: 0 },
                      ]}
                    >
                      {personalizedTitle}
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.quickPicksCard,
                      { backgroundColor: colors.surface, borderColor: colors.border },
                    ]}
                  >
                    {quickPicks.slice(0, 5).map((item, idx) => {
                      const isActive = currentTrack?.id === item.id;
                      return (
                        <TouchableOpacity
                          key={`qp-${item.id}-${idx}`}
                          style={[
                            styles.quickPickRow,
                            idx < Math.min(quickPicks.length, 5) - 1 && {
                              borderBottomWidth: StyleSheet.hairlineWidth,
                              borderBottomColor: colors.border,
                            },
                            isActive && { backgroundColor: colors.primarySurface },
                          ]}
                          activeOpacity={0.75}
                          onPress={() => playTrack(item as any, { source: 'quick_picks', tracks: quickPicks as any })}
                        >
                          <Artwork url={item.artworkUrl} size={50} style={styles.quickPickArt} />
                          <View style={styles.quickPickInfo}>
                            <Text
                              style={[
                                styles.quickPickTitle,
                                {
                                  color: isActive ? accentTextColor : colors.text,
                                  fontFamily: isActive
                                    ? typography.families.bold
                                    : typography.families.semibold,
                                },
                              ]}
                              numberOfLines={1}
                            >
                              {item.title}
                            </Text>
                            <Text style={[styles.quickPickArtist, { color: colors.textSecondary }]} numberOfLines={1}>
                              {item.artist}
                            </Text>
                          </View>
                          <TouchableOpacity
                            style={styles.dotsBtn}
                            onPress={() => setSelectedTrack(item)}
                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                          >
                            <Ionicons name="ellipsis-horizontal" size={18} color={colors.textMuted} />
                          </TouchableOpacity>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              )}

              {/* Recently Played */}
              {history.length > 0 && (
                <View style={styles.sectionContainer}>
                  <TouchableOpacity
                    style={styles.clickableSectionHeader}
                    onPress={() =>
                      navigation.navigate('LibraryTab', {
                        screen: 'LibraryFolder',
                        params: { folderKey: 'recent', title: 'Recently Played' },
                      })
                    }
                    activeOpacity={0.7}
                  >
                    <Text
                      style={[
                        styles.sectionTitle,
                        { color: colors.text, fontFamily: typography.families.bold, paddingHorizontal: 0, marginBottom: 0 },
                      ]}
                    >
                      Recently Played
                    </Text>
                    <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} style={{ marginLeft: 4 }} />
                  </TouchableOpacity>

                  <FlatList
                    horizontal
                    data={history}
                    keyExtractor={(item, index) => `rec-${item.id}-${index}`}
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.horizontalListPadding}
                    renderItem={({ item }) => (
                      <TouchableOpacity
                        style={styles.albumCard}
                        activeOpacity={0.78}
                        onPress={() => playTrack(item, { source: 'recently_played', tracks: history })}
                      >
                        <Artwork url={item.artworkUrl} size={144} style={styles.albumArt} />
                        <Text
                          style={[styles.albumTitle, { color: colors.text, fontFamily: typography.families.semibold }]}
                          numberOfLines={1}
                        >
                          {item.title}
                        </Text>
                        <Text style={[styles.albumArtist, { color: colors.textSecondary }]} numberOfLines={1}>
                          {item.artist}
                        </Text>
                      </TouchableOpacity>
                    )}
                  />
                </View>
              )}

              {/* Regional & Recommended Albums */}
              {topAlbums.length > 0 && (
                <View style={styles.sectionContainer}>
                  <View style={styles.sectionHeaderCol}>
                    <Text style={[styles.sectionSubTag, { color: accentTextColor }]}>
                      EXPLORE RELEASES
                    </Text>
                    <Text
                      style={[
                        styles.sectionTitle,
                        { color: colors.text, fontFamily: typography.families.bold, paddingHorizontal: 0, marginBottom: 0 },
                      ]}
                    >
                      {regionalTitle}
                    </Text>
                  </View>

                  <FlatList
                    horizontal
                    data={topAlbums}
                    keyExtractor={(item) => `alb-${item.id}`}
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.horizontalListPadding}
                    renderItem={({ item }) => (
                      <TouchableOpacity
                        style={styles.albumCard}
                        activeOpacity={0.78}
                        onPress={() => navigation.navigate('AlbumDetail', { albumId: item.id, albumData: item })}
                      >
                        <Artwork url={item.artworkUrl} size={144} style={styles.albumArt} />
                        <Text
                          style={[styles.albumTitle, { color: colors.text, fontFamily: typography.families.semibold }]}
                          numberOfLines={1}
                        >
                          {item.title}
                        </Text>
                        <Text style={[styles.albumArtist, { color: colors.textSecondary }]} numberOfLines={1}>
                          {item.artist} • {item.releaseYear || 'Album'}
                        </Text>
                      </TouchableOpacity>
                    )}
                  />
                </View>
              )}

              {/* Personalized / Local Artists */}
              {topArtists.length > 0 && (
                <View style={styles.sectionContainer}>
                  <View style={styles.sectionHeaderCol}>
                    <Text style={[styles.sectionSubTag, { color: accentTextColor }]}>
                      DISCOVER TALENT
                    </Text>
                    <Text
                      style={[
                        styles.sectionTitle,
                        { color: colors.text, fontFamily: typography.families.bold, paddingHorizontal: 0, marginBottom: 0 },
                      ]}
                    >
                      {country ? `Artists in ${country.name}` : 'Recommended Artists'}
                    </Text>
                  </View>

                  <FlatList
                    horizontal
                    data={topArtists}
                    keyExtractor={(item) => `art-${item.id}`}
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.horizontalListPadding}
                    renderItem={({ item }) => (
                      <TouchableOpacity
                        style={styles.artistCircleCard}
                        activeOpacity={0.78}
                        onPress={() => navigation.navigate('Artist', { artistName: item.name })}
                      >
                        <View style={[styles.artistRing, { borderColor: colors.primaryBorder }]}>
                          <Artwork
                            url={item.artworkUrl}
                            size={88}
                            iconName="person"
                            style={styles.artistAvatar}
                          />
                        </View>
                        <Text
                          style={[styles.artistCardName, { color: colors.text, fontFamily: typography.families.semibold }]}
                          numberOfLines={1}
                        >
                          {item.name}
                        </Text>
                      </TouchableOpacity>
                    )}
                  />
                </View>
              )}

              {/* Compact Charts Section (Horizontal cards + See All) */}
              {charts.length > 0 && (
                <View style={styles.sectionContainer}>
                  <View style={styles.chartsHeaderRow}>
                    <View>
                      <Text style={[styles.sectionSubTag, { color: accentTextColor }]}>CHARTS</Text>
                      <Text
                        style={[
                          styles.sectionTitle,
                          { color: colors.text, fontFamily: typography.families.bold, paddingHorizontal: 0, marginBottom: 0 },
                        ]}
                      >
                        Top Charts
                      </Text>
                    </View>
                    <TouchableOpacity
                      onPress={() => setActiveChartModal(charts[0])}
                      style={[styles.seeAllPill, { backgroundColor: colors.primarySurface }]}
                      activeOpacity={0.78}
                    >
                      <Text style={[styles.seeAllText, { color: accentTextColor }]}>See All</Text>
                      <Ionicons name="chevron-forward" size={14} color={accentTextColor} />
                    </TouchableOpacity>
                  </View>

                  <FlatList
                    horizontal
                    data={charts.slice(0, 3)}
                    keyExtractor={(item) => item.id}
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.horizontalListPadding}
                    renderItem={({ item }) => (
                      <TouchableOpacity
                        style={[
                          styles.compactChartCard,
                          { backgroundColor: colors.surface, borderColor: colors.border },
                        ]}
                        activeOpacity={0.82}
                        onPress={() => setActiveChartModal(item)}
                      >
                        <Artwork url={item.artworkUrl} size={62} style={styles.compactChartArt} />
                        <View style={styles.compactChartInfo}>
                          <Text
                            style={[styles.compactChartTitle, { color: colors.text, fontFamily: typography.families.bold }]}
                            numberOfLines={2}
                          >
                            {item.title}
                          </Text>
                          <Text style={[styles.compactChartSub, { color: colors.textSecondary }]} numberOfLines={1}>
                            {item.subtitle}
                          </Text>
                        </View>
                      </TouchableOpacity>
                    )}
                  />
                </View>
              )}
            </View>
          )}
        </ScrollView>
      ) : (
        <VideoSection
          recommendedVideos={videos}
          feedLoading={feedLoading}
          refreshing={refreshing}
          onRefreshFeed={() => loadFeed(true)}
          bottomPadding={scrollBottomPad}
          isOfflineOnly={isOfflineOnly}
          onPlayVideo={(vid) => navigation.navigate('Video', { track: vid })}
          onOpenOptions={(vid) => setSelectedTrack(vid)}
        />
      )}

      {/* Compact Chart "See All" Modal */}
      <Modal
        visible={Boolean(activeChartModal)}
        transparent
        animationType="slide"
        onRequestClose={() => setActiveChartModal(null)}
      >
        <TouchableWithoutFeedback onPress={() => setActiveChartModal(null)}>
          <View style={styles.chartModalOverlay}>
            <TouchableWithoutFeedback>
              <View
                style={[
                  styles.chartModalSheet,
                  {
                    backgroundColor: colors.background,
                    borderColor: colors.border,
                    paddingBottom: Math.max(insets.bottom, 20),
                  },
                ]}
              >
                <View style={styles.chartModalHeader}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.sectionSubTag, { color: accentTextColor }]}>TOP CHARTS</Text>
                    <Text style={[styles.chartModalTitle, { color: colors.text, fontFamily: typography.families.extrabold }]}>
                      {activeChartModal?.title}
                    </Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => setActiveChartModal(null)}
                    style={[styles.headerCircleBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
                  >
                    <Ionicons name="close" size={18} color={colors.text} />
                  </TouchableOpacity>
                </View>

                {charts.length > 1 && (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.chartSwitcherRow}
                  >
                    {charts.map((c) => {
                      const active = c.id === activeChartModal?.id;
                      return (
                        <TouchableOpacity
                          key={c.id}
                          onPress={() => setActiveChartModal(c)}
                          style={[
                            styles.chartSwitchChip,
                            {
                              backgroundColor: active ? colors.primarySurface : colors.surface,
                              borderColor: active ? colors.primary : colors.border,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.chartSwitchText,
                              { color: active ? accentTextColor : colors.textSecondary },
                            ]}
                          >
                            {c.title}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                )}

                <FlatList
                  data={activeChartModal?.tracks || []}
                  keyExtractor={(item, idx) => `chart-tr-${item.id}-${idx}`}
                  showsVerticalScrollIndicator={false}
                  renderItem={({ item, index }) => (
                    <TouchableOpacity
                      style={[
                        styles.chartTrackRow,
                        { borderBottomColor: colors.border },
                      ]}
                      activeOpacity={0.75}
                      onPress={() => {
                        setActiveChartModal(null);
                        playTrack(item as any, {
                          source: 'trending',
                          tracks: (activeChartModal?.tracks || []) as any,
                        });
                      }}
                    >
                      <Text style={[styles.chartRank, { color: colors.textMuted }]}>{index + 1}</Text>
                      <Artwork url={item.artworkUrl} size={46} style={styles.quickPickArt} />
                      <View style={styles.quickPickInfo}>
                        <Text style={[styles.quickPickTitle, { color: colors.text }]} numberOfLines={1}>
                          {item.title}
                        </Text>
                        <Text style={[styles.quickPickArtist, { color: colors.textSecondary }]} numberOfLines={1}>
                          {item.artist}
                        </Text>
                      </View>
                      <Ionicons name="play-circle" size={26} color={colors.primary} />
                    </TouchableOpacity>
                  )}
                />
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>

      <TrackOptionsSheet
        track={selectedTrack}
        onClose={() => setSelectedTrack(null)}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  screenWrapper: { flex: 1 },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    height: 54,
  },
  logoArea: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  headerCircleBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 0.75,
  },
  modePillShell: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 19,
    padding: 3,
    borderWidth: 0.75,
    gap: 2,
  },
  modeSegmentTouch: {
    borderRadius: 15,
    overflow: 'hidden',
  },
  modeSegmentActive: {
    width: 30,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeSegmentIdle: {
    width: 30,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  container: { flex: 1 },
  greetingContainer: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 6,
  },
  greetingText: {
    fontSize: 27,
    fontWeight: '800',
    letterSpacing: -0.6,
    lineHeight: 33,
  },
  greetingSub: {
    fontSize: 13,
    fontWeight: '500',
    marginTop: 3,
  },
  heroSection: {
    paddingHorizontal: 16,
    marginTop: 8,
    marginBottom: 4,
  },
  heroCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 26,
    padding: 14,
    borderWidth: 1,
  },
  heroCollage: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  heroThumbBack: {
    borderRadius: 12,
    marginRight: -34,
    opacity: 0.65,
    transform: [{ rotate: '-6deg' }],
  },
  heroThumbFront: {
    borderRadius: 14,
  },
  heroInfo: {
    flex: 1,
    marginLeft: 12,
    marginRight: 8,
  },
  heroTag: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.75,
  },
  heroTitle: {
    fontSize: 18,
    fontWeight: '700',
    marginTop: 3,
    letterSpacing: -0.3,
  },
  heroSubtitle: {
    fontSize: 12.5,
    marginTop: 3,
  },
  heroPlayCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionContainer: {
    marginTop: 22,
  },
  sectionHeaderCol: {
    paddingHorizontal: 16,
    marginBottom: 10,
  },
  sectionSubTag: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.9,
    marginBottom: 2,
  },
  sectionTitle: {
    fontSize: 21,
    fontWeight: '700',
    letterSpacing: -0.4,
    paddingHorizontal: 16,
    marginBottom: 10,
  },
  clickableSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  horizontalListPadding: {
    paddingHorizontal: 16,
  },
  quickPicksCard: {
    marginHorizontal: 16,
    borderRadius: 22,
    borderWidth: 0.75,
    overflow: 'hidden',
  },
  quickPickRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  quickPickArt: {
    borderRadius: 12,
  },
  quickPickInfo: {
    flex: 1,
    marginLeft: 12,
    marginRight: 8,
  },
  quickPickTitle: {
    fontSize: 15,
    fontWeight: '600',
    letterSpacing: -0.2,
  },
  quickPickArtist: {
    fontSize: 13,
    marginTop: 2,
  },
  dotsBtn: {
    padding: 6,
  },
  albumCard: {
    width: 144,
    marginRight: 14,
  },
  albumArt: {
    borderRadius: 20,
    marginBottom: 8,
  },
  albumTitle: {
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: -0.2,
  },
  albumArtist: {
    fontSize: 12.5,
    marginTop: 2,
  },
  artistCircleCard: {
    width: 98,
    marginRight: 14,
    alignItems: 'center',
  },
  artistRing: {
    padding: 3,
    borderRadius: 50,
    borderWidth: 1.5,
    marginBottom: 8,
  },
  artistAvatar: {
    borderRadius: 44,
  },
  artistCardName: {
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
  },
  chartsHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    marginBottom: 10,
  },
  seeAllPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    gap: 2,
  },
  seeAllText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  compactChartCard: {
    width: 236,
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderRadius: 18,
    borderWidth: 0.75,
    marginRight: 12,
  },
  compactChartArt: {
    borderRadius: 12,
    marginRight: 10,
  },
  compactChartInfo: {
    flex: 1,
  },
  compactChartTitle: {
    fontSize: 14,
    lineHeight: 18,
  },
  compactChartSub: {
    fontSize: 12,
    marginTop: 3,
  },
  chartModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  chartModalSheet: {
    maxHeight: '78%',
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderWidth: 0.75,
    paddingTop: 18,
    paddingHorizontal: 16,
  },
  chartModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  chartModalTitle: {
    fontSize: 22,
  },
  chartSwitcherRow: {
    paddingBottom: 12,
    gap: 8,
  },
  chartSwitchChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 16,
    borderWidth: 0.75,
    marginRight: 8,
  },
  chartSwitchText: {
    fontSize: 13,
    fontWeight: '600',
  },
  chartTrackRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  chartRank: {
    width: 26,
    fontSize: 13.5,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  offlineBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginHorizontal: 16,
    marginTop: 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 18,
    borderWidth: 1,
  },
  offlineBannerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 10,
  },
  offlineBannerTitle: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  offlineBannerSubtitle: {
    fontSize: 11.5,
    marginTop: 2,
  },
  offlineBannerBtn: {
    backgroundColor: '#F59E0B',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
  },
  offlineBannerBtnText: {
    color: '#000000',
    fontSize: 12,
    fontWeight: '700',
  },
  emptyOfflineBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    paddingVertical: 60,
  },
  emptyOfflineTitle: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 8,
  },
  emptyOfflineDesc: {
    fontSize: 13.5,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 20,
  },
  emptyTurnOffWrap: {
    borderRadius: 22,
    overflow: 'hidden',
  },
  emptyTurnOffBtn: {
    paddingHorizontal: 22,
    paddingVertical: 11,
    borderRadius: 22,
  },
  emptyTurnOffBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
});
