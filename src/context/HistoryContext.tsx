import React, { createContext, useContext, useState, useEffect, useRef, useCallback, useMemo } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Track } from './AudioContext';

const HISTORY_KEY = '@JerryTunes_history';
const PLAY_EVENTS_KEY = '@JerryTunes_play_events';

export interface PlayEvent {
  trackId: string;
  timestamp: number;
  durationSec: number;
}

export interface PeriodStats {
  listened: string;
  streak: string;
  avg: string;
  bars: { day: string; h: number }[];
}

interface HistoryContextType {
  history: Track[];
  playEvents: PlayEvent[];
  addTrackToHistory: (track: Track) => Promise<void>;
  clearHistory: () => Promise<void>;
  getStatsForPeriod: (period: 'Week' | 'Month' | 'Year') => PeriodStats;
}

const HistoryContext = createContext<HistoryContextType | undefined>(undefined);

const parseDurationSeconds = (duration?: string): number => {
  if (!duration) return 210;
  const parts = duration.split(':').map(Number);
  if (parts.some(isNaN)) return 210;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 210;
};

const formatDurationReadable = (totalSeconds: number): string => {
  const totalMins = Math.round(totalSeconds / 60);
  if (totalMins < 60) return `${totalMins} min`;
  const hrs = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  return mins > 0 ? `${hrs} hr ${mins} min` : `${hrs} hr`;
};

const computeDayStreak = (events: PlayEvent[]): number => {
  if (events.length === 0) return 0;
  const dayKeys = new Set(
    events.map(e => {
      const d = new Date(e.timestamp);
      return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
    })
  );
  let streak = 0;
  const cursor = new Date();
  while (true) {
    const key = `${cursor.getFullYear()}-${cursor.getMonth()}-${cursor.getDate()}`;
    if (dayKeys.has(key)) {
      streak++;
      cursor.setDate(cursor.getDate() - 1);
    } else if (streak === 0) {
      // Allow streak ending yesterday if user hasn't played yet today
      cursor.setDate(cursor.getDate() - 1);
      const yKey = `${cursor.getFullYear()}-${cursor.getMonth()}-${cursor.getDate()}`;
      if (dayKeys.has(yKey)) {
        streak++;
        cursor.setDate(cursor.getDate() - 1);
      } else {
        break;
      }
    } else {
      break;
    }
  }
  return streak;
};

