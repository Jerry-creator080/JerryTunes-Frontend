import React, { createContext, useContext, useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { Platform, Alert } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Paths, File } from 'expo-file-system';
import { Track } from './AudioContext';
import { useAudioSettings } from './AudioSettingsContext';
import { API_URL, fetchWithTimeout, parseApiError } from '../config/api';
import {
  invalidateStreamCache,
  resolveAudioStream,
  resolveDownloadableVideoStream,
} from '../services/youtubeStream';

const OFFLINE_TRACKS_KEY = '@JerryTunes_offline_tracks';
const DOWNLOADED_ALBUMS_KEY = '@JerryTunes_downloaded_albums';
const OFFLINE_TRACK_METADATA_KEY = '@JerryTunes_offline_metadata';
const OFFLINE_ONLY_KEY = '@JerryTunes_is_offline_only';

export type DownloadFormat = 'mp3' | 'mp4_720' | 'mp4_1080';

export interface DownloadedAlbum {
  id: string;
  title: string;
  artist: string;
  artworkUrl: string;
  releaseYear?: string;
  totalTracks: number;
  downloadedTrackIds: string[];
  tracks: Track[];
  status: 'downloading' | 'completed' | 'partial';
}

export interface AlbumProgress {
  current: number;
  total: number;
  percent: number;
  currentTrackTitle?: string;
}

interface OfflineContextType {
  isOfflineOnly: boolean;
  setOfflineOnly: (enabled: boolean) => Promise<void>;
  toggleOfflineOnly: () => Promise<void>;
  offlineTracks: { id: string; format: DownloadFormat }[];
  offlineMetadata: { [id: string]: Track };
  downloadedAlbums: DownloadedAlbum[];
  downloadProgress: { [key: string]: number };
  activeDownloads: { [key: string]: boolean };
  albumProgress: { [albumId: string]: AlbumProgress };
  lastDownloadError: string | null;
  downloadTrack: (
    track: Track,
    format?: DownloadFormat,
    options?: { silentError?: boolean }
  ) => Promise<boolean>;
  cancelTrackDownload: (trackId: string, format?: DownloadFormat) => void;
  deleteTrack: (trackId: string, format?: DownloadFormat) => Promise<void>;
  downloadAlbum: (album: any, tracks: Track[]) => Promise<void>;
  cancelAlbumDownload: (albumId: string) => void;
  removeDownloadedAlbum: (albumId: string) => Promise<void>;
  isDownloaded: (trackId: string, format?: DownloadFormat) => boolean;
  isDownloading: (trackId: string, format?: DownloadFormat) => boolean;
  getAlbumStatus: (albumId: string) => {
    isDownloaded: boolean;
    status: 'completed' | 'partial' | 'downloading' | 'none';
    count: number;
    total: number;
  };
  getLocalUri: (trackId: string, format?: DownloadFormat) => string | null;
}

const OfflineContext = createContext<OfflineContextType | undefined>(undefined);

const MIN_VALID_MEDIA_BYTES = 1024;

function getTrackFileName(trackId: string, format: DownloadFormat): string {
  const safeId = String(trackId).replace(/[^a-zA-Z0-9_-]/g, '_');
  return `track_${safeId}.${format}`;
}

function getTrackFile(trackId: string, format: DownloadFormat): File {
  return new File(Paths.document, getTrackFileName(trackId, format));
}

function getLegacyTrackFile(trackId: string, format: DownloadFormat): File {
  return new File(Paths.document, `track_${trackId}.${format}`);
}

function verifyPhysicalMediaFile(trackId: string, format: DownloadFormat): File | null {
  try {
    const primary = getTrackFile(trackId, format);
    if (primary.exists && (primary.size ?? 0) > MIN_VALID_MEDIA_BYTES) {
      return primary;
    }
    const legacy = getLegacyTrackFile(trackId, format);
    if (legacy.exists && (legacy.size ?? 0) > MIN_VALID_MEDIA_BYTES) {
      return legacy;
    }
  } catch (e) {
    // Ignore FS errors
  }
  return null;
}

