import React, { createContext, useContext, useState, useEffect } from 'react';
import { useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

export type ThemePreference = 'light' | 'dark' | 'system';
export type ThemeStyle = 'classic' | 'ios' | 'macos' | 'liquid_glass';

export interface GlassTokens {
  backgroundColor: string;
  borderColor: string;
  borderWidth: number;
  shadowColor: string;
  shadowOffset: { width: number; height: number };
  shadowOpacity: number;
  shadowRadius: number;
  elevation: number;
}

interface ThemeContextType {
  themePreference: ThemePreference;
  setThemePreference: (pref: ThemePreference) => Promise<void>;
  themeStyle: ThemeStyle;
  setThemeStyle: (style: ThemeStyle) => Promise<void>;
  glassOpacity: number;
  setGlassOpacity: (opacity: number) => Promise<void>;
  isDark: boolean;
  getGlassStyle: (variant?: 'card' | 'bar' | 'modal' | 'pill') => GlassTokens;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

const THEME_PREF_KEY = '@JerryTunes_theme_pref';
const THEME_STYLE_KEY = '@JerryTunes_theme_style';
const GLASS_OPACITY_KEY = '@JerryTunes_glass_opacity';

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const systemScheme = useColorScheme();
  const [themePreference, setPref] = useState<ThemePreference>('dark');
  const [themeStyle, setThemeStyleState] = useState<ThemeStyle>('liquid_glass');
  const [glassOpacity, setGlassOpacityState] = useState<number>(0.78);

  useEffect(() => {
    loadThemeSettings();
  }, []);

  const loadThemeSettings = async () => {
    try {
      const [storedPref, storedStyle, storedOpacity] = await Promise.all([
        AsyncStorage.getItem(THEME_PREF_KEY),
        AsyncStorage.getItem(THEME_STYLE_KEY),
        AsyncStorage.getItem(GLASS_OPACITY_KEY),
      ]);

      if (storedPref === 'light' || storedPref === 'dark' || storedPref === 'system') {
        setPref(storedPref);
      }
      if (storedStyle === 'classic' || storedStyle === 'ios' || storedStyle === 'macos' || storedStyle === 'liquid_glass') {
        setThemeStyleState(storedStyle);
      }
      if (storedOpacity !== null) {
        const parsed = parseFloat(storedOpacity);
        if (!isNaN(parsed) && parsed >= 0.2 && parsed <= 1.0) {
          setGlassOpacityState(parsed);
        }
      }
    } catch (e) {
      console.error('Failed to load theme settings', e);
    }
  };

  const setThemePreference = async (pref: ThemePreference) => {
    try {
      setPref(pref);
      await AsyncStorage.setItem(THEME_PREF_KEY, pref);
    } catch (e) {
      console.error('Failed to save theme preference', e);
    }
  };

  const setThemeStyle = async (style: ThemeStyle) => {
    try {
      setThemeStyleState(style);
      await AsyncStorage.setItem(THEME_STYLE_KEY, style);
    } catch (e) {
      console.error('Failed to save theme style', e);
    }
  };

  const setGlassOpacity = async (opacity: number) => {
    try {
      const clamped = Math.max(0.2, Math.min(1.0, opacity));
      setGlassOpacityState(clamped);
      await AsyncStorage.setItem(GLASS_OPACITY_KEY, clamped.toString());
    } catch (e) {
      console.error('Failed to save glass opacity', e);
    }
  };

  const isDark = themePreference === 'system' ? systemScheme === 'dark' : themePreference === 'dark';

  const getGlassStyle = (variant: 'card' | 'bar' | 'modal' | 'pill' = 'card'): GlassTokens => {
    const op = glassOpacity;

    if (themeStyle === 'classic') {
      return {
        backgroundColor: isDark ? '#18151F' : '#FFFFFF',
        borderColor: isDark ? 'rgba(255, 255, 255, 0.10)' : 'rgba(14, 12, 18, 0.08)',
        borderWidth: 0.75,
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: isDark ? 0.35 : 0.08,
        shadowRadius: 8,
        elevation: 6,
      };
    }

    if (themeStyle === 'ios') {
      const bgAlpha = Math.max(0.70, op * 0.94);
      return {
        backgroundColor: isDark
          ? `rgba(22, 19, 28, ${bgAlpha})`
          : `rgba(255, 255, 255, ${bgAlpha})`,
        borderColor: isDark
          ? `rgba(255, 255, 255, ${0.12 * op + 0.04})`
          : `rgba(14, 12, 18, ${0.07 * op + 0.03})`,
        borderWidth: 0.75,
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: isDark ? 0.38 : 0.08,
        shadowRadius: 14,
        elevation: 8,
      };
    }

    if (themeStyle === 'macos') {
      const bgAlpha = Math.max(0.75, op * 0.96);
      return {
        backgroundColor: isDark
          ? `rgba(18, 16, 24, ${bgAlpha})`
          : `rgba(248, 244, 250, ${bgAlpha})`,
        borderColor: isDark
          ? `rgba(255, 255, 255, ${0.15 * op + 0.05})`
          : `rgba(14, 12, 18, ${0.10 * op + 0.03})`,
        borderWidth: 0.75,
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: isDark ? 0.44 : 0.1,
        shadowRadius: 16,
        elevation: 10,
      };
    }

    // Default: 'liquid_glass'
    const barBoost = variant === 'bar' || variant === 'modal' ? Math.min(0.95, op + 0.14) : op;
    const bgBase = isDark ? '22, 18, 29' : '255, 255, 255';
    const borderColor = isDark
      ? `rgba(255, 255, 255, ${Math.min(0.24, 0.11 * op + 0.06)})`
      : `rgba(217, 72, 221, ${Math.min(0.20, 0.10 * op + 0.05)})`;

    return {
      backgroundColor: `rgba(${bgBase}, ${barBoost})`,
      borderColor,
      borderWidth: 0.75,
      shadowColor: isDark ? '#000000' : '#4A2B4F',
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: isDark ? 0.50 * op : 0.12 * op,
      shadowRadius: 18,
      elevation: 12,
    };
  };

  return (
    <ThemeContext.Provider
      value={{
        themePreference,
        setThemePreference,
        themeStyle,
        setThemeStyle,
        glassOpacity,
        setGlassOpacity,
        isDark,
        getGlassStyle,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export const useThemeContext = () => {
  const context = useContext(ThemeContext);
  if (context === undefined) {
    throw new Error('useThemeContext must be used within a ThemeProvider');
  }
  return context;
};
