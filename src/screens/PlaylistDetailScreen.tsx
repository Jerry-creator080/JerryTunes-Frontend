import React, { useState } from 'react';
import {
  View,
  FlatList,
  StyleSheet,
  TouchableOpacity,
  Text,
  Alert,
  Modal,
  TextInput,
  TouchableWithoutFeedback,
} from 'react-native';
import { useTheme } from '../theme/useTheme';
import { TrackRow } from '../components/TrackRow';
import { useAudio } from '../context/AudioContext';
import { useLibrary } from '../context/LibraryContext';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TrackOptionsSheet } from '../components/TrackOptionsSheet';
import { EmptyState } from '../components/EmptyState';
import { ActionSheet } from '../components/ActionSheet';
import { BrandGradient } from '../components/BrandGradient';
import { SwipeBackView } from '../components/SwipeBackView';
import { getMiniPlayerBottomOffset } from '../navigation/MainNavigator';

export const PlaylistDetailScreen = ({ route, navigation }: any) => {
  const [selectedTrack, setSelectedTrack] = useState<any>(null);
  const [showPlaylistMenu, setShowPlaylistMenu] = useState(false);
  const [showRenameModal, setShowRenameModal] = useState(false);
  const [renameText, setRenameText] = useState('');

  const { playlistId } = route.params;
  const { colors, palette, isDark } = useTheme();
  const accentTextColor = isDark ? palette.brandRoseSoft : palette.brandMagentaDeep;
  const { playTrack } = useAudio();
  const { playlists, removeTrackFromPlaylist, deletePlaylist, renamePlaylist } = useLibrary();
  const insets = useSafeAreaInsets();

  const playlist = playlists.find(p => p.id === playlistId);

  if (!playlist) {
    return (
      <SwipeBackView
        style={[
          styles.container,
          { backgroundColor: colors.background, justifyContent: 'center', alignItems: 'center' },
        ]}
      >
        <Text style={{ color: colors.text }}>Playlist not found</Text>
        <TouchableOpacity onPress={() => navigation.goBack()} style={{ marginTop: 20 }}>
          <Text style={{ color: colors.primary }}>Go Back</Text>
        </TouchableOpacity>
      </SwipeBackView>
    );
  }

  const handlePlayAll = () => {
    if (playlist.tracks.length === 0) return;
    playTrack(playlist.tracks[0], {
      source: 'playlist',
      id: playlist.id,
      tracks: playlist.tracks,
    });
  };

  const handleShufflePlay = () => {
    if (playlist.tracks.length === 0) return;
    const shuffled = [...playlist.tracks].sort(() => Math.random() - 0.5);
    playTrack(shuffled[0], {
      source: 'playlist',
      id: playlist.id,
      tracks: shuffled,
    });
  };

  const handleConfirmRename = async () => {
    if (renameText.trim()) {
      await renamePlaylist(playlist.id, renameText.trim());
    }
    setShowRenameModal(false);
  };

  const playlistMenuOptions = [
    {
      label: 'Rename Playlist',
      onPress: () => {
        setRenameText(playlist.name);
        setShowRenameModal(true);
      },
    },
    {
      label: 'Delete Playlist',
      destructive: true,
      onPress: () => {
        Alert.alert('Delete Playlist', `Delete "${playlist.name}"?`, [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Delete',
            style: 'destructive',
            onPress: async () => {
              await deletePlaylist(playlist.id);
              navigation.goBack();
            },
          },
        ]);
      },
    },
  ];

  return (
    <SwipeBackView style={[styles.container, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={{ padding: 8 }}>
          <Ionicons name="chevron-back" size={28} color={colors.text} />
        </TouchableOpacity>
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Text style={[styles.title, { color: colors.text }]} numberOfLines={1}>
            {playlist.name}
          </Text>
          <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
            {playlist.tracks.length} {playlist.tracks.length === 1 ? 'track' : 'tracks'}
          </Text>
        </View>
        <TouchableOpacity onPress={() => setShowPlaylistMenu(true)} style={{ padding: 8 }}>
          <Ionicons name="ellipsis-horizontal" size={22} color={colors.text} />
        </TouchableOpacity>
      </View>

      <FlatList
        data={playlist.tracks}
        keyExtractor={(item, index) => `${item.id}-${index}`}
        ListHeaderComponent={
          playlist.tracks.length > 0 ? (
            <View style={styles.actionsRow}>
              <TouchableOpacity
                style={styles.playAllWrap}
                onPress={handlePlayAll}
                activeOpacity={0.85}
              >
                <BrandGradient style={styles.playAllGradient}>
                  <Ionicons name="play" size={18} color="#FFFFFF" style={{ marginRight: 6 }} />
                  <Text style={[styles.actionBtnText, { color: '#FFFFFF' }]}>Play All</Text>
                </BrandGradient>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.actionBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
                onPress={handleShufflePlay}
                activeOpacity={0.8}
              >
                <Ionicons name="shuffle" size={18} color={accentTextColor} style={{ marginRight: 6 }} />
                <Text style={[styles.actionBtnText, { color: colors.text }]}>Shuffle</Text>
              </TouchableOpacity>
            </View>
          ) : undefined
        }
        renderItem={({ item }) => (
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <TrackRow
                title={item.title || 'Unknown'}
                artist={item.artist || 'Unknown'}
                artworkUrl={item.artworkUrl}
                onPress={() =>
                  playTrack(item, { source: 'playlist', id: playlist.id, tracks: playlist.tracks })
                }
                onOptionsPress={() => setSelectedTrack(item)}
                onArtistPress={() =>
                  navigation.navigate('Artist', { artistName: item.artist, channelId: item.channelId })
                }
              />
            </View>
            <TouchableOpacity
              style={{ padding: 16 }}
              onPress={() => removeTrackFromPlaylist(playlist.id, item.id)}
            >
              <Ionicons name="trash-outline" size={20} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>
        )}
        contentContainerStyle={{ paddingBottom: getMiniPlayerBottomOffset(insets.bottom) + 84 }}
        ListEmptyComponent={
          <EmptyState
            icon="musical-notes-outline"
            title="Playlist is empty"
            subtitle="Add some songs to this playlist using the options menu on any track."
          />
        }
      />

      <TrackOptionsSheet track={selectedTrack} onClose={() => setSelectedTrack(null)} />

      <ActionSheet
        visible={showPlaylistMenu}
        title={playlist.name}
        options={playlistMenuOptions}
        onClose={() => setShowPlaylistMenu(false)}
      />

      <Modal
        visible={showRenameModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowRenameModal(false)}
      >
        <TouchableWithoutFeedback onPress={() => setShowRenameModal(false)}>
          <View style={styles.modalOverlay}>
            <TouchableWithoutFeedback>
              <View style={[styles.renameCard, { backgroundColor: colors.surface }]}>
                <Text style={[styles.renameTitle, { color: colors.text }]}>Rename Playlist</Text>
                <TextInput
                  style={[styles.renameInput, { color: colors.text, borderColor: colors.border }]}
                  value={renameText}
                  onChangeText={setRenameText}
                  placeholder="Playlist Name"
                  placeholderTextColor={colors.textSecondary}
                  autoFocus
                  onSubmitEditing={handleConfirmRename}
                />
                <View style={styles.renameBtnRow}>
                  <TouchableOpacity
                    style={[styles.renameBtn, { backgroundColor: colors.border }]}
                    onPress={() => setShowRenameModal(false)}
                  >
                    <Text style={{ color: colors.text, fontWeight: '600' }}>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.renameBtn, { backgroundColor: colors.primary }]}
                    onPress={handleConfirmRename}
                  >
                    <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>Save</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>
    </SwipeBackView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  playAllWrap: {
    flex: 1,
    borderRadius: 24,
    overflow: 'hidden',
  },
  playAllGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 46,
    borderRadius: 24,
  },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 46,
    borderRadius: 24,
    borderWidth: 0.75,
  },
  actionBtnText: {
    fontSize: 15,
    fontWeight: '700',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  renameCard: {
    width: '82%',
    maxWidth: 340,
    borderRadius: 16,
    padding: 20,
  },
  renameTitle: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 14,
    textAlign: 'center',
  },
  renameInput: {
    borderWidth: 1,
    borderRadius: 10,
    height: 44,
    paddingHorizontal: 12,
    fontSize: 15,
    marginBottom: 16,
  },
  renameBtnRow: {
    flexDirection: 'row',
    gap: 10,
  },
  renameBtn: {
    flex: 1,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
