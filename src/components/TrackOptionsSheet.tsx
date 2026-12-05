import React, { useState } from 'react';
import { Alert } from 'react-native';
import { useLibrary } from '../context/LibraryContext';
import { useOffline, DownloadFormat } from '../context/OfflineContext';
import { useAudio, Track } from '../context/AudioContext';
import { ActionSheet } from './ActionSheet';
import { PlaylistPickerModal } from './PlaylistPickerModal';
import { useNavigation } from '@react-navigation/native';

interface TrackOptionsSheetProps {
  track: Track | null;
  onClose: () => void;
}

export const TrackOptionsSheet = ({ track, onClose }: TrackOptionsSheetProps) => {
  const { toggleFavorite, isFavorite } = useLibrary();
  const { downloadTrack, deleteTrack, isDownloaded, isDownloading } = useOffline();
  const { playNext, addToQueue } = useAudio();
  const navigation = useNavigation<any>();

  const [showPlaylistPicker, setShowPlaylistPicker] = useState(false);

  if (!track) return null;

  const inFavorites = isFavorite(track.id);
  const mp3Downloaded = isDownloaded(track.id, 'mp3');
  const mp3Downloading = isDownloading(track.id, 'mp3');

  const handleToggleFavorite = async () => {
    await toggleFavorite(track);
    onClose();
  };

  const handleDownload = (format: DownloadFormat) => {
    if (format === 'mp3' && mp3Downloaded) {
      Alert.alert(
        'Remove Download',
        `Remove offline audio for "${track.title}"?`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Remove',
            style: 'destructive',
            onPress: () => {
              deleteTrack(track.id, 'mp3');
            },
          },
        ]
      );
      onClose();
      return;
    }
    downloadTrack(track, format);
    onClose();
  };

  const options = [
    {
      label: inFavorites ? 'Remove from Favorites' : 'Add to Favorites',
      onPress: handleToggleFavorite,
    },
    {
      label: 'Play Next',
      onPress: () => {
        playNext(track);
        onClose();
      },
    },
    {
      label: 'Add to Queue',
      onPress: () => {
        addToQueue(track);
        onClose();
      },
    },
    {
      label: 'Add to Playlist',
      keepOpen: true,
      onPress: () => setShowPlaylistPicker(true),
    },
    ...(track.artist
      ? [
          {
            label: `Go to Artist: ${track.artist}`,
            onPress: () => {
              navigation.navigate('Artist', { artistName: track.artist, channelId: track.channelId });
              onClose();
            },
          },
        ]
      : []),
    {
      label: 'Play Video',
      onPress: () => {
        navigation.navigate('Video', { track });
        onClose();
      },
    },
    {
      label: mp3Downloading
        ? 'Downloading Audio (MP3)...'
        : mp3Downloaded
        ? 'Remove Offline Audio (MP3)'
        : 'Download Audio (MP3)',
      onPress: () => handleDownload('mp3'),
      destructive: mp3Downloaded,
    },
    { label: 'Download Video (720p)', onPress: () => handleDownload('mp4_720') },
    { label: 'Download Video (1080p)', onPress: () => handleDownload('mp4_1080') },
  ];

  return (
    <>
      <ActionSheet
        visible={!!track && !showPlaylistPicker}
        title={track ? track.title : ''}
        options={options}
        onClose={onClose}
      />
      <PlaylistPickerModal
        visible={showPlaylistPicker}
        track={track}
        onClose={() => {
          setShowPlaylistPicker(false);
          onClose();
        }}
      />
    </>
  );
};
