import React, { createContext, useContext, useState, useEffect, useRef, useCallback, useMemo } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Track } from './AudioContext';

const FAVORITES_KEY = '@JerryTunes_favorites';
const PLAYLISTS_KEY = '@JerryTunes_playlists';

export interface Playlist {
  id: string;
  name: string;
  tracks: Track[];
}

interface LibraryContextType {
  favorites: Track[];
  toggleFavorite: (track: Track) => Promise<boolean>;
  isFavorite: (trackId?: string | null) => boolean;

  playlists: Playlist[];
  createPlaylist: (name: string) => Promise<void>;
  renamePlaylist: (id: string, name: string) => Promise<void>;
  deletePlaylist: (id: string) => Promise<void>;
  addTrackToPlaylist: (playlistId: string, track: Track) => Promise<void>;
  removeTrackFromPlaylist: (playlistId: string, trackId: string) => Promise<void>;
  importLibraryBackup: (rawJson: string) => Promise<{ favoritesAdded: number; playlistsAdded: number }>;
}

const LibraryContext = createContext<LibraryContextType | undefined>(undefined);

export const LibraryProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [favorites, setFavorites] = useState<Track[]>([]);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);

  const favoritesRef = useRef<Track[]>([]);
  const playlistsRef = useRef<Playlist[]>([]);

  useEffect(() => {
    loadLibrary();
  }, []);

  const loadLibrary = async () => {
    try {
      const [storedFavs, storedPlaylists] = await Promise.all([
        AsyncStorage.getItem(FAVORITES_KEY),
        AsyncStorage.getItem(PLAYLISTS_KEY),
      ]);
      if (storedFavs) {
        const parsedFavs = JSON.parse(storedFavs) as Track[];
        favoritesRef.current = parsedFavs;
        setFavorites(parsedFavs);
      }
      if (storedPlaylists) {
        const parsedPlaylists = JSON.parse(storedPlaylists) as Playlist[];
        playlistsRef.current = parsedPlaylists;
        setPlaylists(parsedPlaylists);
      }
    } catch (e) {
      console.error('Failed to load library', e);
    }
  };

  const toggleFavorite = useCallback(async (track: Track): Promise<boolean> => {
    if (!track?.id) return false;
    try {
      const current = favoritesRef.current;
      const exists = current.some(f => f.id === track.id);
      const nextFavorites = exists
        ? current.filter(f => f.id !== track.id)
        : [
            {
              id: track.id,
              title: track.title || 'Unknown Title',
              artist: track.artist || 'Unknown Artist',
              channelId: track.channelId,
              album: track.album || '',
              trackNumber: track.trackNumber,
              duration: track.duration || '',
              artworkUrl: track.artworkUrl,
              audioUrl: track.audioUrl,
            },
            ...current,
          ];

      favoritesRef.current = nextFavorites;
      setFavorites(nextFavorites);
      await AsyncStorage.setItem(FAVORITES_KEY, JSON.stringify(nextFavorites));
      return !exists;
    } catch (e) {
      console.error('Failed to save favorites', e);
      return favoritesRef.current.some(f => f.id === track.id);
    }
  }, []);

  const isFavorite = useCallback(
    (trackId?: string | null): boolean => {
      if (!trackId) return false;
      return favorites.some(f => f.id === trackId);
    },
    [favorites]
  );

  const savePlaylists = useCallback(async (newPlaylists: Playlist[]) => {
    playlistsRef.current = newPlaylists;
    setPlaylists(newPlaylists);
    await AsyncStorage.setItem(PLAYLISTS_KEY, JSON.stringify(newPlaylists));
  }, []);

  const createPlaylist = useCallback(
    async (name: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      const newPlaylist: Playlist = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: trimmed,
        tracks: [],
      };
      await savePlaylists([...playlistsRef.current, newPlaylist]);
    },
    [savePlaylists]
  );

  const renamePlaylist = useCallback(
    async (id: string, name: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      await savePlaylists(
        playlistsRef.current.map(p => (p.id === id ? { ...p, name: trimmed } : p))
      );
    },
    [savePlaylists]
  );

  const deletePlaylist = useCallback(
    async (id: string) => {
      await savePlaylists(playlistsRef.current.filter(p => p.id !== id));
    },
    [savePlaylists]
  );

  const addTrackToPlaylist = useCallback(
    async (playlistId: string, track: Track) => {
      const newPlaylists = playlistsRef.current.map(p => {
        if (p.id === playlistId && !p.tracks.some(t => t.id === track.id)) {
          return { ...p, tracks: [...p.tracks, track] };
        }
        return p;
      });
      await savePlaylists(newPlaylists);
    },
    [savePlaylists]
  );

  const removeTrackFromPlaylist = useCallback(
    async (playlistId: string, trackId: string) => {
      const newPlaylists = playlistsRef.current.map(p => {
        if (p.id === playlistId) {
          return { ...p, tracks: p.tracks.filter(t => t.id !== trackId) };
        }
        return p;
      });
      await savePlaylists(newPlaylists);
    },
    [savePlaylists]
  );

  const importLibraryBackup = useCallback(
    async (rawJson: string): Promise<{ favoritesAdded: number; playlistsAdded: number }> => {
      const parsed = JSON.parse(rawJson);
      if (!parsed || typeof parsed !== 'object') {
        throw new Error('Invalid backup format.');
      }

      let favoritesAdded = 0;
      let playlistsAdded = 0;

      if (Array.isArray(parsed.favorites)) {
        const existingIds = new Set(favoritesRef.current.map(f => f.id));
        const validNewFavs: Track[] = parsed.favorites.filter(
          (t: any) => t && typeof t.id === 'string' && typeof t.title === 'string' && !existingIds.has(t.id)
        );
        if (validNewFavs.length > 0) {
          const nextFavs = [...validNewFavs, ...favoritesRef.current];
          favoritesRef.current = nextFavs;
          setFavorites(nextFavs);
          await AsyncStorage.setItem(FAVORITES_KEY, JSON.stringify(nextFavs));
          favoritesAdded = validNewFavs.length;
        }
      }

      if (Array.isArray(parsed.playlists)) {
        const existingPlNames = new Set(playlistsRef.current.map(p => p.name.toLowerCase()));
        const validNewPlaylists: Playlist[] = parsed.playlists
          .filter(
            (p: any) =>
              p &&
              typeof p.name === 'string' &&
              p.name.trim().length > 0 &&
              Array.isArray(p.tracks) &&
              !existingPlNames.has(p.name.trim().toLowerCase())
          )
          .map((p: any) => ({
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            name: p.name.trim(),
            tracks: p.tracks.filter((t: any) => t && typeof t.id === 'string' && typeof t.title === 'string'),
          }));

        if (validNewPlaylists.length > 0) {
          await savePlaylists([...playlistsRef.current, ...validNewPlaylists]);
          playlistsAdded = validNewPlaylists.length;
        }
      }

      return { favoritesAdded, playlistsAdded };
    },
    [savePlaylists]
  );

  const value = useMemo<LibraryContextType>(
    () => ({
      favorites,
      toggleFavorite,
      isFavorite,
      playlists,
      createPlaylist,
      renamePlaylist,
      deletePlaylist,
      addTrackToPlaylist,
      removeTrackFromPlaylist,
      importLibraryBackup,
    }),
    [
      favorites,
      toggleFavorite,
      isFavorite,
      playlists,
      createPlaylist,
      renamePlaylist,
      deletePlaylist,
      addTrackToPlaylist,
      removeTrackFromPlaylist,
      importLibraryBackup,
    ]
  );

  return <LibraryContext.Provider value={value}>{children}</LibraryContext.Provider>;
};

export const useLibrary = () => {
  const context = useContext(LibraryContext);
  if (context === undefined) {
    throw new Error('useLibrary must be used within a LibraryProvider');
  }
  return context;
};
