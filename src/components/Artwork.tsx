import React, { useState, useEffect } from 'react';
import { View, Image, StyleSheet, StyleProp, ImageStyle, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/useTheme';

interface ArtworkProps {
  url?: string | null;
  size?: number;
  style?: StyleProp<ViewStyle>;
  iconName?: keyof typeof Ionicons.glyphMap;
}

export function normalizeArtworkUrl(rawUrl?: string | null): string | undefined {
  if (!rawUrl || typeof rawUrl !== 'string') return undefined;
  const trimmed = rawUrl.trim();
  if (!trimmed) return undefined;
  if (
    /^http:\/\/(lh\d+\.googleusercontent\.com|i\.ytimg\.com|yt\d+\.ggpht\.com|is\d+-ssl\.mzstatic\.com)/i.test(
      trimmed
    )
  ) {
    return trimmed.replace(/^http:\/\//i, 'https://');
  }
  return trimmed;
}

export const Artwork: React.FC<ArtworkProps> = ({
  url,
  size = 60,
  style,
  iconName = 'musical-notes',
}) => {
  const { colors, radius, isDark } = useTheme();
  const normalizedUrl = normalizeArtworkUrl(url);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [normalizedUrl]);

  const flatStyle = StyleSheet.flatten(style) || {};
  const resolvedRadius =
    typeof flatStyle.borderRadius === 'number' ? flatStyle.borderRadius : radius.md;

  return (
    <View
      style={[
        styles.container,
        {
          width: size,
          height: size,
          backgroundColor: colors.surfaceElevated,
          borderRadius: resolvedRadius,
        },
        style,
      ]}
    >
      {normalizedUrl && !hasError ? (
        <Image
          source={{ uri: normalizedUrl }}
          style={[styles.image, { borderRadius: resolvedRadius } as ImageStyle]}
          onError={() => setHasError(true)}
        />
      ) : (
        <Ionicons
          name={iconName}
          size={Math.max(16, Math.round(size * 0.42))}
          color={isDark ? colors.primarySoft : colors.primaryDark}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  image: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
});
