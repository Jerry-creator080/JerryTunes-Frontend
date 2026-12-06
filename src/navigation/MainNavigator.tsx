import React from 'react';
import { View, Text, Pressable, StyleSheet, Platform } from 'react-native';
import { createBottomTabNavigator, BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { StackActions } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { useTheme } from '../theme/useTheme';
import { BrandGradient } from '../components/BrandGradient';
import { useTabInteraction } from '../context/TabInteractionContext';

import { HomeScreen } from '../screens/HomeScreen';
import { LibraryScreen } from '../screens/LibraryScreen';
import { LibraryFolderScreen } from '../screens/LibraryFolderScreen';
import { SearchScreen } from '../screens/SearchScreen';
import { AlbumDetailScreen } from '../screens/AlbumDetailScreen';
import { ArtistScreen } from '../screens/ArtistScreen';
import { PlaylistDetailScreen } from '../screens/PlaylistDetailScreen';
import { SettingsScreen } from '../screens/SettingsScreen';

const Tab = createBottomTabNavigator();
const HomeStackNav = createNativeStackNavigator();
const SearchStackNav = createNativeStackNavigator();
const LibraryStackNav = createNativeStackNavigator();

export const FLOATING_TAB_BAR_HEIGHT = 62;

export const getFloatingTabBottomInset = (bottomInset: number) =>
  Math.max(bottomInset, 12);

export const getMiniPlayerBottomOffset = (bottomInset: number) =>
  getFloatingTabBottomInset(bottomInset) + FLOATING_TAB_BAR_HEIGHT + 10;

const commonStackOptions = {
  headerShown: false,
  gestureEnabled: true,
  fullScreenGestureEnabled: true,
  animation: 'slide_from_right' as const,
};

const HomeStack = () => (
  <HomeStackNav.Navigator screenOptions={commonStackOptions}>
    <HomeStackNav.Screen name="HomeMain" component={HomeScreen} />
    <HomeStackNav.Screen name="AlbumDetail" component={AlbumDetailScreen} />
    <HomeStackNav.Screen name="Artist" component={ArtistScreen} />
    <HomeStackNav.Screen name="PlaylistDetail" component={PlaylistDetailScreen} />
    <HomeStackNav.Screen name="Settings" component={SettingsScreen} />
  </HomeStackNav.Navigator>
);

const SearchStack = () => (
  <SearchStackNav.Navigator screenOptions={commonStackOptions}>
    <SearchStackNav.Screen name="SearchMain" component={SearchScreen} />
    <SearchStackNav.Screen name="AlbumDetail" component={AlbumDetailScreen} />
    <SearchStackNav.Screen name="Artist" component={ArtistScreen} />
    <SearchStackNav.Screen name="PlaylistDetail" component={PlaylistDetailScreen} />
    <SearchStackNav.Screen name="Settings" component={SettingsScreen} />
  </SearchStackNav.Navigator>
);

const LibraryStack = () => (
  <LibraryStackNav.Navigator screenOptions={commonStackOptions}>
    <LibraryStackNav.Screen name="LibraryMain" component={LibraryScreen} />
    <LibraryStackNav.Screen name="LibraryFolder" component={LibraryFolderScreen} />
    <LibraryStackNav.Screen name="AlbumDetail" component={AlbumDetailScreen} />
    <LibraryStackNav.Screen name="Artist" component={ArtistScreen} />
    <LibraryStackNav.Screen name="PlaylistDetail" component={PlaylistDetailScreen} />
    <LibraryStackNav.Screen name="Settings" component={SettingsScreen} />
  </LibraryStackNav.Navigator>
);

const TAB_CONFIG: Record<
  string,
  { label: string; activeIcon: keyof typeof Ionicons.glyphMap; icon: keyof typeof Ionicons.glyphMap }
> = {
  HomeTab: { label: 'Home', activeIcon: 'home', icon: 'home-outline' },
  SearchTab: { label: 'Search', activeIcon: 'search', icon: 'search-outline' },
  LibraryTab: { label: 'Library', activeIcon: 'library', icon: 'library-outline' },
};

const FloatingPillTabBar: React.FC<BottomTabBarProps> = ({ state, navigation }) => {
  const insets = useSafeAreaInsets();
  const { getGlassStyle, colors, typography } = useTheme();
  const { triggerSearchRetap, triggerLibraryRootRetap } = useTabInteraction();
  const glass = getGlassStyle('bar');
  const bottomPos = getFloatingTabBottomInset(insets.bottom);

  return (
    <View
      pointerEvents="box-none"
      style={[styles.tabBarOuter, { bottom: bottomPos }]}
    >
      <View
        style={[
          styles.floatingPill,
          {
            backgroundColor: glass.backgroundColor,
            borderColor: glass.borderColor,
            borderWidth: glass.borderWidth,
            shadowColor: glass.shadowColor,
            shadowOffset: glass.shadowOffset,
            shadowOpacity: glass.shadowOpacity,
            shadowRadius: glass.shadowRadius,
            elevation: glass.elevation,
          },
        ]}
      >
        {state.routes.map((route, index) => {
          const isFocused = state.index === index;
          const cfg = TAB_CONFIG[route.name] || {
            label: route.name,
            activeIcon: 'ellipse',
            icon: 'ellipse-outline',
          };

          const onPress = () => {
            const event = navigation.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });
            if (event.defaultPrevented) return;

            if (!isFocused) {
              if (Platform.OS !== 'web') {
                Haptics.selectionAsync().catch(() => {});
              }
              navigation.navigate(route.name);
              return;
            }

            // Second-tap / already-focused tab behavior
            const nestedState = route.state as any;
            const nestedIndex = typeof nestedState?.index === 'number' ? nestedState.index : 0;

            if (route.name === 'LibraryTab') {
              if (nestedIndex > 0 && nestedState?.key) {
                if (Platform.OS !== 'web') {
                  Haptics.selectionAsync().catch(() => {});
                }
                navigation.dispatch({
                  ...StackActions.pop(1),
                  target: nestedState.key,
                });
              } else {
                triggerLibraryRootRetap();
              }
              return;
            }

            if (route.name === 'SearchTab') {
              if (nestedIndex > 0 && nestedState?.key) {
                navigation.dispatch({
                  ...StackActions.popToTop(),
                  target: nestedState.key,
                });
                setTimeout(() => {
                  triggerSearchRetap();
                }, 120);
              } else {
                triggerSearchRetap();
              }
            }
          };

          const onLongPress = () => {
            navigation.emit({
              type: 'tabLongPress',
              target: route.key,
            });
          };

          return (
            <Pressable
              key={route.key}
              onPress={onPress}
              onLongPress={onLongPress}
              accessibilityRole="button"
              accessibilityState={isFocused ? { selected: true } : {}}
              accessibilityLabel={cfg.label}
              style={({ pressed }) => [
                styles.tabItem,
                pressed && { transform: [{ scale: 0.96 }] },
              ]}
            >
              {isFocused ? (
                <BrandGradient style={styles.activePill}>
                  <Ionicons name={cfg.activeIcon} size={18} color="#FFFFFF" />
                  <Text
                    style={[
                      styles.activeLabel,
                      { fontFamily: typography.families.bold },
                    ]}
                    numberOfLines={1}
                  >
                    {cfg.label}
                  </Text>
                </BrandGradient>
              ) : (
                <View style={styles.inactiveItem}>
                  <Ionicons name={cfg.icon} size={20} color={colors.textMuted} />
                  <Text
                    style={[
                      styles.inactiveLabel,
                      { color: colors.textMuted, fontFamily: typography.families.semibold },
                    ]}
                    numberOfLines={1}
                  >
                    {cfg.label}
                  </Text>
                </View>
              )}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
};

export const MainNavigator = () => {
  return (
    <Tab.Navigator
      initialRouteName="HomeTab"
      tabBar={(props) => <FloatingPillTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        tabBarHideOnKeyboard: true,
        animation: 'none',
      }}
    >
      <Tab.Screen
        name="HomeTab"
        component={HomeStack}
        options={{ tabBarLabel: 'Home' }}
      />
      <Tab.Screen
        name="SearchTab"
        component={SearchStack}
        options={{ tabBarLabel: 'Search' }}
      />
      <Tab.Screen
        name="LibraryTab"
        component={LibraryStack}
        options={{ tabBarLabel: 'Library' }}
      />
    </Tab.Navigator>
  );
};

const styles = StyleSheet.create({
  tabBarOuter: {
    position: 'absolute',
    left: 20,
    right: 20,
    alignItems: 'center',
    zIndex: 900,
  },
  floatingPill: {
    width: '100%',
    maxWidth: 380,
    height: FLOATING_TAB_BAR_HEIGHT,
    borderRadius: 31,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 6,
    paddingVertical: 6,
  },
  tabItem: {
    flex: 1,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  activePill: {
    width: '100%',
    height: '100%',
    borderRadius: 25,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 10,
  },
  activeLabel: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  inactiveItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 8,
  },
  inactiveLabel: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: -0.1,
  },
});
