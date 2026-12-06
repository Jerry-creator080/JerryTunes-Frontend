import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  StyleSheet,
  Text,
  TouchableOpacity,
  ScrollView,
  Alert,
  Modal,
  TouchableWithoutFeedback,
  TextInput,
} from 'react-native';
import { useLibrary } from '../context/LibraryContext';
import { useOffline } from '../context/OfflineContext';
import { useHistory } from '../context/HistoryContext';
import { useTabInteraction } from '../context/TabInteractionContext';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/useTheme';
import { BrandGradient } from '../components/BrandGradient';
import { getMiniPlayerBottomOffset } from '../navigation/MainNavigator';

export const LibraryScreen = () => {
  const { favorites, playlists, createPlaylist, deletePlaylist } = useLibrary();
  const { offlineTracks, downloadedAlbums, isOfflineOnly, setOfflineOnly } = useOffline();
  const { history } = useHistory();
  const { registerLibraryRootRetapHandler } = useTabInteraction();
  const { colors, palette, typography, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();

  const scrollRef = useRef<any>(null);
  const [showSortMenu, setShowSortMenu] = useState(false);
  const [sortBy, setSortBy] = useState<'recent' | 'title' | 'artist'>('recent');
  const [showNewPlaylistModal, setShowNewPlaylistModal] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState('');

  useEffect(() => {
    return registerLibraryRootRetapHandler(() => {
      scrollRef.current?.scrollTo({ y: 0, animated: true });
    });
  }, [registerLibraryRootRetapHandler]);

  const handleCreatePlaylist = () => {
    setNewPlaylistName('');
    setShowNewPlaylistModal(true);
  };

  const handleConfirmCreatePlaylist = () => {
    if (newPlaylistName.trim()) {
      createPlaylist(newPlaylistName.trim());
      setNewPlaylistName('');
      setShowNewPlaylistModal(false);
    }
  };

  const sortedPlaylists = [...playlists].sort((a, b) => {
    if (sortBy === 'title') {
      return (a.name || '').localeCompare(b.name || '');
    }
    return 0;
  });

  const scrollBottomPad = getMiniPlayerBottomOffset(insets.bottom) + 84;
  const accentTextColor = isDark ? palette.brandRoseSoft : palette.brandMagentaDeep;

  const libraryRows: {
    key: string;
    title: string;
    icon: keyof typeof Ionicons.glyphMap;
    color: string;
    badge?: number;
  }[] = [
    { key: 'favorites', title: 'Liked Songs', icon: 'heart', color: palette.libraryIconColors.liked, badge: favorites.length },
    { key: 'downloads', title: 'Downloads', icon: 'arrow-down', color: palette.libraryIconColors.downloads, badge: offlineTracks.length },
    { key: 'downloaded_albums', title: 'Downloaded Albums', icon: 'disc', color: palette.libraryIconColors.downloadedAlbums, badge: downloadedAlbums.length },
    { key: 'offline', title: 'Ready Offline', icon: 'airplane', color: palette.libraryIconColors.readyOffline },
    { key: 'recent', title: 'Recently Played', icon: 'time', color: palette.libraryIconColors.recent, badge: history.length },
    { key: 'history', title: 'History', icon: 'refresh', color: palette.libraryIconColors.history },
    { key: 'stats', title: 'Listening Stats', icon: 'bar-chart', color: palette.libraryIconColors.stats },
  ];

  const openFolder = (folderKey: string, title: string) => {
    navigation.push('LibraryFolder', { folderKey, title });
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <ScrollView
        ref={scrollRef}
        style={styles.mainScroll}
        contentContainerStyle={{ paddingBottom: scrollBottomPad, paddingHorizontal: 16 }}
        showsVerticalScrollIndicator={false}
      >
        {/* Koda Expressive Library Header */}
        <View style={styles.mainHeader}>
          <Text style={[styles.mainHeaderTitle, { color: colors.text, fontFamily: typography.families.extrabold }]}>
            Library
          </Text>

          <View style={styles.headerRightActions}>
            <TouchableOpacity
              style={[styles.iconCircleBtn, { backgroundColor: colors.primarySurface, borderColor: colors.primaryBorder }]}
              onPress={() => openFolder('stats', 'Listening Stats')}
              activeOpacity={0.75}
              accessibilityLabel="Open Listening Stats"
            >
              <Ionicons name="analytics-outline" size={19} color={accentTextColor} />
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.iconCircleBtn, { marginLeft: 8, backgroundColor: colors.surface, borderColor: colors.border }]}
              onPress={() => setShowSortMenu(true)}
              activeOpacity={0.75}
              accessibilityLabel="Sort library"
            >
              <Ionicons name="swap-vertical" size={18} color={colors.text} />
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.iconCircleBtn, { marginLeft: 8, backgroundColor: colors.surface, borderColor: colors.border }]}
              onPress={() => navigation.push('Settings')}
              activeOpacity={0.75}
              accessibilityLabel="Open Settings"
            >
              <Ionicons name="settings-outline" size={18} color={colors.text} />
            </TouchableOpacity>
          </View>
        </View>

        {isOfflineOnly && (
          <View style={styles.offlineBanner}>
            <View style={styles.offlineBannerLeft}>
              <Ionicons name="cloud-offline" size={20} color={palette.amber} style={{ marginRight: 8 }} />
              <View style={{ flex: 1 }}>
                <Text style={styles.offlineBannerTitle}>Offline Mode Active</Text>
                <Text style={[styles.offlineBannerSubtitle, { color: colors.textSecondary }]}>
                  Showing downloaded library items
                </Text>
              </View>
            </View>
            <TouchableOpacity onPress={() => setOfflineOnly(false)} style={styles.offlineBannerBtn}>
              <Text style={styles.offlineBannerBtnText}>Turn Off</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Expressive Grouped Menu Card */}
        <View style={[styles.groupedCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          {libraryRows.map((row, index) => (
            <React.Fragment key={row.key}>
              <TouchableOpacity
                style={styles.menuRow}
                onPress={() => openFolder(row.key, row.title)}
                activeOpacity={0.72}
              >
                <View style={[styles.iconSquare, { backgroundColor: row.color }]}>
                  <Ionicons name={row.icon} size={17} color="#FFFFFF" />
                </View>
                <Text style={[styles.menuTitle, { color: colors.text, fontFamily: typography.families.semibold }]}>
                  {row.title}
                </Text>
                {typeof row.badge === 'number' && row.badge > 0 && (
                  <View style={[styles.menuCountPill, { backgroundColor: colors.surfaceElevated }]}>
                    <Text style={[styles.menuBadge, { color: colors.textSecondary }]}>{row.badge}</Text>
                  </View>
                )}
                <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
              </TouchableOpacity>
              {index < libraryRows.length - 1 && (
                <View style={[styles.menuDivider, { backgroundColor: colors.border }]} />
              )}
            </React.Fragment>
          ))}
        </View>

        {/* Your Playlists Section */}
        <View style={styles.playlistsSection}>
          <Text style={[styles.playlistsSectionTitle, { color: colors.text, fontFamily: typography.families.bold }]}>
            Your Playlists
          </Text>

          <View style={styles.playlistCardsRow}>
            <TouchableOpacity style={styles.newPlaylistCard} onPress={handleCreatePlaylist} activeOpacity={0.8}>
              <View
                style={[
                  styles.newPlaylistIconBox,
                  { backgroundColor: colors.surface, borderColor: colors.primaryBorder },
                ]}
              >
                <Ionicons name="add" size={34} color={colors.primary} />
              </View>
              <Text style={[styles.newPlaylistLabel, { color: colors.text, fontFamily: typography.families.semibold }]}>
                New Playlist
              </Text>
            </TouchableOpacity>

            {sortedPlaylists.map((pl) => (
              <TouchableOpacity
                key={pl.id}
                style={styles.userPlaylistCard}
                onPress={() => navigation.push('PlaylistDetail', { playlistId: pl.id })}
                onLongPress={() => {
                  Alert.alert('Delete Playlist', `Are you sure you want to delete "${pl.name}"?`, [
                    { text: 'Cancel', style: 'cancel' },
                    { text: 'Delete', style: 'destructive', onPress: () => deletePlaylist(pl.id) },
                  ]);
                }}
                activeOpacity={0.8}
              >
                <BrandGradient horizontal={false} style={styles.userPlaylistCover}>
                  <Ionicons name="musical-notes" size={32} color="#FFFFFF" />
                </BrandGradient>
                <Text
                  style={[styles.userPlaylistName, { color: colors.text, fontFamily: typography.families.semibold }]}
                  numberOfLines={1}
                >
                  {pl.name}
                </Text>
                <Text style={[styles.userPlaylistCount, { color: colors.textSecondary }]}>
                  {pl.tracks.length} tracks
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </ScrollView>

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

      {/* New Playlist Modal */}
      <Modal
        visible={showNewPlaylistModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowNewPlaylistModal(false)}
      >
        <TouchableWithoutFeedback onPress={() => setShowNewPlaylistModal(false)}>
          <View style={styles.modalOverlay}>
            <TouchableWithoutFeedback>
              <View style={[styles.createModalCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <Text style={[styles.createModalTitle, { color: colors.text, fontFamily: typography.families.bold }]}>
                  New Playlist
                </Text>
                <Text style={[styles.createModalSubtitle, { color: colors.textSecondary }]}>
                  Enter a name for your playlist
                </Text>
                <TextInput
                  style={[
                    styles.createModalInput,
                    {
                      backgroundColor: colors.surfaceElevated,
                      color: colors.text,
                      borderColor: colors.border,
                    },
                  ]}
                  placeholder="Playlist Name"
                  placeholderTextColor={colors.textMuted}
                  value={newPlaylistName}
                  onChangeText={setNewPlaylistName}
                  autoFocus
                  onSubmitEditing={handleConfirmCreatePlaylist}
                  returnKeyType="done"
                />
                <View style={styles.createModalBtnRow}>
                  <TouchableOpacity
                    style={[styles.createModalBtn, { backgroundColor: colors.surfaceElevated }]}
                    onPress={() => {
                      setNewPlaylistName('');
                      setShowNewPlaylistModal(false);
                    }}
                  >
                    <Text style={[styles.createModalBtnTextCancel, { color: colors.textSecondary }]}>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.createModalBtn, { overflow: 'hidden' }]}
                    onPress={handleConfirmCreatePlaylist}
                  >
                    <BrandGradient style={styles.createModalBtnFill}>
                      <Text style={styles.createModalBtnTextConfirm}>Create</Text>
                    </BrandGradient>
                  </TouchableOpacity>
                </View>
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  mainScroll: { flex: 1 },
  mainHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
  },
  mainHeaderTitle: {
    fontSize: 32,
    fontWeight: '800',
    letterSpacing: -0.8,
  },
  headerRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconCircleBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 0.75,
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
  groupedCard: {
    borderRadius: 24,
    marginTop: 8,
    overflow: 'hidden',
    borderWidth: 0.75,
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  iconSquare: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  menuTitle: {
    flex: 1,
    fontSize: 15.5,
    fontWeight: '600',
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
  menuDivider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 62,
  },
  playlistsSection: {
    marginTop: 26,
  },
  playlistsSectionTitle: {
    fontSize: 21,
    fontWeight: '700',
    letterSpacing: -0.3,
    marginBottom: 14,
  },
  playlistCardsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14,
  },
  newPlaylistCard: {
    width: 136,
    alignItems: 'flex-start',
  },
  newPlaylistIconBox: {
    width: 136,
    height: 136,
    borderRadius: 20,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  newPlaylistLabel: {
    fontSize: 13.5,
    fontWeight: '600',
    marginTop: 8,
  },
  userPlaylistCard: {
    width: 136,
  },
  userPlaylistCover: {
    width: 136,
    height: 136,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  userPlaylistName: {
    fontSize: 13.5,
    fontWeight: '600',
    marginTop: 8,
  },
  userPlaylistCount: {
    fontSize: 11.5,
    marginTop: 2,
  },
  offlineBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(245, 158, 11, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.35)',
    marginBottom: 14,
    padding: 12,
    borderRadius: 18,
  },
  offlineBannerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  offlineBannerTitle: {
    color: '#F59E0B',
    fontSize: 13.5,
    fontWeight: '700',
  },
  offlineBannerSubtitle: {
    fontSize: 11.5,
    marginTop: 2,
  },
  offlineBannerBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
    backgroundColor: 'rgba(245, 158, 11, 0.25)',
  },
  offlineBannerBtnText: {
    color: '#F59E0B',
    fontSize: 12,
    fontWeight: '700',
  },
  createModalCard: {
    width: '84%',
    maxWidth: 340,
    borderRadius: 24,
    padding: 20,
    alignSelf: 'center',
    marginTop: 'auto',
    marginBottom: 'auto',
    borderWidth: 0.75,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 16,
    elevation: 20,
  },
  createModalTitle: {
    fontSize: 19,
    fontWeight: '700',
    textAlign: 'center',
  },
  createModalSubtitle: {
    fontSize: 13,
    textAlign: 'center',
    marginTop: 4,
    marginBottom: 16,
  },
  createModalInput: {
    borderRadius: 14,
    height: 46,
    paddingHorizontal: 14,
    fontSize: 15,
    marginBottom: 18,
    borderWidth: 0.75,
  },
  createModalBtnRow: {
    flexDirection: 'row',
    gap: 10,
  },
  createModalBtn: {
    flex: 1,
    height: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  createModalBtnFill: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
  },
  createModalBtnTextCancel: {
    fontSize: 14,
    fontWeight: '600',
  },
  createModalBtnTextConfirm: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
});
