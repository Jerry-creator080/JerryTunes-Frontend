import React, { useRef, useEffect } from 'react';
import { Animated, PanResponder, StyleProp, ViewStyle, Dimensions } from 'react-native';
import { useNavigation } from '@react-navigation/native';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

interface SwipeBackViewProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  enabled?: boolean;
  onSwipeBack?: () => void;
}

/**
 * Context-aware swipe-left-to-return container for detail & nested screens.
 * Uses bubble-phase PanResponder so horizontal child carousels/FlatLists
 * claim their own horizontal drags without gesture conflict.
 */
export const SwipeBackView: React.FC<SwipeBackViewProps> = ({
  children,
  style,
  enabled = true,
  onSwipeBack,
}) => {
  const navigation = useNavigation<any>();
  const translateX = useRef(new Animated.Value(0)).current;
  const enabledRef = useRef(enabled);
  const backCallbackRef = useRef(onSwipeBack);

  useEffect(() => {
    enabledRef.current = enabled;
  }, [enabled]);

  useEffect(() => {
    backCallbackRef.current = onSwipeBack;
  }, [onSwipeBack]);

  useEffect(() => {
    const unsub = navigation.addListener('focus', () => {
      translateX.setValue(0);
    });
    return unsub;
  }, [navigation, translateX]);

  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => {
        if (!enabledRef.current) return false;
        // Swipe left (dx < 0) with clear horizontal intent
        return g.dx < -16 && Math.abs(g.dx) > Math.abs(g.dy) * 1.6;
      },
      onPanResponderMove: (_, g) => {
        if (g.dx < 0) {
          const clamped = Math.max(-SCREEN_WIDTH * 0.42, g.dx * 0.55);
          translateX.setValue(clamped);
        }
      },
      onPanResponderRelease: (_, g) => {
        const shouldGoBack = g.dx < -64 || (g.vx < -0.5 && g.dx < -24);
        if (shouldGoBack) {
          Animated.timing(translateX, {
            toValue: -SCREEN_WIDTH * 0.35,
            duration: 110,
            useNativeDriver: true,
          }).start(() => {
            if (backCallbackRef.current) {
              backCallbackRef.current();
            } else if (navigation.canGoBack()) {
              navigation.goBack();
            }
          });
        } else {
          Animated.spring(translateX, {
            toValue: 0,
            tension: 110,
            friction: 10,
            useNativeDriver: true,
          }).start();
        }
      },
      onPanResponderTerminate: () => {
        Animated.spring(translateX, {
          toValue: 0,
          tension: 110,
          friction: 10,
          useNativeDriver: true,
        }).start();
      },
    })
  ).current;

  return (
    <Animated.View
      style={[{ flex: 1, transform: [{ translateX }] }, style]}
      {...panResponder.panHandlers}
    >
      {children}
    </Animated.View>
  );
};

