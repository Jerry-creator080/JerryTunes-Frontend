import React, { useEffect, useRef } from 'react';
import {
  View,
  StyleSheet,
  Animated,
  Easing,
  AccessibilityInfo,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { palette } from '../theme/colors';
import { JerryTunesLogo } from '../components/JerryTunesLogo';

interface SplashScreenProps {
  onComplete?: () => void;
}

/**
 * Apple Music-inspired JerryTunes animated launch experience.
 *
 * Timeline (~1.45s standard, ~0.75s reduced-motion):
 *   0ms – 420ms:  Clean pearl-white launch stage, wordmark scales 94% -> 100%, "Jerry" fades in (#000000).
 *   180ms – 650ms: "Tunes" smoothly reveals its 3-stop pink-to-magenta gradient.
 *   460ms – 1080ms: Glossy Liquid Glass light sweep glides across "Tunes".
 *   1140ms – 1460ms: Launch stage fades smoothly into the mounted Home screen.
 */
export const SplashScreen: React.FC<SplashScreenProps> = ({ onComplete }) => {
  const containerOpacity = useRef(new Animated.Value(1)).current;
  const containerScale = useRef(new Animated.Value(1)).current;
  const logoScale = useRef(new Animated.Value(0.94)).current;
  const jerryOpacity = useRef(new Animated.Value(0)).current;
  const tunesOpacity = useRef(new Animated.Value(0)).current;
  const sweepProgress = useRef(new Animated.Value(0)).current;
  const mistOpacity = useRef(new Animated.Value(0)).current;
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    let isCancelled = false;
    let runningAnim: Animated.CompositeAnimation | null = null;

    const runSequence = async () => {
      let reduced = false;
      try {
        reduced = await AccessibilityInfo.isReduceMotionEnabled();
      } catch {
        reduced = false;
      }
      if (isCancelled) return;

      if (reduced) {
        logoScale.setValue(1);
        sweepProgress.setValue(1);
        runningAnim = Animated.sequence([
          Animated.parallel([
            Animated.timing(jerryOpacity, {
              toValue: 1,
              duration: 240,
              useNativeDriver: true,
            }),
            Animated.timing(tunesOpacity, {
              toValue: 1,
              duration: 240,
              useNativeDriver: true,
            }),
            Animated.timing(mistOpacity, {
              toValue: 1,
              duration: 240,
              useNativeDriver: true,
            }),
          ]),
          Animated.delay(380),
          Animated.timing(containerOpacity, {
            toValue: 0,
            duration: 240,
            useNativeDriver: true,
          }),
        ]);
      } else {
        const easeOut = Easing.bezier(0.22, 1, 0.36, 1);
        const sweepEase = Easing.bezier(0.25, 0.1, 0.25, 1);

        runningAnim = Animated.sequence([
          // Brief pause lets Android native splash finish fading out cleanly
          Animated.delay(140),
          Animated.parallel([
            // Ambient pink/magenta mist gently appears
            Animated.timing(mistOpacity, {
              toValue: 1,
              duration: 460,
              easing: easeOut,
              useNativeDriver: true,
            }),
            // Wordmark settles from 94% to 100%
            Animated.timing(logoScale, {
              toValue: 1,
              duration: 580,
              easing: easeOut,
              useNativeDriver: true,
            }),
            // "Jerry" fades cleanly in pure black
            Animated.timing(jerryOpacity, {
              toValue: 1,
              duration: 340,
              easing: easeOut,
              useNativeDriver: true,
            }),
            // "Tunes" gradient reveals smoothly right after
            Animated.sequence([
              Animated.delay(140),
              Animated.timing(tunesOpacity, {
                toValue: 1,
                duration: 420,
                easing: easeOut,
                useNativeDriver: true,
              }),
            ]),
            // Soft glossy light sweep across "Tunes"
            Animated.sequence([
              Animated.delay(420),
              Animated.timing(sweepProgress, {
                toValue: 1,
                duration: 580,
                easing: sweepEase,
                useNativeDriver: true,
              }),
            ]),
          ]),
          // Brief intentional settle before transitioning into Home
          Animated.delay(80),
          Animated.parallel([
            Animated.timing(containerOpacity, {
              toValue: 0,
              duration: 300,
              easing: easeOut,
              useNativeDriver: true,
            }),
            Animated.timing(containerScale, {
              toValue: 1.025,
              duration: 300,
              easing: easeOut,
              useNativeDriver: true,
            }),
          ]),
        ]);
      }

      runningAnim.start(({ finished }) => {
        if (!isCancelled && finished && onCompleteRef.current) {
          onCompleteRef.current();
        }
      });
    };

    runSequence();

    // Hard safety fallback in case animation callback is interrupted
    const safetyTimer = setTimeout(() => {
      if (!isCancelled && onCompleteRef.current) {
        onCompleteRef.current();
      }
    }, 2200);

    return () => {
      isCancelled = true;
      clearTimeout(safetyTimer);
      if (runningAnim) runningAnim.stop();
    };
  }, [containerOpacity, containerScale, jerryOpacity, logoScale, mistOpacity, sweepProgress, tunesOpacity]);

  return (
    <Animated.View
      pointerEvents="auto"
      style={[
        styles.overlay,
        {
          opacity: containerOpacity,
          transform: [{ scale: containerScale }],
        },
      ]}
    >
      {/* Clean pearl-white background matching native Android splash screen */}
      <LinearGradient
        colors={['#FFFFFF', '#FDF9FD', '#FAF5FB']}
        locations={[0, 0.55, 1]}
        start={{ x: 0.2, y: 0 }}
        end={{ x: 0.8, y: 1 }}
        style={StyleSheet.absoluteFill}
      />

      {/* Subtle controlled Liquid Glass ambient pink/magenta mist */}
      <Animated.View style={[styles.mistWrap, { opacity: mistOpacity }]} pointerEvents="none">
        <View style={styles.mistBlobTop} />
        <View style={styles.mistBlobBottom} />
      </Animated.View>

      <Animated.View
        style={[
          styles.logoStage,
          {
            transform: [{ scale: logoScale }],
          },
        ]}
      >
        <JerryTunesLogo
          size="hero"
          forceLightSurface
          jerryOpacity={jerryOpacity}
          tunesOpacity={tunesOpacity}
          sweepProgress={sweepProgress}
        />
      </Animated.View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    zIndex: 99999,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: palette.white,
  },
  mistWrap: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'center',
    alignItems: 'center',
  },
  mistBlobTop: {
    position: 'absolute',
    width: 280,
    height: 280,
    borderRadius: 140,
    backgroundColor: 'rgba(234, 76, 192, 0.08)',
    transform: [{ translateX: -48 }, { translateY: -44 }],
  },
  mistBlobBottom: {
    position: 'absolute',
    width: 260,
    height: 260,
    borderRadius: 130,
    backgroundColor: 'rgba(204, 69, 242, 0.08)',
    transform: [{ translateX: 54 }, { translateY: 44 }],
  },
  logoStage: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
