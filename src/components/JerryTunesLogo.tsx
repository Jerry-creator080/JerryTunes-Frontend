import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  Easing,
  Platform,
  AccessibilityInfo,
} from 'react-native';
import MaskedView from '@react-native-masked-view/masked-view';
import { LinearGradient } from 'expo-linear-gradient';
import { palette } from '../theme/colors';
import { typography } from '../theme/typography';

const NativeMaskedView = MaskedView as unknown as React.ComponentType<any>;

export type JerryTunesLogoSize = 'sm' | 'header' | 'md' | 'lg' | 'hero';

interface JerryTunesLogoProps {
  size?: JerryTunesLogoSize;
  isDark?: boolean;
  /**
   * When true, renders with dark #000000 "Jerry" lettering for light surfaces
   * (e.g., on the light launch canvas).
   */
  forceLightSurface?: boolean;
  /**
   * Plays a subtle glossy light sweep across the "Tunes" gradient lettering.
   */
  animateSweep?: boolean;
  /**
   * Optional animated opacity drivers for choreographed launch sequences.
   */
  jerryOpacity?: Animated.AnimatedInterpolation<number> | Animated.Value;
  tunesOpacity?: Animated.AnimatedInterpolation<number> | Animated.Value;
  sweepProgress?: Animated.Value;
}

const SIZE_METRICS: Record<
  JerryTunesLogoSize,
  { fontSize: number; lineHeight: number; letterSpacing: number }
> = {
  sm: { fontSize: 18, lineHeight: 23, letterSpacing: -0.2 },
  header: { fontSize: 23, lineHeight: 28, letterSpacing: -0.35 },
  md: { fontSize: 25, lineHeight: 30, letterSpacing: -0.35 },
  lg: { fontSize: 33, lineHeight: 39, letterSpacing: -0.4 },
  hero: { fontSize: 44, lineHeight: 52, letterSpacing: -0.5 },
};

export const JerryTunesLogo: React.FC<JerryTunesLogoProps> = ({
  size = 'md',
  isDark = false,
  forceLightSurface = false,
  animateSweep = false,
  jerryOpacity,
  tunesOpacity,
  sweepProgress,
}) => {
  const metrics = SIZE_METRICS[size];
  const internalSweep = useRef(new Animated.Value(0)).current;
  const activeSweep = sweepProgress || internalSweep;

  useEffect(() => {
    if (!animateSweep || sweepProgress) return;
    let isMounted = true;
    AccessibilityInfo.isReduceMotionEnabled().then((reduced) => {
      if (!isMounted || reduced) return;
      internalSweep.setValue(0);
      Animated.timing(internalSweep, {
        toValue: 1,
        duration: 720,
        delay: 140,
        easing: Easing.bezier(0.25, 0.1, 0.25, 1),
        useNativeDriver: true,
      }).start();
    });
    return () => {
      isMounted = false;
    };
  }, [animateSweep, sweepProgress, internalSweep]);

  const baseTextStyle = {
    fontFamily: typography.brandFontFamily,
    fontWeight: typography.brandFontWeight,
    fontSize: metrics.fontSize,
    lineHeight: metrics.lineHeight,
    letterSpacing: metrics.letterSpacing,
    includeFontPadding: false,
  };

  const sweepWidth = metrics.fontSize * 3.4;
  const sweepTranslateX = activeSweep.interpolate({
    inputRange: [0, 1],
    outputRange: [-sweepWidth * 0.85, sweepWidth * 1.15],
  });

  const renderTunesGradient = () => {
    if (Platform.OS === 'web') {
      return (
        <Text
          style={[
            baseTextStyle,
            {
              color: palette.brandPinkMiddle,
              // Web CSS gradient text fallback
              backgroundImage: `linear-gradient(90deg, ${palette.brandPinkStart} 0%, ${palette.brandPinkMiddle} 50%, ${palette.brandPinkEnd} 100%)`,
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
            } as any,
          ]}
        >
          Tunes
        </Text>
      );
    }

    return (
      <NativeMaskedView
        style={styles.maskedWrap}
        maskElement={
          <View style={styles.maskTextContainer}>
            <Text style={[baseTextStyle, styles.tunesPad, { color: palette.brandLogoBlack }]}>Tunes</Text>
          </View>
        }
      >
        {/* Sizing spacer ensures exact glyph bounding box & baseline alignment on Android */}
        <Text style={[baseTextStyle, styles.tunesPad, styles.invisibleSpacer]}>Tunes</Text>

        {/* Exact three-stop pink-to-magenta horizontal gradient */}
        <LinearGradient
          colors={palette.brandGradient}
          locations={palette.brandGradientLocations}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={StyleSheet.absoluteFill}
        />

        {/* Subtle Liquid Glass top-to-bottom specular reflection */}
        <LinearGradient
          colors={[
            'rgba(255, 255, 255, 0.40)',
            'rgba(255, 255, 255, 0.10)',
            'rgba(255, 255, 255, 0.00)',
            'rgba(255, 255, 255, 0.14)',
          ]}
          locations={[0, 0.34, 0.58, 1]}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          style={StyleSheet.absoluteFill}
        />

        {/* Optional glossy light sweep clipped to Tunes lettering */}
        {(animateSweep || sweepProgress) && (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.sweepTrack,
              {
                width: sweepWidth,
                transform: [{ translateX: sweepTranslateX }, { rotate: '18deg' }],
              },
            ]}
          >
            <LinearGradient
              colors={[
                'rgba(255, 255, 255, 0.00)',
                'rgba(255, 255, 255, 0.56)',
                'rgba(255, 255, 255, 0.22)',
                'rgba(255, 255, 255, 0.00)',
              ]}
              locations={[0, 0.45, 0.62, 1]}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 1, y: 0.5 }}
              style={StyleSheet.absoluteFill}
            />
          </Animated.View>
        )}
      </NativeMaskedView>
    );
  };

  const jerryColor =
    isDark && !forceLightSurface ? '#FFFFFF' : palette.brandLogoBlack;

  return (
    <View style={styles.wordmarkRow}>
      <Animated.Text
        style={[
          baseTextStyle,
          styles.jerryPad,
          { color: jerryColor },
          jerryOpacity ? { opacity: jerryOpacity } : null,
        ]}
      >
        Jerry
      </Animated.Text>
      <Animated.View style={[styles.tunesContainer, tunesOpacity ? { opacity: tunesOpacity } : null]}>
        {renderTunesGradient()}
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  wordmarkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
  },
  jerryPad: {
    paddingRight: 2,
  },
  tunesPad: {
    paddingRight: 4,
  },
  tunesContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
  },
  maskedWrap: {
    position: 'relative',
    overflow: 'hidden',
  },
  maskTextContainer: {
    backgroundColor: 'transparent',
    justifyContent: 'center',
  },
  invisibleSpacer: {
    opacity: 0,
  },
  sweepTrack: {
    position: 'absolute',
    top: -14,
    bottom: -14,
    left: 0,
  },
});
