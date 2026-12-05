import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { BrandGradient } from './BrandGradient';
import { palette } from '../theme/colors';

interface JerryTunesLogoProps {
  size?: 'sm' | 'md' | 'lg';
  isDark?: boolean;
  showWordmark?: boolean;
}

export const JerryTunesLogo: React.FC<JerryTunesLogoProps> = ({
  size = 'md',
  isDark = true,
  showWordmark = true,
}) => {
  const badgeSize = size === 'sm' ? 28 : size === 'lg' ? 56 : 36;
  const barWidth = size === 'sm' ? 3.5 : size === 'lg' ? 6.5 : 4.5;
  const radius = size === 'sm' ? 8 : size === 'lg' ? 16 : 10;
  const fontSize = size === 'sm' ? 17 : size === 'lg' ? 30 : 21;

  return (
    <View style={[styles.container, size === 'lg' && styles.containerVertical]}>
      <BrandGradient
        horizontal={false}
        style={[
          styles.badge,
          {
            width: badgeSize,
            height: badgeSize,
            borderRadius: radius,
          },
        ]}
      >
        <View style={styles.barsRow}>
          <View
            style={[
              styles.bar,
              {
                width: barWidth,
                height: badgeSize * 0.34,
                borderRadius: barWidth / 2,
              },
            ]}
          />
          <View
            style={[
              styles.bar,
              {
                width: barWidth,
                height: badgeSize * 0.56,
                borderRadius: barWidth / 2,
              },
            ]}
          />
          <View
            style={[
              styles.bar,
              {
                width: barWidth,
                height: badgeSize * 0.42,
                borderRadius: barWidth / 2,
              },
            ]}
          />
        </View>
      </BrandGradient>

      {showWordmark && (
        <Text
          style={[
            styles.wordmark,
            {
              fontSize,
              color: isDark ? palette.white : '#111116',
              marginLeft: size === 'lg' ? 0 : 8,
              marginTop: size === 'lg' ? 14 : 0,
            },
          ]}
        >
          Jerry<Text style={{ color: palette.brandElectricViolet }}>Tunes</Text>
        </Text>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  containerVertical: {
    flexDirection: 'column',
  },
  badge: {
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: palette.brandRoyalPurple,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 6,
  },
  barsRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 2.5,
  },
  bar: {
    backgroundColor: palette.white,
  },
  wordmark: {
    fontWeight: '800',
    letterSpacing: -0.4,
  },
});
