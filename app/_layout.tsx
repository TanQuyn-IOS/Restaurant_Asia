import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { useFonts } from 'expo-font';
import {
  BeVietnamPro_400Regular,
  BeVietnamPro_500Medium,
  BeVietnamPro_700Bold,
} from '@expo-google-fonts/be-vietnam-pro';
import {
  SourceSerif4_400Regular,
  SourceSerif4_700Bold,
} from '@expo-google-fonts/source-serif-4';
import NetInfo from '@react-native-community/netinfo';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { colors } from '@/theme/tokens';
import { useMobileStore } from '@/store/useMobileStore';
import { OfflineBanner } from '@/components/ui/OfflineBanner';
import { AlertBanner } from '@/components/ui/AlertBanner';
import { RootErrorBoundary } from '@/components/ui/RootErrorBoundary';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    SourceSerif4_400Regular,
    SourceSerif4_700Bold,
    BeVietnamPro_400Regular,
    BeVietnamPro_500Medium,
    BeVietnamPro_700Bold,
  });

  const bootstrapApp = useMobileStore((s) => s.bootstrapApp);
  const setOfflineState = useMobileStore((s) => s.setOfflineState);
  const refreshStateFromServer = useMobileStore((s) => s.refreshStateFromServer);
  const isOffline = useMobileStore((s) => s.isOffline);
  const isWakingServer = useMobileStore((s) => s.isWakingServer);
  const backendConnected = useMobileStore((s) => s.backendConnected);
  const lastBannerAlert = useMobileStore((s) => s.lastBannerAlert);
  const clearAlert = useMobileStore((s) => s.clearAlert);

  useEffect(() => {
    bootstrapApp().catch(() => {});
  }, [bootstrapApp]);

  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((state) => {
      const offline = state.isConnected === false;
      setOfflineState(offline);
    });
    return () => unsubscribe();
  }, [setOfflineState]);

  useEffect(() => {
    if (fontsLoaded || fontError) {
      SplashScreen.hideAsync().catch(() => {});
    }
  }, [fontsLoaded, fontError]);

  useEffect(() => {
    if (!lastBannerAlert) return;
    const timer = setTimeout(() => {
      clearAlert();
    }, 4500);
    return () => clearTimeout(timer);
  }, [lastBannerAlert, clearAlert]);

  if (!fontsLoaded && !fontError) {
    return null;
  }

  return (
    <RootErrorBoundary>
      <SafeAreaProvider>
        <StatusBar style="dark" />
        <SafeAreaView style={styles.root} edges={['top']}>
          <OfflineBanner
            isOffline={isOffline}
            isWakingServer={isWakingServer}
            backendConnected={backendConnected}
            onRetry={() => {
              refreshStateFromServer(false).catch(() => {});
            }}
          />
          <AlertBanner alert={lastBannerAlert} onDismiss={clearAlert} />
          <View style={styles.content}>
            <Stack
              screenOptions={{
                headerShown: false,
                contentStyle: { backgroundColor: colors.canvas },
                animation: 'slide_from_right',
              }}
            />
          </View>
        </SafeAreaView>
      </SafeAreaProvider>
    </RootErrorBoundary>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  content: {
    flex: 1,
  },
});
