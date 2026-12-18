import React, { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { initI18n } from '@/i18n';
import { useLibraryStore } from '@/store/libraryStore';
import { useSettingsStore } from '@/store/settingsStore';
import { getTheme } from '@/theme/tokens';

initI18n('cs');

export default function RootLayout() {
  const hydrateSettings = useSettingsStore((s) => s.hydrate);
  const refreshLibrary = useLibraryStore((s) => s.refresh);
  const themeMode = useSettingsStore((s) => s.themeMode);
  const theme = getTheme(themeMode);

  useEffect(() => {
    void hydrateSettings().then(() => refreshLibrary());
  }, [hydrateSettings, refreshLibrary]);

  return (
    <GestureHandlerRootView style={[styles.root, { backgroundColor: theme.bg }]}>
      <SafeAreaProvider>
        <StatusBar style={themeMode === 'dark' ? 'light' : 'dark'} />
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: theme.bg },
            animation: 'fade',
          }}
        >
          <Stack.Screen name="(tabs)" />
          <Stack.Screen
            name="series/[seriesId]"
            options={{ animation: 'slide_from_right' }}
          />
          <Stack.Screen
            name="reader/[issueId]"
            options={{
              presentation: 'fullScreenModal',
              animation: 'fade',
              gestureEnabled: false,
            }}
          />
        </Stack>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});