export const HistoryProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [history, setHistory] = useState<Track[]>([]);
  const [playEvents, setPlayEvents] = useState<PlayEvent[]>([]);
  const historyRef = useRef<Track[]>([]);
  const playEventsRef = useRef<PlayEvent[]>([]);

  useEffect(() => {
    loadHistory();
  }, []);

  const loadHistory = async () => {
    try {
      const [stored, storedEvents] = await Promise.all([
        AsyncStorage.getItem(HISTORY_KEY),
        AsyncStorage.getItem(PLAY_EVENTS_KEY),
      ]);
      if (stored) {
        const parsed = JSON.parse(stored) as Track[];
        historyRef.current = parsed;
        setHistory(parsed);
      }
      if (storedEvents) {
        const parsedEvents = JSON.parse(storedEvents) as PlayEvent[];
        playEventsRef.current = parsedEvents;
        setPlayEvents(parsedEvents);
      }
    } catch (e) {
      console.error('Failed to load history', e);
    }
  };

  const addTrackToHistory = useCallback(async (track: Track) => {
    try {
      const filtered = historyRef.current.filter(t => t.id !== track.id);
      const newHistory = [track, ...filtered].slice(0, 50);
      historyRef.current = newHistory;
      setHistory(newHistory);

      const newEvent: PlayEvent = {
        trackId: track.id,
        timestamp: Date.now(),
        durationSec: parseDurationSeconds(track.duration),
      };
      const newEvents = [newEvent, ...playEventsRef.current].slice(0, 500);
      playEventsRef.current = newEvents;
      setPlayEvents(newEvents);

      await Promise.all([
        AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(newHistory)),
        AsyncStorage.setItem(PLAY_EVENTS_KEY, JSON.stringify(newEvents)),
      ]);
    } catch (e) {
      console.error('Failed to save history', e);
    }
  }, []);

  const clearHistory = useCallback(async () => {
    try {
      historyRef.current = [];
      playEventsRef.current = [];
      setHistory([]);
      setPlayEvents([]);
      await Promise.all([
        AsyncStorage.removeItem(HISTORY_KEY),
        AsyncStorage.removeItem(PLAY_EVENTS_KEY),
      ]);
    } catch (e) {
      console.error('Failed to clear history', e);
    }
  }, []);

  const getStatsForPeriod = useCallback(
    (period: 'Week' | 'Month' | 'Year'): PeriodStats => {
      const now = Date.now();
      const dayMs = 24 * 60 * 60 * 1000;
      const streakDays = computeDayStreak(playEvents);
      const streakLabel = `${streakDays} ${streakDays === 1 ? 'day' : 'days'}`;

      if (period === 'Week') {
        const cutoff = now - 7 * dayMs;
        const recent = playEvents.filter(e => e.timestamp >= cutoff);
        const totalSec = recent.reduce((sum, e) => sum + e.durationSec, 0);
        const dayNames = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
        const buckets = new Array(7).fill(0);
        const todayStart = new Date();
        todayStart.setHours(0, 0, 0, 0);

        for (const ev of recent) {
          const evDate = new Date(ev.timestamp);
          evDate.setHours(0, 0, 0, 0);
          const diffDays = Math.floor((todayStart.getTime() - evDate.getTime()) / dayMs);
          if (diffDays >= 0 && diffDays < 7) {
            buckets[6 - diffDays] += ev.durationSec;
          }
        }
        const maxBucket = Math.max(...buckets, 1);
        const bars = buckets.map((sec, idx) => {
          const d = new Date(todayStart.getTime() - (6 - idx) * dayMs);
          return {
            day: dayNames[d.getDay()],
            h: sec > 0 ? Math.max(8, Math.round((sec / maxBucket) * 100)) : 4,
          };
        });

        return {
          listened: formatDurationReadable(totalSec),
          streak: streakLabel,
          avg: `Average ${Math.round(totalSec / 60 / 7)} min a day`,
          bars,
        };
      }

      if (period === 'Month') {
        const cutoff = now - 28 * dayMs;
        const recent = playEvents.filter(e => e.timestamp >= cutoff);
        const totalSec = recent.reduce((sum, e) => sum + e.durationSec, 0);
        const buckets = [0, 0, 0, 0];
        for (const ev of recent) {
          const weekIdx = Math.min(3, Math.floor((now - ev.timestamp) / (7 * dayMs)));
          buckets[3 - weekIdx] += ev.durationSec;
        }
        const maxBucket = Math.max(...buckets, 1);
        return {
          listened: formatDurationReadable(totalSec),
          streak: streakLabel,
          avg: `Average ${Math.round(totalSec / 60 / 28)} min a day`,
          bars: buckets.map((sec, idx) => ({
            day: `W${idx + 1}`,
            h: sec > 0 ? Math.max(8, Math.round((sec / maxBucket) * 100)) : 4,
          })),
        };
      }

      const cutoff = now - 365 * dayMs;
      const recent = playEvents.filter(e => e.timestamp >= cutoff);
      const totalSec = recent.reduce((sum, e) => sum + e.durationSec, 0);
      const buckets = [0, 0, 0, 0];
      for (const ev of recent) {
        const month = new Date(ev.timestamp).getMonth();
        buckets[Math.floor(month / 3)] += ev.durationSec;
      }
      const maxBucket = Math.max(...buckets, 1);
      return {
        listened: formatDurationReadable(totalSec),
        streak: streakLabel,
        avg: `Average ${Math.round(totalSec / 60 / 365)} min a day`,
        bars: buckets.map((sec, idx) => ({
          day: `Q${idx + 1}`,
          h: sec > 0 ? Math.max(8, Math.round((sec / maxBucket) * 100)) : 4,
        })),
      };
    },
    [playEvents]
  );

  const value = useMemo(
    () => ({ history, playEvents, addTrackToHistory, clearHistory, getStatsForPeriod }),
    [history, playEvents, addTrackToHistory, clearHistory, getStatsForPeriod]
  );

  return <HistoryContext.Provider value={value}>{children}</HistoryContext.Provider>;
};

export const useHistory = () => {
  const context = useContext(HistoryContext);
  if (context === undefined) {
    throw new Error('useHistory must be used within a HistoryProvider');
  }
  return context;
};
