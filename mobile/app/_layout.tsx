/**
 * Root layout: Stack, providers, auth check on load, loading state, error boundary.
 * i18n is initialized before mounting the tree that uses useTranslation to avoid
 * hook order changes and "pass in an i18next instance" errors.
 * CSS: On native, NativeWind babel compiles className to StyleSheet. On web, WebTailwindStyles
 * injects Stayline variables, reset, and utilities; +html provides same fallback for first paint.
 */
import React, { useEffect, useState, useCallback, useMemo } from "react";
import { Stack, ErrorBoundary as ExpoErrorBoundary } from "expo-router";
import { View, ActivityIndicator, StyleSheet, Platform, LogBox, I18nManager } from "react-native";
import { enableLayoutAnimations } from "react-native-reanimated";

// Suppress known dependency warnings (react-native-web, react-native-paper, Constructable Stylesheets, navigation)
LogBox.ignoreLogs([
  "props.pointerEvents is deprecated",
  "Use style.pointerEvents",
  "@import rules are not allowed here",
  "Cannot record touch end without a touch start",
  "Added non-passive event listener",
  "The action 'GO_BACK' was not handled",
  "Invalid style property of \"direction\"",
  "Did you mean \"writingDirection\"",
  '"shadow*" style props are deprecated',
  '"textShadow*" style props are deprecated',
  "[Reanimated] Layout Animations are not supported on web",
  "Attempting to use a disconnected port",
  "proxy.js",
  "Could not establish connection",
]);

// Force Error Boundary correctly in Expo web layout
export { ExpoErrorBoundary as ErrorBoundary };
import { PaperProvider, MD3LightTheme } from "react-native-paper";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { useAuthStore } from "@/store/authStore";
import type { AuthState } from "@/shared";
import { setApiBaseUrl, setTokenGetter } from "@/shared";
import { AppNavigator } from "@/navigation/AppNavigator";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NavigationErrorBoundary } from "@/components/NavigationErrorBoundary";
import { WebTailwindStyles } from "@/components/web/WebTailwindStyles";
import * as SplashScreen from "expo-splash-screen";
import { useTranslation } from "react-i18next";
import { I18nextProvider } from "react-i18next";
import { initI18n, isRTL } from "@/i18n";
import i18n from "@/i18n";
import { FONT_FAMILIES } from "@/theme/fonts";
import type { LocaleFontKey } from "@/theme/fonts";
import {
  useFonts as useTajawalFonts,
  Tajawal_400Regular,
  Tajawal_500Medium,
  Tajawal_700Bold,
} from "@expo-google-fonts/tajawal";
import {
  useFonts as useNotoFonts,
  NotoNastaliqUrdu_400Regular,
  NotoNastaliqUrdu_500Medium,
  NotoNastaliqUrdu_700Bold,
} from "@expo-google-fonts/noto-nastaliq-urdu";

SplashScreen.preventAutoHideAsync?.();

// Enable layout animations on native only (not supported on web)
if (Platform.OS !== "web") {
  enableLayoutAnimations(true);
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, staleTime: 60 * 1000 },
  },
});

// Stayline base theme for React Native Paper (fonts applied by locale in layout)
const baseTheme = {
  ...MD3LightTheme,
  colors: {
    ...MD3LightTheme.colors,
    primary: "#1e40af", // Stayline Deep Blue
    secondary: "#3b82f6", // Stayline Light Blue
    tertiary: "#ec4899", // Stayline Pink/Red
    background: "#ffffff",
    surface: "#f8fafc",
  },
};

// Polyfill setImmediate for web environments if needed
if (Platform.OS === "web" && typeof window !== "undefined" && !window.setImmediate) {
  window.setImmediate = ((fn: () => void) => setTimeout(fn, 0)) as any;
}

/** Inner app tree: only mounted after i18n is ready so useTranslation() runs with a valid i18n instance (stable hook order). */
function AppWithProviders() {
  const token = useAuthStore((s: AuthState) => s.token);
  const { i18n } = useTranslation();

  const [tajawalLoaded] = useTajawalFonts({
    Tajawal_400Regular,
    Tajawal_500Medium,
    Tajawal_700Bold,
  });
  const [notoLoaded] = useNotoFonts({
    NotoNastaliqUrdu_400Regular,
    NotoNastaliqUrdu_500Medium,
    NotoNastaliqUrdu_700Bold,
  });
  const fontsLoaded = tajawalLoaded && notoLoaded;

  const locale = (() => {
    const code = i18n.language?.split("-")[0] || "en";
    return (code === "ar" || code === "ur" ? code : "en") as LocaleFontKey;
  })();
  const theme = useMemo(
    () => ({
      ...baseTheme,
      fonts: {
        ...baseTheme.fonts,
        regular: { ...baseTheme.fonts.regular, fontFamily: FONT_FAMILIES[locale].regular },
        medium: { ...baseTheme.fonts.medium, fontFamily: FONT_FAMILIES[locale].medium },
        bold: { ...baseTheme.fonts.bold, fontFamily: FONT_FAMILIES[locale].bold },
      },
    }),
    [locale]
  );

  const appReady = fontsLoaded;

  const onLayoutRootView = useCallback(async () => {
    if (appReady) await SplashScreen.hideAsync?.();
  }, [appReady]);

  useEffect(() => {
    setApiBaseUrl(process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:8000/api");
    setTokenGetter(() => token ?? null);
  }, [token]);

  if (!appReady) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color="#1e40af" />
      </View>
    );
  }

  const layoutRTL = isRTL(locale);
  const rootViewStyle =
    Platform.OS === "web"
      ? [styles.root, { writingDirection: layoutRTL ? "rtl" : "ltr" }]
      : styles.root;

  return (
    <SafeAreaProvider onLayout={onLayoutRootView}>
      <PaperProvider theme={theme}>
        <View style={rootViewStyle}>
          <NavigationErrorBoundary>
            <AppNavigator>
              <Stack screenOptions={{ headerShown: false }} />
            </AppNavigator>
          </NavigationErrorBoundary>
        </View>
      </PaperProvider>
    </SafeAreaProvider>
  );
}

export default function RootLayout() {
  const [i18nReady, setI18nReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const locale = await initI18n();
        if (cancelled) return;
        if (Platform.OS !== "web") {
          if (isRTL(locale)) I18nManager.forceRTL(true);
          else I18nManager.forceRTL(false);
        }
        await new Promise((r) => setTimeout(r, 300));
      } finally {
        if (!cancelled) setI18nReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (!i18nReady) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color="#1e40af" />
      </View>
    );
  }

  return (
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
        <WebTailwindStyles />
        <AppWithProviders />
      </I18nextProvider>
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
  root: {
    flex: 1,
  },
});
