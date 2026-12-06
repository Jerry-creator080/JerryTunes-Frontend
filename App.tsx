import React, { useState, useEffect, useCallback } from 'react';
import { View, StyleSheet } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as ExpoSplashScreen from 'expo-splash-screen';
import {
  useFonts,
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  Inter_800ExtraBold,
} from '@expo-google-fonts/inter';
import { NavigationContainer, DefaultTheme, DarkTheme, useNavigationContainerRef } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { MainNavigator } from './src/navigation/MainNavigator';
import { NowPlayingScreen } from './src/screens/NowPlayingScreen';
import { SplashScreen } from './src/screens/SplashScreen';
import { OnboardingScreen } from './src/screens/OnboardingScreen';
import { ThemeProvider, useThemeContext } from './src/context/ThemeContext';
import { AudioProvider } from './src/context/AudioContext';
import { LibraryProvider } from './src/context/LibraryContext';
import { OfflineProvider } from './src/context/OfflineContext';
import { MiniPlayer } from './src/components/MiniPlayer';
import { HistoryProvider } from './src/context/HistoryContext';
import { SleepTimerProvider } from './src/context/SleepTimerContext';
import { AudioSettingsProvider } from './src/context/AudioSettingsContext';
import { UserPreferencesProvider, useUserPreferences } from './src/context/UserPreferencesContext';
import { TabInteractionProvider } from './src/context/TabInteractionContext';
import { colors as themeColors } from './src/theme/colors';

ExpoSplashScreen.preventAutoHideAsync().catch(() => {});

const Stack = createNativeStackNavigator();

const AppContent = ({ fontsReady }: { fontsReady: boolean }) => {
  const { isDark } = useThemeContext();
  const { isPreferencesLoaded, hasCompletedOnboarding } = useUserPreferences();
  const [hasCompletedLaunch, setHasCompletedLaunch] = useState(false);
  const [nativeSplashHidden, setNativeSplashHidden] = useState(false);
  const navigationRef = useNavigationContainerRef();
  const [currentRoute, setCurrentRoute] = useState<string>('HomeTab');

  useEffect(() => {
    if (fontsReady && !nativeSplashHidden) {
      ExpoSplashScreen.hideAsync()
        .catch(() => {})
        .finally(() => setNativeSplashHidden(true));
    }
  }, [fontsReady, nativeSplashHidden]);

  // Safety fallback in case font loading is slow
  useEffect(() => {
    const fallback = setTimeout(() => {
      ExpoSplashScreen.hideAsync().catch(() => {});
      setNativeSplashHidden(true);
    }, 600);
    return () => clearTimeout(fallback);
  }, []);

  const handleLaunchComplete = useCallback(() => {
    setHasCompletedLaunch(true);
  }, []);

  const MyTheme = {
    ...(isDark ? DarkTheme : DefaultTheme),
    colors: {
      ...(isDark ? DarkTheme.colors : DefaultTheme.colors),
      background: isDark ? themeColors.dark.background : themeColors.light.background,
      card: isDark ? themeColors.dark.surface : themeColors.light.surface,
      text: isDark ? themeColors.dark.text : themeColors.light.text,
      border: isDark ? themeColors.dark.border : themeColors.light.border,
      primary: isDark ? themeColors.dark.primary : themeColors.light.primary,
    },
  };

  return (
    <View style={[styles.root, { backgroundColor: MyTheme.colors.background }]}>
      <StatusBar style={!hasCompletedLaunch ? 'dark' : isDark ? 'light' : 'dark'} />
      {!isPreferencesLoaded ? (
        <View style={styles.root} />
      ) : !hasCompletedOnboarding ? (
        <OnboardingScreen />
      ) : (
        <NavigationContainer
          ref={navigationRef}
          theme={MyTheme}
          onStateChange={() => {
            const route = navigationRef.getCurrentRoute();
            if (route && (route as any).name) {
              setCurrentRoute((route as any).name);
            }
          }}
        >
          <View style={[styles.root, { backgroundColor: MyTheme.colors.background }]}>
            <Stack.Navigator screenOptions={{ headerShown: false, presentation: 'fullScreenModal' }}>
              <Stack.Screen name="Tabs" component={MainNavigator} />
              <Stack.Screen
                name="NowPlaying"
                component={NowPlayingScreen}
                options={{ presentation: 'modal' }}
              />
              <Stack.Screen
                name="Video"
                component={require('./src/screens/VideoScreen').VideoScreen}
                options={{ presentation: 'fullScreenModal' }}
              />
              <Stack.Screen
                name="Subscription"
                component={require('./src/screens/SubscriptionScreen').SubscriptionScreen}
              />
            </Stack.Navigator>

            {/* Global MiniPlayer: visible across all tabs and nested screens */}
            {currentRoute !== 'NowPlaying' && currentRoute !== 'Video' && (
              <MiniPlayer navigationRef={navigationRef} />
            )}
          </View>
        </NavigationContainer>
      )}

      {/* Cold-start animated JerryTunes launch overlay (never replays on Home navigation) */}
      {!hasCompletedLaunch && fontsReady && (
        <SplashScreen onComplete={handleLaunchComplete} />
      )}
    </View>
  );
};

export default function App() {
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    Inter_800ExtraBold,
  });

  const fontsReady = fontsLoaded || Boolean(fontError);

  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <UserPreferencesProvider>
          <TabInteractionProvider>
            <AudioSettingsProvider>
              <SleepTimerProvider>
                <HistoryProvider>
                  <OfflineProvider>
                    <LibraryProvider>
                      <AudioProvider>
                        <AppContent fontsReady={fontsReady} />
                      </AudioProvider>
                    </LibraryProvider>
                  </OfflineProvider>
                </HistoryProvider>
              </SleepTimerProvider>
            </AudioSettingsProvider>
          </TabInteractionProvider>
        </UserPreferencesProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});
