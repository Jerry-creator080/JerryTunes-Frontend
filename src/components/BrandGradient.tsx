import React from 'react';
import { StyleProp, ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { palette } from '../theme/colors';

interface BrandGradientProps {
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  horizontal?: boolean;
  subtle?: boolean;
  start?: { x: number; y: number };
  end?: { x: number; y: number };
}

export const BrandGradient: React.FC<BrandGradientProps> = ({
  children,
  style,
  horizontal = true,
  subtle = false,
  start,
  end,
}) => {
  const gradientColors = subtle
    ? palette.brandSubtleGradient
    : palette.brandGradient;

  const defaultStart = start || (horizontal ? { x: 0, y: 0.5 } : { x: 0, y: 0 });
  const defaultEnd = end || (horizontal ? { x: 1, y: 0.5 } : { x: 1, y: 1 });

  return (
    <LinearGradient
      colors={gradientColors}
      locations={palette.brandGradientLocations}
      start={defaultStart}
      end={defaultEnd}
      style={style}
    >
      {children}
    </LinearGradient>
  );
};
