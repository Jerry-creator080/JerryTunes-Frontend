import React, { useState, useMemo } from 'react';
import {
  View,
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  ScrollView,
  Alert,
  Modal,
  TouchableWithoutFeedback,
  ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAudio } from '../context/AudioContext';
import { useLibrary } from '../context/LibraryContext';
import { useOffline } from '../context/OfflineContext';
import { useHistory } from '../context/HistoryContext';
import { TrackRow } from '../components/TrackRow';
import { Artwork } from '../components/Artwork';
import { TrackOptionsSheet } from '../components/TrackOptionsSheet';
import { EmptyState } from '../components/EmptyState';
import { BrandGradient } from '../components/BrandGradient';
import { SwipeBackView } from '../components/SwipeBackView';
import { useTheme } from '../theme/useTheme';
import { getMiniPlayerBottomOffset } from '../navigation/MainNavigator';

export interface LibrarySubFolderParam {
  folderKey: string;
  title: string;
  icon?: keyof typeof Ionicons.glyphMap;
  color?: string;
  subtitle?: string;
  badgeCount?: number;
  items?: any[];
  subFolders?: LibrarySubFolderParam[];
}

export const LibraryFolderScreen = ({ route, navigation }: any) => {
  const {
    folderKey = 'downloads',
    title = 'Library',
    items: customItems,
    subFolders: customSubFolders,
  } = (route.params || {}) as LibrarySubFolderParam;

  const { playTrack, currentTrack } = useAudio();
  const { favorites } = useLibrary();
  const {
    offlineTracks,
    downloadedAlbums,
    removeDownloadedAlbum,
    offlineMetadata,
    isDownloaded,
  } = useOffline();
  const { history, clearHistory, getStatsForPeriod } = useHistory();
  const { colors, palette, typography, isDark } = useTheme();
  const insets = useSafeAreaInsets();

  const [selectedTrack, setSelectedTrack] = useState<any>(null);
  const [expandedAlbumId, setExpandedAlbumId] = useState<string | null>(null);
  const [showSortMenu, setShowSortMenu] = useState(false);
  const [sortBy, setSortBy] = useState<'recent' | 'title' | 'artist'>('recent');
  const [statsPeriod, setStatsPeriod] = useState<'Week' | 'Month' | 'Year'>('Week');

  const scrollBottomPad = getMiniPlayerBottomOffset(insets.bottom) + 84;
  const accentTextColor = isDark ? palette.brandRoseSoft : palette.brandMagentaDeep;

  const resolvedOfflineTracks = useMemo(
    () =>
      offlineTracks.map((ot) => {
        const base =
          offlineMetadata[ot.id] ||
          favorites.find((f) => f.id === ot.id) ||
          history.find((h) => h.id === ot.id) || {
            id: ot.id,
            title: `Track ${ot.id}`,
            artist: 'Offline Track',
            album: '',
            duration: '',
          };
        return { ...base, _downloadFormat: ot.format };
      }),
    [offlineTracks, offlineMetadata, favorites, history]
  );

  // Built-in nested folders (e.g. Downloads -> Albums -> AlbumDetail) + any future subFolders passed via params
  const nestedFolders: LibrarySubFolderParam[] = useMemo(() => {
    if (Array.isArray(customSubFolders) && customSubFolders.length > 0) {
      return customSubFolders;
    }
    if (folderKey === 'downloads') {
      return [
        {
          folderKey: 'downloaded_albums',
          title: 'Albums',
          icon: 'disc',
          color: palette.libraryIconColors.downloadedAlbums,
          subtitle: `${downloadedAlbums.length} downloaded ${downloadedAlbums.length === 1 ? 'album' : 'albums'}`,
          badgeCount: downloadedAlbums.length,
        },
      ];
    }
    return [];
  }, [customSubFolders, folderKey, downloadedAlbums.length, palette.libraryIconColors.downloadedAlbums]);

  const { resolvedTitle, folderTracks } = useMemo(() => {
    let rawData: any[] = [];
    let label = title;

    if (Array.isArray(customItems)) {
      rawData = [...customItems];
    } else {
      switch (folderKey) {
        case 'favorites':
          label = title || 'Liked Songs';
          rawData = [...favorites];
          break;
        case 'downloads':
          label = title || 'Downloads';
          rawData = [...resolvedOfflineTracks];
          break;
        case 'downloaded_albums':
          label = title || 'Downloaded Albums';
          rawData = [];
          break;
        case 'offline':
          label = title || 'Ready Offline';
          rawData = [...resolvedOfflineTracks];
          break;
        case 'recent':
          label = title || 'Recently Played';
          rawData = [...history];
          break;
        case 'history':
          label = title || 'History';
          rawData = [...history];
          break;
        case 'stats':
          label = title || 'Listening Stats';
          rawData = [];
          break;
        default:
          rawData = [];
      }
    }

    if (sortBy === 'title') {
      rawData.sort((a, b) => (a.title || '').localeCompare(b.title || ''));
    } else if (sortBy === 'artist') {
      rawData.sort((a, b) => (a.artist || '').localeCompare(b.artist || ''));
    }
    return { resolvedTitle: label, folderTracks: rawData };
  }, [folderKey, title, customItems, favorites, resolvedOfflineTracks, history, sortBy]);

  const currentStats = getStatsForPeriod(statsPeriod);

  const handlePlayAll = () => {
    if (folderTracks.length === 0) return;
    const first = folderTracks[0];
    if (first?._downloadFormat && String(first._downloadFormat).startsWith('mp4')) {
      navigation.navigate('Video', { track: first });
    } else {
      playTrack(first, { source: 'library', tracks: folderTracks });
    }
  };

  const handleShufflePlay = () => {
    if (folderTracks.length === 0) return;
    const randomIndex = Math.floor(Math.random() * folderTracks.length);
    const chosen = folderTracks[randomIndex];
    if (chosen?._downloadFormat && String(chosen._downloadFormat).startsWith('mp4')) {
      navigation.navigate('Video', { track: chosen });
    } else {
      playTrack(chosen, { source: 'library', tracks: folderTracks });
    }
  };

  const openNestedFolder = (sub: LibrarySubFolderParam) => {
    navigation.push('LibraryFolder', {
      folderKey: sub.folderKey,
      title: sub.title,
      items: sub.items,
      subFolders: sub.subFolders,
    });
  };

  return (
    <SwipeBackView style={[styles.container, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <View style={styles.subHeader}>
        <TouchableOpacity
          style={[styles.iconCircleBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
          onPress={() => navigation.goBack()}
          activeOpacity={0.75}
          accessibilityLabel="Back in Library"
        >
          <Ionicons name="chevron-back" size={22} color={colors.text} />
        </TouchableOpacity>
        <Text
          style={[styles.subHeaderTitle, { color: colors.text, fontFamily: typography.families.bold }]}
          numberOfLines={1}
        >
          {resolvedTitle}
        </Text>
        {folderKey === 'history' && history.length > 0 ? (
          <TouchableOpacity
            style={[styles.iconCircleBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
            onPress={() => {
              Alert.alert('Clear History', 'Remove all recently played and listening history?', [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Clear', style: 'destructive', onPress: () => clearHistory() },
              ]);
            }}
            activeOpacity={0.75}
          >
            <Ionicons name="trash-outline" size={18} color={colors.danger} />
          </TouchableOpacity>
        ) : folderKey !== 'stats' && folderKey !== 'downloaded_albums' ? (
          <TouchableOpacity
            style={[styles.iconCircleBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
            onPress={() => setShowSortMenu(true)}
            activeOpacity={0.75}
          >
            <Ionicons name="swap-vertical" size={18} color={colors.text} />
          </TouchableOpacity>
        ) : (
          <View style={{ width: 38 }} />
        )}
      </View>

      {folderKey === 'downloaded_albums' ? (
        <FlatList
          data={downloadedAlbums}
          keyExtractor={(item) => `dl-alb-${item.id}`}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: scrollBottomPad }}
          renderItem={({ item }) => {
            const isCompleted = item.status === 'completed';
            const isDownloading = item.status === 'downloading';
            const downloadedCount = item.downloadedTrackIds?.length || 0;
            const totalCount = item.totalTracks || item.tracks?.length || 0;
            const isExpanded = expandedAlbumId === item.id;

            return (
              <View style={styles.downloadedAlbumWrapper}>
                <TouchableOpacity
                  style={[
                    styles.downloadedAlbumCard,
                    { backgroundColor: colors.surface, borderColor: colors.border },
                  ]}
                  activeOpacity={0.82}
                  onPress={() => navigation.push('AlbumDetail', { albumId: item.id, albumData: item })}
                >
                  <Artwork url={item.artworkUrl} size={64} style={styles.downloadedAlbumArt} />
                  <View style={styles.downloadedAlbumInfo}>
                    <Text
                      style={[styles.downloadedAlbumTitle, { color: colors.text, fontFamily: typography.families.bold }]}
                      numberOfLines={1}
                    >
                      {item.title}
                    </Text>
                    <Text style={[styles.downloadedAlbumArtist, { color: colors.textSecondary }]} numberOfLines={1}>
                      {item.artist}
                    </Text>

                    <View style={styles.downloadedAlbumBadgeRow}>
                      {isCompleted ? (
                        <View style={[styles.completedBadgePill, { backgroundColor: colors.primarySurface }]}>
                          <Ionicons name="checkmark-circle" size={13} color={colors.primary} style={{ marginRight: 4 }} />
                          <Text style={[styles.completedBadgeText, { color: accentTextColor }]}>
                            Completed • {totalCount} tracks
                          </Text>
                        </View>
                      ) : isDownloading ? (
                        <View style={[styles.downloadingBadgePill, { backgroundColor: colors.primarySurface }]}>
                          <ActivityIndicator
                            size="small"
                            color={colors.primary}
                            style={{ marginRight: 4, transform: [{ scale: 0.7 }] }}
                          />
                          <Text style={[styles.downloadingBadgeText, { color: accentTextColor }]}>
                            Downloading ({downloadedCount}/{totalCount})
                          </Text>
                        </View>
                      ) : (
                        <View style={styles.partialBadgePill}>
                          <Ionicons name="cloud-download-outline" size={13} color={palette.amber} style={{ marginRight: 4 }} />
                          <Text style={styles.partialBadgeText}>
                            Partial ({downloadedCount}/{totalCount})
                          </Text>
                        </View>
                      )}
                    </View>
                  </View>

                  <TouchableOpacity
                    style={styles.expandToggleBtn}
                    onPress={() => setExpandedAlbumId(isExpanded ? null : item.id)}
                  >
                    <Ionicons
                      name={isExpanded ? 'chevron-up' : 'chevron-down'}
                      size={20}
                      color={colors.textSecondary}
                    />
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.deleteAlbumBtn}
                    onPress={() => {
                      Alert.alert(
                        'Delete Downloaded Album',
                        `Are you sure you want to delete "${item.title}" and remove all its downloaded tracks from offline storage?`,
                        [
                          { text: 'Cancel', style: 'cancel' },
                          {
                            text: 'Delete',
                            style: 'destructive',
                            onPress: () => removeDownloadedAlbum(item.id),
                          },
                        ]
                      );
                    }}
                  >
                    <Ionicons name="trash-outline" size={18} color={colors.textMuted} />
                  </TouchableOpacity>
                </TouchableOpacity>

                {isExpanded && item.tracks && item.tracks.length > 0 && (
                  <View style={[styles.albumTracklistContainer, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                    <View style={[styles.tracklistHeaderRow, { borderBottomColor: colors.border }]}>
                      <Text style={[styles.tracklistHeaderText, { color: colors.textSecondary }]}>
                        OFFLINE TRACKS ({item.tracks.length})
                      </Text>
                      <TouchableOpacity
                        onPress={() => navigation.push('AlbumDetail', { albumId: item.id, albumData: item })}
                      >
                        <Text style={[styles.openAlbumPageText, { color: accentTextColor }]}>
                          Open Full Album →
                        </Text>
                      </TouchableOpacity>
                    </View>

                    {item.tracks.map((track: any, tIdx: number) => {
                      const isDownloadedTrack = isDownloaded(track.id, 'mp3');
                      const isPlayingThis = currentTrack?.id === track.id;

                      return (
                        <TouchableOpacity
                          key={`alb-track-${track.id}-${tIdx}`}
                          style={[
                            styles.albumTrackRow,
                            isPlayingThis && { backgroundColor: colors.primarySurface, borderRadius: 10 },
                          ]}
                          activeOpacity={0.7}
                          onPress={() => playTrack(track, { source: 'album', id: item.id, tracks: item.tracks })}
                        >
                          <Text
                            style={[
                              styles.albumTrackNum,
                              { color: isPlayingThis ? accentTextColor : colors.textMuted },
                            ]}
                          >
                            {track.trackNumber || tIdx + 1}
                          </Text>

                          <View style={styles.albumTrackInfo}>
                            <Text
                              style={[
                                styles.albumTrackTitle,
                                { color: isPlayingThis ? accentTextColor : colors.text },
                                isPlayingThis && { fontWeight: '700' },
                              ]}
                              numberOfLines={1}
                            >
                              {track.title}
                            </Text>
                            <Text style={[styles.albumTrackArtist, { color: colors.textSecondary }]} numberOfLines={1}>
                              {track.artist}
                            </Text>
                          </View>

                          <View style={styles.downloadGreenCheck}>
                            <Ionicons
                              name={isDownloadedTrack ? 'checkmark-circle' : 'cloud-offline-outline'}
                              size={17}
                              color={isDownloadedTrack ? colors.primary : colors.textMuted}
                            />
                          </View>

                          <Text style={[styles.albumTrackDuration, { color: colors.textMuted }]}>
                            {track.duration || '3:30'}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                )}
              </View>
            );
          }}
          ListEmptyComponent={
            <EmptyState
              icon="disc-outline"
              title="No Downloaded Albums Yet"
              subtitle="Albums you download with one-click will appear here for full offline listening."
            />
          }
        />
      ) : folderKey === 'stats' ? (
        <ScrollView
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: scrollBottomPad }}
          showsVerticalScrollIndicator={false}
        >
          <View style={[styles.timeFilterRow, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            {(['Week', 'Month', 'Year'] as const).map((tab) => {
              const active = statsPeriod === tab;
              return (
                <TouchableOpacity
                  key={tab}
                  style={styles.timeFilterPillWrap}
                  onPress={() => setStatsPeriod(tab)}
                  activeOpacity={0.8}
                >
                  {active ? (
                    <BrandGradient style={styles.timeFilterPill}>
                      <Text style={[styles.timeFilterText, { color: '#FFFFFF', fontFamily: typography.families.bold }]}>
                        {tab}
                      </Text>
                    </BrandGradient>
                  ) : (
                    <View style={styles.timeFilterPill}>
                      <Text style={[styles.timeFilterText, { color: colors.textSecondary }]}>{tab}</Text>
                    </View>
                  )}
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={styles.metricRow}>
            <View style={[styles.metricCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Ionicons name="headset" size={24} color={colors.primary} />
              <Text style={[styles.metricValue, { color: colors.text, fontFamily: typography.families.extrabold }]}>
                {currentStats.listened}
              </Text>
              <Text style={[styles.metricLabel, { color: colors.textSecondary }]}>Listened</Text>
            </View>

            <View style={[styles.metricCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Ionicons name="flame" size={24} color={palette.amber} />
              <Text style={[styles.metricValue, { color: colors.text, fontFamily: typography.families.extrabold }]}>
                {currentStats.streak}
              </Text>
              <Text style={[styles.metricLabel, { color: colors.textSecondary }]}>Day streak</Text>
            </View>
          </View>

          <View style={[styles.chartCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={styles.chartHeader}>
              <Text style={[styles.chartTitle, { color: colors.text, fontFamily: typography.families.bold }]}>
                Activity ({statsPeriod})
              </Text>
              <Text style={[styles.chartAvg, { color: colors.textSecondary }]}>{currentStats.avg}</Text>
            </View>

            <View style={styles.barsContainer}>
              {currentStats.bars.map((bar, i) => (
                <View key={i} style={styles.barCol}>
                  <View style={[styles.barTrack, { backgroundColor: colors.surfaceElevated }]}>
                    <BrandGradient horizontal={false} style={[styles.barFill, { height: `${bar.h}%` }]} />
                  </View>
                  <Text style={[styles.dayLabel, { color: colors.textMuted }]}>{bar.day}</Text>
                </View>
              ))}
            </View>
          </View>

          <Text style={[styles.sectionHeading, { color: colors.text, fontFamily: typography.families.bold }]}>
            Top songs - all time
          </Text>
          {history.slice(0, 5).map((track, i) => (
            <TrackRow
              key={`stat-${track.id}-${i}`}
              title={track.title}
              artist={track.artist}
              artworkUrl={track.artworkUrl}
              onPress={() => playTrack(track, { source: 'library', tracks: history })}
              onOptionsPress={() => setSelectedTrack(track)}
            />
          ))}
        </ScrollView>
      ) : (
        <FlatList
          data={folderTracks}
          keyExtractor={(item, index) => `${item.id}-${item._downloadFormat || 'audio'}-${index}`}
          contentContainerStyle={{ paddingBottom: scrollBottomPad }}
          ListHeaderComponent={
            <View>
              {nestedFolders.length > 0 && (
                <View style={[styles.nestedCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                  {nestedFolders.map((sub, idx) => (
                    <TouchableOpacity
                      key={`sub-${sub.folderKey}-${idx}`}
                      style={[
                        styles.nestedRow,
                        idx < nestedFolders.length - 1 && {
                          borderBottomWidth: StyleSheet.hairlineWidth,
                          borderBottomColor: colors.border,
                        },
                      ]}
                      activeOpacity={0.75}
                      onPress={() => openNestedFolder(sub)}
                    >
                      <View
                        style={[
                          styles.nestedIconSquare,
                          { backgroundColor: sub.color || colors.primary },
                        ]}
                      >
                        <Ionicons name={sub.icon || 'folder'} size={17} color="#FFFFFF" />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.nestedTitle, { color: colors.text, fontFamily: typography.families.semibold }]}>
                          {sub.title}
                        </Text>
                        {sub.subtitle && (
                          <Text style={[styles.nestedSub, { color: colors.textSecondary }]}>
                            {sub.subtitle}
                          </Text>
                        )}
                      </View>
                      {typeof sub.badgeCount === 'number' && (
                        <View style={[styles.menuCountPill, { backgroundColor: colors.surfaceElevated }]}>
                          <Text style={[styles.menuBadge, { color: colors.textSecondary }]}>
                            {sub.badgeCount}
                          </Text>
                        </View>
                      )}
                      <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
                    </TouchableOpacity>
                  ))}
                </View>
              )}

              {folderTracks.length > 0 && (
                <View style={styles.actionPillsContainer}>
                  <TouchableOpacity style={styles.bigActionPillWrap} onPress={handlePlayAll} activeOpacity={0.85}>
                    <BrandGradient style={styles.bigActionPillPrimary}>
                      <Ionicons name="play" size={18} color="#FFFFFF" style={{ marginRight: 6 }} />
                      <Text style={styles.bigActionText}>Play</Text>
                    </BrandGradient>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.bigActionPill, { backgroundColor: colors.surface, borderColor: colors.border }]}
                    onPress={handleShufflePlay}
                    activeOpacity={0.8}
                  >
                    <Ionicons name="shuffle" size={18} color={accentTextColor} style={{ marginRight: 6 }} />
                    <Text style={[styles.bigActionText, { color: colors.text }]}>Shuffle</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          }
          renderItem={({ item }) => (
            <TrackRow
              title={
                item._downloadFormat && String(item._downloadFormat).startsWith('mp4')
                  ? `${item.title || 'Unknown'} [Video]`
                  : item.title || 'Unknown'
              }
              artist={item.artist || 'Unknown'}
              artworkUrl={item.artworkUrl}
              onPress={() => {
                if (item._downloadFormat && String(item._downloadFormat).startsWith('mp4')) {
                  navigation.navigate('Video', { track: item });
                } else {
                  playTrack(item, { source: 'library', tracks: folderTracks });
                }
              }}
              onOptionsPress={() => setSelectedTrack(item)}
              onArtistPress={
                item.artist
                  ? () =>
                      navigation.push('Artist', {
                        artistName: item.artist,
                        channelId: item.channelId,
                      })
                  : undefined
              }
            />
          )}
          ListEmptyComponent={
            <EmptyState
              icon="musical-notes-outline"
              title={`No ${resolvedTitle} Yet`}
              subtitle="Items will appear here once added or played."
            />
          }
        />
      )}

      {/* Sort Menu Modal */}
      <Modal
        visible={showSortMenu}
        transparent
        animationType="fade"
        onRequestClose={() => setShowSortMenu(false)}
      >
        <TouchableWithoutFeedback onPress={() => setShowSortMenu(false)}>
          <View style={styles.modalOverlay}>
            <View
              style={[
                styles.sortPopup,
                {
                  top: insets.top + 56,
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                },
              ]}
            >
              {(['recent', 'title', 'artist'] as const).map((option, idx) => {
                const label = option === 'recent' ? 'Recently Added' : option === 'title' ? 'Title' : 'Artist';
                const active = sortBy === option;
                return (
                  <React.Fragment key={option}>
                    <TouchableOpacity
                      style={styles.sortItem}
                      onPress={() => {
                        setSortBy(option);
                        setShowSortMenu(false);
                      }}
                    >
                      {active && (
                        <Ionicons name="checkmark" size={16} color={colors.primary} style={{ marginRight: 8 }} />
                      )}
                      <Text
                        style={[
                          styles.sortItemText,
                          { color: colors.text },
                          !active && { marginLeft: 24 },
                        ]}
                      >
                        {label}
                      </Text>
                    </TouchableOpacity>
                    {idx < 2 && <View style={[styles.sortDivider, { backgroundColor: colors.border }]} />}
                  </React.Fragment>
                );
              })}
            </View>
          </View>
        </TouchableWithoutFeedback>
      </Modal>

      <TrackOptionsSheet track={selectedTrack} onClose={() => setSelectedTrack(null)} />
    </SwipeBackView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  subHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  iconCircleBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 0.75,
  },
  subHeaderTitle: {
    flex: 1,
    textAlign: 'center',
    fontSize: 18,
    fontWeight: '700',
    marginHorizontal: 8,
  },
  nestedCard: {
    marginHorizontal: 16,
    marginTop: 4,
    marginBottom: 8,
    borderRadius: 20,
    borderWidth: 0.75,
    overflow: 'hidden',
  },
  nestedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  nestedIconSquare: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  nestedTitle: {
    fontSize: 15,
  },
  nestedSub: {
    fontSize: 12,
    marginTop: 2,
  },
  menuCountPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    marginRight: 8,
  },
  menuBadge: {
    fontSize: 12.5,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  actionPillsContainer: {
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  bigActionPillWrap: {
    flex: 1,
    borderRadius: 24,
    overflow: 'hidden',
  },
  bigActionPillPrimary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 46,
    borderRadius: 24,
  },
  bigActionPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 46,
    borderRadius: 24,
    borderWidth: 0.75,
  },
  bigActionText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  downloadedAlbumWrapper: {
    marginBottom: 12,
  },
  downloadedAlbumCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 20,
    padding: 12,
    borderWidth: 0.75,
  },
  downloadedAlbumArt: {
    borderRadius: 14,
    marginRight: 12,
  },
  downloadedAlbumInfo: {
    flex: 1,
    paddingRight: 8,
  },
  downloadedAlbumTitle: {
    fontSize: 15.5,
    fontWeight: '700',
    marginBottom: 2,
  },
  downloadedAlbumArtist: {
    fontSize: 13,
    marginBottom: 6,
  },
  downloadedAlbumBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  completedBadgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  completedBadgeText: {
    fontSize: 11,
    fontWeight: '600',
  },
  downloadingBadgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  downloadingBadgeText: {
    fontSize: 11,
    fontWeight: '600',
  },
  partialBadgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(245, 158, 11, 0.15)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  partialBadgeText: {
    color: '#F59E0B',
    fontSize: 11,
    fontWeight: '600',
  },
  expandToggleBtn: {
    padding: 8,
  },
  deleteAlbumBtn: {
    padding: 8,
  },
  albumTracklistContainer: {
    borderRadius: 18,
    borderWidth: 0.75,
    marginTop: 8,
    padding: 12,
  },
  tracklistHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  tracklistHeaderText: {
    fontSize: 11,
    fontWeight: '700',
  },
  openAlbumPageText: {
    fontSize: 12,
    fontWeight: '600',
  },
  albumTrackRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 6,
    gap: 10,
  },
  albumTrackNum: {
    width: 22,
    fontSize: 12,
    textAlign: 'center',
  },
  albumTrackInfo: {
    flex: 1,
  },
  albumTrackTitle: {
    fontSize: 13,
    fontWeight: '600',
  },
  albumTrackArtist: {
    fontSize: 11,
    marginTop: 2,
  },
  downloadGreenCheck: {
    width: 22,
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  albumTrackDuration: {
    fontSize: 11,
    minWidth: 38,
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
  timeFilterRow: {
    flexDirection: 'row',
    borderRadius: 16,
    borderWidth: 0.75,
    padding: 4,
    marginVertical: 14,
    gap: 4,
  },
  timeFilterPillWrap: {
    flex: 1,
    borderRadius: 12,
    overflow: 'hidden',
  },
  timeFilterPill: {
    paddingVertical: 8,
    alignItems: 'center',
    borderRadius: 12,
  },
  timeFilterText: {
    fontSize: 13,
    fontWeight: '600',
  },
  metricRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 16,
  },
  metricCard: {
    flex: 1,
    borderRadius: 20,
    padding: 16,
    borderWidth: 0.75,
  },
  metricValue: {
    fontSize: 20,
    fontWeight: '800',
    marginTop: 8,
  },
  metricLabel: {
    fontSize: 12.5,
    marginTop: 2,
  },
  chartCard: {
    borderRadius: 22,
    padding: 16,
    borderWidth: 0.75,
    marginBottom: 20,
  },
  chartHeader: {
    marginBottom: 14,
  },
  chartTitle: {
    fontSize: 15.5,
    fontWeight: '700',
  },
  chartAvg: {
    fontSize: 12,
    marginTop: 2,
  },
  barsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    height: 100,
    paddingTop: 10,
  },
  barCol: {
    alignItems: 'center',
    flex: 1,
  },
  barTrack: {
    width: 10,
    height: 70,
    borderRadius: 5,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  barFill: {
    width: 10,
    borderRadius: 5,
  },
  dayLabel: {
    fontSize: 11,
    marginTop: 8,
    fontWeight: '600',
  },
  sectionHeading: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 10,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  sortPopup: {
    position: 'absolute',
    right: 16,
    width: 176,
    borderRadius: 16,
    paddingVertical: 6,
    borderWidth: 0.75,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 12,
  },
  sortItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  sortItemText: {
    fontSize: 14,
    fontWeight: '600',
  },
  sortDivider: {
    height: StyleSheet.hairlineWidth,
    marginHorizontal: 10,
  },
});