export const OfflineProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { downloadQuality } = useAudioSettings();

  const [isOfflineOnly, setIsOfflineOnly] = useState(false);
  const [offlineTracks, setOfflineTracks] = useState<{ id: string; format: DownloadFormat }[]>([]);
  const [offlineMetadata, setOfflineMetadata] = useState<{ [id: string]: Track }>({});
  const [downloadedAlbums, setDownloadedAlbums] = useState<DownloadedAlbum[]>([]);
  const [downloadProgress, setDownloadProgress] = useState<{ [key: string]: number }>({});
  const [activeDownloads, setActiveDownloads] = useState<{ [key: string]: boolean }>({});
  const [albumProgress, setAlbumProgress] = useState<{ [albumId: string]: AlbumProgress }>({});
  const [lastDownloadError, setLastDownloadError] = useState<string | null>(null);

  // Refs to eliminate stale closures during sequential/concurrent downloads
  const offlineTracksRef = useRef<{ id: string; format: DownloadFormat }[]>([]);
  const offlineMetadataRef = useRef<{ [id: string]: Track }>({});
  const downloadedAlbumsRef = useRef<DownloadedAlbum[]>([]);
  const downloadQualityRef = useRef(downloadQuality);
  const lastDownloadErrorRef = useRef<string | null>(null);
  const cancelTokensRef = useRef<{ [albumId: string]: boolean }>({});
  const inFlightPromisesRef = useRef<Map<string, Promise<boolean>>>(new Map());
  const abortControllersRef = useRef<Map<string, AbortController>>(new Map());

  const recordDownloadError = useCallback((msg: string | null) => {
    lastDownloadErrorRef.current = msg;
    setLastDownloadError(msg);
  }, []);

  useEffect(() => {
    downloadQualityRef.current = downloadQuality;
  }, [downloadQuality]);

  useEffect(() => {
    loadOfflineData();
  }, []);

  const persistOfflineTracks = useCallback(
    async (tracksList: { id: string; format: DownloadFormat }[]) => {
      offlineTracksRef.current = tracksList;
      setOfflineTracks(tracksList);
      await AsyncStorage.setItem(OFFLINE_TRACKS_KEY, JSON.stringify(tracksList));
    },
    []
  );

  const persistMetadata = useCallback(async (metaMap: { [id: string]: Track }) => {
    offlineMetadataRef.current = metaMap;
    setOfflineMetadata(metaMap);
    await AsyncStorage.setItem(OFFLINE_TRACK_METADATA_KEY, JSON.stringify(metaMap));
  }, []);

  const persistAlbums = useCallback(async (albums: DownloadedAlbum[]) => {
    downloadedAlbumsRef.current = albums;
    setDownloadedAlbums(albums);
    await AsyncStorage.setItem(DOWNLOADED_ALBUMS_KEY, JSON.stringify(albums));
  }, []);

  const loadOfflineData = async () => {
    try {
      const storedOfflineOnly = await AsyncStorage.getItem(OFFLINE_ONLY_KEY);
      if (storedOfflineOnly !== null) {
        setIsOfflineOnly(storedOfflineOnly === 'true');
      }

      const storedTracks = await AsyncStorage.getItem(OFFLINE_TRACKS_KEY);
      let verifiedTracks: { id: string; format: DownloadFormat }[] = [];
      if (storedTracks) {
        const parsed = JSON.parse(storedTracks) as { id: string; format: DownloadFormat }[];
        const seen = new Set<string>();
        for (const track of parsed) {
          const key = `${track.id}:${track.format}`;
          if (seen.has(key)) continue;
          if (Platform.OS === 'web') {
            seen.add(key);
            verifiedTracks.push(track);
          } else {
            const validFile = verifyPhysicalMediaFile(track.id, track.format);
            if (validFile) {
              seen.add(key);
              verifiedTracks.push(track);
            }
          }
        }
        offlineTracksRef.current = verifiedTracks;
        setOfflineTracks(verifiedTracks);
        if (verifiedTracks.length !== parsed.length) {
          await AsyncStorage.setItem(OFFLINE_TRACKS_KEY, JSON.stringify(verifiedTracks));
        }
      }

      const storedMeta = await AsyncStorage.getItem(OFFLINE_TRACK_METADATA_KEY);
      if (storedMeta) {
        const parsedMeta = JSON.parse(storedMeta) as { [id: string]: Track };
        offlineMetadataRef.current = parsedMeta;
        setOfflineMetadata(parsedMeta);
      }

      const storedAlbums = await AsyncStorage.getItem(DOWNLOADED_ALBUMS_KEY);
      if (storedAlbums) {
        const parsedAlbums = JSON.parse(storedAlbums) as DownloadedAlbum[];
        const verifiedAlbums = parsedAlbums
          .map(album => {
            const validTrackIds = (album.tracks || [])
              .filter(t => verifiedTracks.some(ot => ot.id === t.id && ot.format === 'mp3'))
              .map(t => t.id);

            const status: 'completed' | 'partial' =
              album.totalTracks > 0 && validTrackIds.length >= album.totalTracks
                ? 'completed'
                : 'partial';

            return {
              ...album,
              downloadedTrackIds: validTrackIds,
              status,
            };
          })
          .filter(a => a.downloadedTrackIds.length > 0);

        downloadedAlbumsRef.current = verifiedAlbums;
        setDownloadedAlbums(verifiedAlbums);
        await AsyncStorage.setItem(DOWNLOADED_ALBUMS_KEY, JSON.stringify(verifiedAlbums));
      }
    } catch (e) {
      console.error('Failed to load offline tracks data', e);
    }
  };

  const setOfflineOnly = useCallback(async (enabled: boolean) => {
    setIsOfflineOnly(enabled);
    try {
      await AsyncStorage.setItem(OFFLINE_ONLY_KEY, String(enabled));
    } catch (e) {
      // Ignored
    }
  }, []);

  const toggleOfflineOnly = useCallback(async () => {
    setIsOfflineOnly(prev => {
      const nextVal = !prev;
      AsyncStorage.setItem(OFFLINE_ONLY_KEY, String(nextVal)).catch(() => {});
      return nextVal;
    });
  }, []);

  const isDownloaded = useCallback(
    (trackId: string, format?: DownloadFormat): boolean => {
      const list = offlineTracksRef.current.length > 0 ? offlineTracksRef.current : offlineTracks;
      if (format) {
        return list.some(t => t.id === trackId && t.format === format);
      }
      return list.some(t => t.id === trackId);
    },
    [offlineTracks]
  );

  const isDownloading = useCallback(
    (trackId: string, format?: DownloadFormat): boolean => {
      if (format) {
        return Boolean(activeDownloads[`${trackId}:${format}`]);
      }
      return Boolean(
        activeDownloads[`${trackId}:mp3`] ||
          activeDownloads[`${trackId}:mp4_720`] ||
          activeDownloads[`${trackId}:mp4_1080`]
      );
    },
    [activeDownloads]
  );

  const getLocalUri = useCallback(
    (trackId: string, format: DownloadFormat = 'mp3'): string | null => {
      const isSaved = offlineTracksRef.current.some(t => t.id === trackId && t.format === format);
      if (!isSaved) return null;
      const file = verifyPhysicalMediaFile(trackId, format);
      return file ? file.uri : null;
    },
    []
  );

  const saveMetadata = useCallback(
    async (track: Track) => {
      try {
        const updated = { ...offlineMetadataRef.current, [track.id]: track };
        await persistMetadata(updated);
      } catch (e) {
        // Ignored
      }
    },
    [persistMetadata]
  );

  const cancelTrackDownload = useCallback((trackId: string, format: DownloadFormat = 'mp3') => {
    const key = `${trackId}:${format}`;
    const controller = abortControllersRef.current.get(key);
    if (controller) {
      controller.abort();
      abortControllersRef.current.delete(key);
    }
    setActiveDownloads(prev => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
    setDownloadProgress(prev => {
      const next = { ...prev };
      delete next[trackId];
      return next;
    });
  }, []);

  const downloadTrack = useCallback(
    async (
      track: Track,
      format: DownloadFormat = 'mp3',
      options?: { silentError?: boolean }
    ): Promise<boolean> => {
      if (!track?.id) return false;

      // Verify physical file if already recorded
      if (Platform.OS !== 'web') {
        const existingFile = verifyPhysicalMediaFile(track.id, format);
        if (existingFile && offlineTracksRef.current.some(t => t.id === track.id && t.format === format)) {
          return true;
        }
      } else if (offlineTracksRef.current.some(t => t.id === track.id && t.format === format)) {
        return true;
      }

      const key = `${track.id}:${format}`;
      const existingInFlight = inFlightPromisesRef.current.get(key);
      if (existingInFlight) {
        return existingInFlight;
      }

      const runDownload = async (): Promise<boolean> => {
        const controller = new AbortController();
        abortControllersRef.current.set(key, controller);
        recordDownloadError(null);
        setActiveDownloads(prev => ({ ...prev, [key]: true }));
        setDownloadProgress(prev => ({ ...prev, [track.id]: 0.02 }));

        if (Platform.OS === 'web') {
          try {
            const url = `${API_URL}/api/resolve-download?${
              track.id.startsWith('itunes_')
                ? `query=${encodeURIComponent(`${track.title} ${track.artist}`)}`
                : `id=${encodeURIComponent(track.id)}`
            }&quality=${downloadQualityRef.current}`;
            const res = await fetchWithTimeout(url, { timeout: 20000, signal: controller.signal });
            if (!res.ok) {
              throw new Error(await parseApiError(res, 'Failed to resolve download URL'));
            }
            const data = await res.json();
            const resolvedUrl =
              format === 'mp3'
                ? data.audioUrl
                : format === 'mp4_720'
                ? data.video720Url || data.fallbackVideoUrl
                : data.video1080Url || data.video720Url || data.fallbackVideoUrl;
            if (!resolvedUrl) throw new Error('No download URL returned by server');

            const a = document.createElement('a');
            a.href = resolvedUrl;
            a.download = `${track.title}.${format.includes('mp4') ? 'mp4' : 'mp3'}`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);

            const nextTracks = [
              ...offlineTracksRef.current.filter(t => !(t.id === track.id && t.format === format)),
              { id: track.id, format },
            ];
            await persistOfflineTracks(nextTracks);
            await saveMetadata(track);
            setDownloadProgress(prev => ({ ...prev, [track.id]: 1.0 }));
            return true;
          } catch (err: any) {
            const msg = err?.message || 'Download failed';
            recordDownloadError(msg);
            if (!options?.silentError) {
              Alert.alert('Download Failed', `Could not download "${track.title}":\n\n${msg}`);
            }
            return false;
          } finally {
            abortControllersRef.current.delete(key);
            inFlightPromisesRef.current.delete(key);
            setActiveDownloads(prev => {
              const next = { ...prev };
              delete next[key];
              return next;
            });
          }
        }

        const tempFile = new File(Paths.document, `${getTrackFileName(track.id, format)}.part`);
        const finalFile = getTrackFile(track.id, format);

        try {
          let lastAttemptError: any = null;
          let completed = false;

          for (let attempt = 0; attempt < 2 && !completed; attempt++) {
            const forceRefresh = attempt > 0;
            if (controller.signal.aborted) {
              const abortErr = new Error('Download cancelled');
              abortErr.name = 'AbortError';
              throw abortErr;
            }

            if (forceRefresh) {
              invalidateStreamCache(track.id);
              setDownloadProgress(prev => ({ ...prev, [track.id]: 0.04 }));
            }

            try {
              let downloadUrl: string | null = null;
              let downloadHeaders: Record<string, string> | undefined;
              let resolvedVideoId = track.id;

              if (format === 'mp3') {
                const resolved = await resolveAudioStream(track, {
                  quality: downloadQualityRef.current,
                  forDownload: true,
                  forceRefresh,
                  signal: controller.signal,
                });
                resolvedVideoId = resolved.videoId;
                downloadUrl = resolved.audioUrl;
                downloadHeaders = resolved.headers;
              } else {
                const resolvedVideo = await resolveDownloadableVideoStream(track, format, {
                  forceRefresh,
                  signal: controller.signal,
                });
                resolvedVideoId = resolvedVideo.videoId;
                downloadUrl = resolvedVideo.videoUrl;
                downloadHeaders = resolvedVideo.headers;
              }

              if (!downloadUrl || typeof downloadUrl !== 'string') {
                throw new Error('Could not resolve a valid media download URL.');
              }

              if (tempFile.exists) {
                tempFile.delete();
              }

              let expectedTotalBytes = 0;
              await File.downloadFileAsync(downloadUrl, tempFile, {
                idempotent: true,
                signal: controller.signal,
                headers: downloadHeaders,
                onProgress: ({ bytesWritten, totalBytes }) => {
                  if (totalBytes > 0) {
                    expectedTotalBytes = totalBytes;
                    const ratio = Math.max(0.05, Math.min(0.98, bytesWritten / totalBytes));
                    setDownloadProgress(prev => ({ ...prev, [track.id]: ratio }));
                  } else if (bytesWritten > 0) {
                    setDownloadProgress(prev => ({ ...prev, [track.id]: 0.5 }));
                  }
                },
              });

              const writtenSize = tempFile.size ?? 0;
              if (!tempFile.exists || writtenSize <= MIN_VALID_MEDIA_BYTES) {
                throw new Error('Downloaded file is empty or incomplete.');
              }
              if (expectedTotalBytes > 0 && writtenSize < expectedTotalBytes * 0.96) {
                throw new Error(
                  `Downloaded file is truncated (${writtenSize} of ${expectedTotalBytes} bytes).`
                );
              }

              // Guard against accidental HTML, JSON error pages, or HLS m3u8 playlists saved as binary media
              if (writtenSize < 65536) {
                try {
                  const snippet = (await tempFile.text()).trimStart().slice(0, 64).toLowerCase();
                  if (
                    snippet.startsWith('<!doctype') ||
                    snippet.startsWith('<html') ||
                    snippet.startsWith('{"error"') ||
                    snippet.startsWith('#extm3u')
                  ) {
                    throw new Error('Server returned non-media text instead of an audio/video file.');
                  }
                } catch (textErr: any) {
                  if (textErr?.message?.includes('non-media text')) throw textErr;
                }
              }

              if (finalFile.exists) {
                finalFile.delete();
              }
              await tempFile.move(finalFile);

              if (!finalFile.exists || (finalFile.size ?? 0) <= MIN_VALID_MEDIA_BYTES) {
                throw new Error('Failed to verify saved media file on device storage.');
              }

              const nextTracks = [
                ...offlineTracksRef.current.filter(t => !(t.id === track.id && t.format === format)),
                { id: track.id, format },
              ];
              await persistOfflineTracks(nextTracks);
              await saveMetadata({ ...track, artworkUrl: track.artworkUrl });

              setDownloadProgress(prev => ({ ...prev, [track.id]: 1.0 }));
              completed = true;
            } catch (attemptErr: any) {
              lastAttemptError = attemptErr;
              if (attemptErr?.name === 'AbortError' || controller.signal.aborted) {
                throw attemptErr;
              }
              try {
                if (tempFile.exists) tempFile.delete();
              } catch {
                // Ignore temp cleanup
              }
              if (attempt === 0) {
                invalidateStreamCache(track.id);
              }
            }
          }

          if (!completed) {
            throw lastAttemptError || new Error('Download failed after retry.');
          }
          return true;
        } catch (e: any) {
          // Clean up any partial file so it is never treated as a valid download
          try {
            if (tempFile.exists) tempFile.delete();
          } catch {
            // Ignore cleanup errors
          }

          const isAborted = e?.name === 'AbortError' || controller.signal.aborted;
          if (!isAborted) {
            const msg = e?.message || 'Download failed.';
            console.error(`Failed to download track "${track.title}":`, e);
            recordDownloadError(msg);
            if (!options?.silentError) {
              Alert.alert('Download Failed', `Could not download "${track.title}".\n\n${msg}`);
            }
          }

          setDownloadProgress(prev => {
            const next = { ...prev };
            delete next[track.id];
            return next;
          });
          return false;
        } finally {
          abortControllersRef.current.delete(key);
          inFlightPromisesRef.current.delete(key);
          setActiveDownloads(prev => {
            const next = { ...prev };
            delete next[key];
            return next;
          });
        }
      };

      const promise = runDownload();
      inFlightPromisesRef.current.set(key, promise);
      return promise;
    },
    [persistOfflineTracks, recordDownloadError, saveMetadata]
  );

  const deleteTrack = useCallback(
    async (trackId: string, format: DownloadFormat = 'mp3') => {
      try {
        const primary = getTrackFile(trackId, format);
        if (primary.exists) primary.delete();
        const legacy = getLegacyTrackFile(trackId, format);
        if (legacy.exists) legacy.delete();

        const updated = offlineTracksRef.current.filter(
          t => !(t.id === trackId && t.format === format)
        );
        await persistOfflineTracks(updated);

        if (format === 'mp3') {
          const updatedAlbums = downloadedAlbumsRef.current
            .map(album => {
              if (album.downloadedTrackIds.includes(trackId)) {
                const newIds = album.downloadedTrackIds.filter(id => id !== trackId);
                return {
                  ...album,
                  downloadedTrackIds: newIds,
                  status: (newIds.length >= album.totalTracks ? 'completed' : 'partial') as
                    | 'completed'
                    | 'partial',
                };
              }
              return album;
            })
            .filter(a => a.downloadedTrackIds.length > 0);

          await persistAlbums(updatedAlbums);
        }
      } catch (e) {
        console.error('Error deleting offline track', e);
      }
    },
    [persistAlbums, persistOfflineTracks]
  );

  const downloadAlbum = useCallback(
    async (album: any, tracks: Track[]) => {
      if (!album || !tracks || tracks.length === 0) return;
      const albumId = String(album.id);
      cancelTokensRef.current[albumId] = false;

      const total = tracks.length;
      const alreadyDownloadedIds = tracks
        .filter(t => isDownloaded(t.id, 'mp3'))
        .map(t => t.id);

      setAlbumProgress(prev => ({
        ...prev,
        [albumId]: {
          current: alreadyDownloadedIds.length,
          total,
          percent: total > 0 ? Math.round((alreadyDownloadedIds.length / total) * 100) : 0,
          currentTrackTitle: 'Preparing download...',
        },
      }));

      const initialAlbumRecord: DownloadedAlbum = {
        id: albumId,
        title: album.title || 'Album',
        artist: album.artist || 'Unknown Artist',
        artworkUrl: album.artworkUrl || '',
        releaseYear: album.releaseYear || '',
        totalTracks: total,
        downloadedTrackIds: alreadyDownloadedIds,
        tracks,
        status: 'downloading',
      };

      const existingIdx = downloadedAlbumsRef.current.findIndex(a => a.id === albumId);
      const initialList =
        existingIdx >= 0
          ? downloadedAlbumsRef.current.map((a, i) => (i === existingIdx ? initialAlbumRecord : a))
          : [...downloadedAlbumsRef.current, initialAlbumRecord];
      await persistAlbums(initialList);

      const successfullyDownloadedIds: string[] = [...alreadyDownloadedIds];
      let failedCount = 0;

      for (let i = 0; i < tracks.length; i++) {
        if (cancelTokensRef.current[albumId]) {
          break;
        }

        const track = tracks[i];
        if (isDownloaded(track.id, 'mp3')) {
          if (!successfullyDownloadedIds.includes(track.id)) {
            successfullyDownloadedIds.push(track.id);
          }
          continue;
        }

        setAlbumProgress(prev => ({
          ...prev,
          [albumId]: {
            current: successfullyDownloadedIds.length,
            total,
            percent: Math.round((successfullyDownloadedIds.length / total) * 100),
            currentTrackTitle: track.title,
          },
        }));

        const success = await downloadTrack(track, 'mp3', { silentError: true });
        if (success) {
          if (!successfullyDownloadedIds.includes(track.id)) {
            successfullyDownloadedIds.push(track.id);
          }
        } else {
          failedCount++;
        }

        setAlbumProgress(prev => ({
          ...prev,
          [albumId]: {
            current: successfullyDownloadedIds.length,
            total,
            percent: Math.round((successfullyDownloadedIds.length / total) * 100),
            currentTrackTitle: track.title,
          },
        }));
      }

      if (successfullyDownloadedIds.length === 0) {
        // Never save an album with 0 downloaded files as downloaded
        const cleanedList = downloadedAlbumsRef.current.filter(a => a.id !== albumId);
        await persistAlbums(cleanedList);
        if (!cancelTokensRef.current[albumId]) {
          const errDetail = lastDownloadErrorRef.current;
          Alert.alert(
            'Album Download Failed',
            `Could not download tracks for "${album.title}".${
              errDetail ? `\n\n${errDetail}` : ' Check your internet connection and try again.'
            }`
          );
        }
      } else {
        const finalStatus: 'completed' | 'partial' =
          successfullyDownloadedIds.length >= total ? 'completed' : 'partial';

        const finalAlbumRecord: DownloadedAlbum = {
          ...initialAlbumRecord,
          downloadedTrackIds: successfullyDownloadedIds,
          status: finalStatus,
        };

        const idx = downloadedAlbumsRef.current.findIndex(a => a.id === albumId);
        const nextList =
          idx >= 0
            ? downloadedAlbumsRef.current.map((a, i) => (i === idx ? finalAlbumRecord : a))
            : [...downloadedAlbumsRef.current, finalAlbumRecord];
        await persistAlbums(nextList);

        if (failedCount > 0 && !cancelTokensRef.current[albumId]) {
          Alert.alert(
            'Partial Album Download',
            `Downloaded ${successfullyDownloadedIds.length} of ${total} tracks. ${failedCount} track(s) failed to download.`
          );
        }
      }

      setTimeout(() => {
        setAlbumProgress(prev => {
          const next = { ...prev };
          delete next[albumId];
          return next;
        });
      }, 1500);
    },
    [downloadTrack, isDownloaded, persistAlbums]
  );

  const cancelAlbumDownload = useCallback(
    (albumId: string) => {
      cancelTokensRef.current[albumId] = true;
      const target = downloadedAlbumsRef.current.find(a => a.id === albumId);
      if (target) {
        for (const t of target.tracks) {
          const key = `${t.id}:mp3`;
          const controller = abortControllersRef.current.get(key);
          if (controller) {
            controller.abort();
          }
        }
      }

      setAlbumProgress(prev => {
        const next = { ...prev };
        delete next[albumId];
        return next;
      });

      const nextList = downloadedAlbumsRef.current
        .map(a => (a.id === albumId ? { ...a, status: 'partial' as const } : a))
        .filter(a => a.downloadedTrackIds.length > 0);
      persistAlbums(nextList);
    },
    [persistAlbums]
  );

  const removeDownloadedAlbum = useCallback(
    async (albumId: string) => {
      const targetAlbum = downloadedAlbumsRef.current.find(a => a.id === albumId);
      if (!targetAlbum) return;

      for (const track of targetAlbum.tracks) {
        try {
          const file = getTrackFile(track.id, 'mp3');
          if (file.exists) file.delete();
          const legacy = getLegacyTrackFile(track.id, 'mp3');
          if (legacy.exists) legacy.delete();
        } catch (e) {
          // Ignored
        }
      }

      const trackIdsSet = new Set(targetAlbum.tracks.map(t => t.id));
      const newOfflineTracks = offlineTracksRef.current.filter(
        ot => !(trackIdsSet.has(ot.id) && ot.format === 'mp3')
      );
      await persistOfflineTracks(newOfflineTracks);

      const newDownloadedAlbums = downloadedAlbumsRef.current.filter(a => a.id !== albumId);
      await persistAlbums(newDownloadedAlbums);
    },
    [persistAlbums, persistOfflineTracks]
  );

  const getAlbumStatus = useCallback(
    (albumId: string) => {
      const album = downloadedAlbums.find(a => a.id === albumId);
      if (!album) {
        return { isDownloaded: false, status: 'none' as const, count: 0, total: 0 };
      }
      const count = album.downloadedTrackIds.length;
      const total = album.totalTracks;
      return {
        isDownloaded: count > 0,
        status: album.status,
        count,
        total,
      };
    },
    [downloadedAlbums]
  );

  const value = useMemo<OfflineContextType>(
    () => ({
      isOfflineOnly,
      setOfflineOnly,
      toggleOfflineOnly,
      offlineTracks,
      offlineMetadata,
      downloadedAlbums,
      downloadProgress,
      activeDownloads,
      albumProgress,
      lastDownloadError,
      downloadTrack,
      cancelTrackDownload,
      deleteTrack,
      downloadAlbum,
      cancelAlbumDownload,
      removeDownloadedAlbum,
      isDownloaded,
      isDownloading,
      getAlbumStatus,
      getLocalUri,
    }),
    [
      isOfflineOnly,
      setOfflineOnly,
      toggleOfflineOnly,
      offlineTracks,
      offlineMetadata,
      downloadedAlbums,
      downloadProgress,
      activeDownloads,
      albumProgress,
      lastDownloadError,
      downloadTrack,
      cancelTrackDownload,
      deleteTrack,
      downloadAlbum,
      cancelAlbumDownload,
      removeDownloadedAlbum,
      isDownloaded,
      isDownloading,
      getAlbumStatus,
      getLocalUri,
    ]
  );

  return <OfflineContext.Provider value={value}>{children}</OfflineContext.Provider>;
};

export const useOffline = () => {
  const context = useContext(OfflineContext);
  if (context === undefined) {
    throw new Error('useOffline must be used within an OfflineProvider');
  }
  return context;
};
