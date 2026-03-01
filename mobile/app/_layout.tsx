/**
 * Root layout: Stack, providers, auth check on load, loading state, error boundary.
 * Backend untouched.
 */
import React, { useEffect, useState, useCallback } from "react";
import { Stack } from "expo-router";
import { View, ActivityIndicator, StyleSheet } from "react-native";
import { PaperProvider, MD3LightTheme } from "react-native-paper";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { useAuthStore } from "@/store/authStore";
import type { AuthState } from "@shared/store";
import { setApiBaseUrl, setTokenGetter } from "@shared/services/api";
import { AppNavigator } from "@/navigation/AppNavigator";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NavigationErrorBoundary } from "@/components/NavigationErrorBoundary";
import * as SplashScreen from "expo-splash-screen";

SplashScreen.preventAutoHideAsync?.();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, staleTime: 60 * 1000 },
  },
});

export default function RootLayout() {
  const [appReady, setAppReady] = useState(false);
  const token = useAuthStore((s: AuthState) => s.token);

  useEffect(() => {
    setApiBaseUrl(process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:8000/api");
    setTokenGetter(() => token ?? null);
  }, [token]);

  useEffect(() => {
    async function prepare() {
      try {
        await new Promise((r) => setTimeout(r, 300));
      } finally {
        setAppReady(true);
      }
    }
    prepare();
  }, []);

  const onLayoutRootView = useCallback(async () => {
    if (appReady) await SplashScreen.hideAsync?.();
  }, [appReady]);

  if (!appReady) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  return (
    <QueryClientProvider client={queryClient}>
      <SafeAreaProvider onLayout={onLayoutRootView}>
        <PaperProvider theme={MD3LightTheme}>
          <NavigationErrorBoundary>
            <AppNavigator>
              <Stack screenOptions={{ headerShown: false }} />
            </AppNavigator>
          </NavigationErrorBoundary>
        </PaperProvider>
      </SafeAreaProvider>
    </QueryClientProvider>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#fff",
  },
});
