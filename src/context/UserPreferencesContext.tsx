import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { CountryOption } from '../data/personalizationData';

const USER_PREFS_KEY = '@JerryTunes_user_preferences';

export interface UserPreferencesState {
  hasCompletedOnboarding: boolean;
  country: CountryOption | null;
  musicLanguages: string[];
  musicGenres: string[];
}

interface UserPreferencesContextType extends UserPreferencesState {
  isPreferencesLoaded: boolean;
  completeOnboarding: (prefs: {
    country: CountryOption | null;
    musicLanguages: string[];
    musicGenres: string[];
  }) => Promise<void>;
  updatePreferences: (
    partial: Partial<Omit<UserPreferencesState, 'hasCompletedOnboarding'>> & {
      hasCompletedOnboarding?: boolean;
    }
  ) => Promise<void>;
  resetOnboarding: () => Promise<void>;
}

const DEFAULT_PREFS: UserPreferencesState = {
  hasCompletedOnboarding: false,
  country: null,
  musicLanguages: [],
  musicGenres: [],
};

const UserPreferencesContext = createContext<UserPreferencesContextType | undefined>(undefined);

export const UserPreferencesProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [prefs, setPrefs] = useState<UserPreferencesState>(DEFAULT_PREFS);
  const [isPreferencesLoaded, setIsPreferencesLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(USER_PREFS_KEY)
      .then((raw) => {
        if (!active) return;
        if (raw) {
          const parsed = JSON.parse(raw);
          setPrefs({
            hasCompletedOnboarding: Boolean(parsed?.hasCompletedOnboarding),
            country: parsed?.country?.code ? parsed.country : null,
            musicLanguages: Array.isArray(parsed?.musicLanguages) ? parsed.musicLanguages : [],
            musicGenres: Array.isArray(parsed?.musicGenres) ? parsed.musicGenres : [],
          });
        }
      })
      .catch(() => {
        // Use defaults
      })
      .finally(() => {
        if (active) setIsPreferencesLoaded(true);
      });

    return () => {
      active = false;
    };
  }, []);

  const persist = useCallback(async (next: UserPreferencesState) => {
    setPrefs(next);
    try {
      await AsyncStorage.setItem(USER_PREFS_KEY, JSON.stringify(next));
    } catch (e) {
      console.error('[UserPreferences] Failed to save:', e);
    }
  }, []);

  const completeOnboarding = useCallback(
    async (incoming: {
      country: CountryOption | null;
      musicLanguages: string[];
      musicGenres: string[];
    }) => {
      await persist({
        hasCompletedOnboarding: true,
        country: incoming.country,
        musicLanguages: incoming.musicLanguages,
        musicGenres: incoming.musicGenres,
      });
    },
    [persist]
  );

  const updatePreferences = useCallback(
    async (
      partial: Partial<Omit<UserPreferencesState, 'hasCompletedOnboarding'>> & {
        hasCompletedOnboarding?: boolean;
      }
    ) => {
      setPrefs((prev) => {
        const next: UserPreferencesState = {
          hasCompletedOnboarding:
            partial.hasCompletedOnboarding !== undefined
              ? partial.hasCompletedOnboarding
              : prev.hasCompletedOnboarding,
          country: partial.country !== undefined ? partial.country : prev.country,
          musicLanguages:
            partial.musicLanguages !== undefined ? partial.musicLanguages : prev.musicLanguages,
          musicGenres: partial.musicGenres !== undefined ? partial.musicGenres : prev.musicGenres,
        };
        AsyncStorage.setItem(USER_PREFS_KEY, JSON.stringify(next)).catch(() => {});
        return next;
      });
    },
    []
  );

  const resetOnboarding = useCallback(async () => {
    await persist(DEFAULT_PREFS);
  }, [persist]);

  const value = useMemo<UserPreferencesContextType>(
    () => ({
      ...prefs,
      isPreferencesLoaded,
      completeOnboarding,
      updatePreferences,
      resetOnboarding,
    }),
    [prefs, isPreferencesLoaded, completeOnboarding, updatePreferences, resetOnboarding]
  );

  return (
    <UserPreferencesContext.Provider value={value}>
      {children}
    </UserPreferencesContext.Provider>
  );
};

export const useUserPreferences = () => {
  const ctx = useContext(UserPreferencesContext);
  if (!ctx) {
    throw new Error('useUserPreferences must be used within a UserPreferencesProvider');
  }
  return ctx;
};

