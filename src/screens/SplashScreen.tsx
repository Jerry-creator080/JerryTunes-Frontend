import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Animated, Easing, ActivityIndicator } from 'react-native';
import { useThemeContext } from '../context/ThemeContext';
import { palette } from '../theme/colors';
import { JerryTunesLogo } from '../components/JerryTunesLogo';
import { BrandGradient } from '../components/BrandGradient';

export const SplashScreen = () => {
  const { isDark } = useThemeContext();
  const scaleValue = useRef(new Animated.Value(0.86)).current;
  const opacityValue = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(opacityValue, {
        toValue: 1,
        duration: 700,
        useNativeDriver: true,
        easing: Easing.out(Easing.ease),
      }),
      Animated.timing(scaleValue, {
        toValue: 1,
        duration: 700,
        useNativeDriver: true,
        easing: Easing.out(Easing.back(1.15)),
      }),
    ]).start();
  }, [opacityValue, scaleValue]);

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: isDark ? palette.nearBlack : palette.offWhite },
      ]}
    >
      <BrandGradient subtle horizontal={false} style={styles.ambientGlow} />
      <Animated.View
        style={[
          styles.logoContainer,
          { opacity: opacityValue, transform: [{ scale: scaleValue }] },
        ]}
      >
        <JerryTunesLogo size="lg" isDark={isDark} />
        <Text
          style={[
            styles.tagline,
            { color: isDark ? palette.gray : palette.darkGray },
          ]}
        >
          Music, video & offline freedom
        </Text>
        <ActivityIndicator
          size="small"
          color={palette.brandElectricViolet}
          style={styles.spinner}
        />
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  ambientGlow: {
    position: 'absolute',
    width: 320,
    height: 320,
    borderRadius: 160,
    opacity: 0.45,
  },
  logoContainer: {
    alignItems: 'center',
  },
  tagline: {
    fontSize: 13,
    fontWeight: '500',
    marginTop: 8,
    letterSpacing: 0.3,
  },
  spinner: {
    marginTop: 28,
  },
});
