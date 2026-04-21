/**
 * Root layout: Stack, providers, auth check on load, loading state, error boundary.
 * i18n is initialized before mounting the tree that uses useTranslation to avoid
 * hook order changes and "pass in an i18next instance" errors.
 * CSS: On native, NativeWind babel compiles className to StyleSheet. On web, WebTailwindStyles
 * injects Stayline variables, reset, and utilities; +html provides same fallback for first paint.
 */
import React, { useEffect, useState, useCallback, useMemo } from "react";

import {
  View,
  ActivityIndicator,
  StyleSheet,
  Platform,
  LogBox,
  I18nManager,
  AppState,
  type ViewStyle,
} from "react-native";
import * as SecureStore from "expo-secure-store";

import {
  useFonts as useNotoFonts,
  NotoNastaliqUrdu_400Regular,
  NotoNastaliqUrdu_500Medium,
  NotoNastaliqUrdu_700Bold,
} from "@expo-google-fonts/noto-nastaliq-urdu";
import {
  useFonts as useTajawalFonts,
  Tajawal_400Regular,
  Tajawal_500Medium,
  Tajawal_700Bold,
} from "@expo-google-fonts/tajawal";
import * as Font from "expo-font";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Stack, ErrorBoundary as ExpoErrorBoundary } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useTranslation , I18nextProvider } from "react-i18next";
import { PaperProvider, MD3LightTheme, configureFonts } from "react-native-paper";
import { enableLayoutAnimations } from "react-native-reanimated";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { GoogleAuthBridge } from "@/providers/GoogleAuthBridge";
import { NavigationErrorBoundary } from "@/components/NavigationErrorBoundary";
import { WebTailwindStyles } from "@/components/web/WebTailwindStyles";
import i18n, { initI18n, isRTL } from "@/i18n";
import { AppNavigator } from "@/navigation/AppNavigator";
import { TOKEN_KEY } from "@/constants/authStorageKeys";
import { clearTokens } from "@/services/auth.service";
import {
  api,
  clearProactiveRefreshSchedule,
  primeAuthSession,
  rescheduleProactiveRefreshFromStorage,
  scheduleProactiveAccessRefresh,
  setAccessTokenFromStore,
  setOnAccessTokenRefreshed,
  setOnAuthCleared,
} from "@/services/api";
import { setMonitoringUserIdGetter } from "@/services/monitoring.service";
import type { AuthState } from "@/shared";
import { setApiBaseUrl, setTokenGetter } from "@/shared";
import { useAuthStore } from "@/store/authStore";
import { FONT_FAMILIES } from "@/theme/fonts";
import type { LocaleFontKey } from "@/theme/fonts";


// Suppress known dependency warnings (react-native-web, react-native-paper, navigation, extensions)
LogBox.ignoreLogs([
  "props.pointerEvents is deprecated",
  "Use style.pointerEvents",
  "pointerEvents",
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
  "Failed to decode downloaded font",
  "OTS parsing error",
  "invalid sfntVersion",
  "Image: style.resizeMode is deprecated",
  "Image: style.tintColor is deprecated",
]);

// Force Error Boundary correctly in Expo web layout
export { ExpoErrorBoundary as ErrorBoundary };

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
  const user = useAuthStore((s: AuthState) => s.user);
  const { i18n } = useTranslation();

  const localeKey = (() => {
    const code = i18n.language?.split("-")[0] || "en";
    return (code === "ar" || code === "ur" ? code : "en") as LocaleFontKey;
  })();

  /**
   * Native: preload Tajawal + Noto so in-app language switches work.
   * Web: do not use useFonts for these — the hook does not reload when the font map changes, and
   * loading every Google font on English hits the network many times (often causing OTS / decode
   * errors if a request returns HTML or is blocked). RTL fonts on web are loaded imperatively below.
   */
  const [tajawalLoaded] = useTajawalFonts(
    Platform.OS === "web"
      ? {}
      : {
          Tajawal_400Regular,
          Tajawal_500Medium,
          Tajawal_700Bold,
        },
  );
  const [notoLoaded] = useNotoFonts(
    Platform.OS === "web"
      ? {}
      : {
          NotoNastaliqUrdu_400Regular,
          NotoNastaliqUrdu_500Medium,
          NotoNastaliqUrdu_700Bold,
        },
  );

  const [webScriptFontsReady, setWebScriptFontsReady] = useState(
    Platform.OS !== "web" || localeKey === "en",
  );
  useEffect(() => {
    if (Platform.OS !== "web") return;
    if (localeKey === "en") {
      setWebScriptFontsReady(true);
      return;
    }
    let cancelled = false;
    setWebScriptFontsReady(false);
    const p =
      localeKey === "ar"
        ? Font.loadAsync({
            Tajawal_400Regular,
            Tajawal_500Medium,
            Tajawal_700Bold,
          })
        : Font.loadAsync({
            NotoNastaliqUrdu_400Regular,
            NotoNastaliqUrdu_500Medium,
            NotoNastaliqUrdu_700Bold,
          });
    void p
      .catch(() => {
        /* blocked / bad response — still show UI with fallback stack */
      })
      .finally(() => {
        if (!cancelled) setWebScriptFontsReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, [localeKey]);

  const fontsLoaded = Platform.OS === "web" ? webScriptFontsReady : tajawalLoaded && notoLoaded;

  /**
   * Web: load Material Community Icons once before any <MaterialCommunityIcons /> mounts.
   * Otherwise each icon calls expo-font → FontFaceObserver in parallel (hundreds of loads,
   * 6s timeouts, uncaught rejections, and scheduler "Violation" spam).
   */
  const [materialCommunityIconsReady, setMaterialCommunityIconsReady] = useState(
    Platform.OS !== "web",
  );
  useEffect(() => {
    if (Platform.OS !== "web") return;
    let cancelled = false;
    void (async () => {
      try {
        await Font.loadAsync(MaterialCommunityIcons.font);
      } catch {
        /* timeout / blocked font fetch — still mount app; icons may be missing briefly */
      } finally {
        if (!cancelled) setMaterialCommunityIconsReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  /** Web: never block the app forever on Google Fonts (slow network, adblock, extensions). */
  const [webFontDeadlinePassed, setWebFontDeadlinePassed] = useState(false);
  useEffect(() => {
    if (Platform.OS !== "web") return;
    const id = setTimeout(() => setWebFontDeadlinePassed(true), 2500);
    return () => clearTimeout(id);
  }, []);

  const theme = useMemo(() => {
    const fam = FONT_FAMILIES[localeKey];
    /** RN Paper MD3 typescale on web hardcodes Roboto → broken /Roboto-Regular.ttf fetch; remap whole scale. */
    const webStack =
      'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "Helvetica Neue", Arial, sans-serif';
    if (Platform.OS === "web") {
      const webFamily = localeKey === "en" ? webStack : `${fam.regular}, ${webStack}`;
      return {
        ...baseTheme,
        fonts: configureFonts({
          isV3: true,
          config: { fontFamily: webFamily },
        }),
      };
    }
    return {
      ...baseTheme,
      fonts: {
        ...(baseTheme.fonts as object),
        regular: { fontFamily: fam.regular },
        medium: { fontFamily: fam.medium },
        bold: { fontFamily: fam.bold },
      },
    };
  }, [localeKey]);

  const appReady =
    Platform.OS === "web"
      ? materialCommunityIconsReady && (fontsLoaded || webFontDeadlinePassed)
      : fontsLoaded;

  /** Axios reads this on every request so admin calls see the token before Zustand copies it to TOKEN_KEY. */
  useEffect(() => {
    setAccessTokenFromStore(() => useAuthStore.getState().token ?? null);
    return () => setAccessTokenFromStore(null);
  }, []);

  const [authSessionPrimed, setAuthSessionPrimed] = useState(false);
  useEffect(() => {
    if (!appReady) return;
    let cancelled = false;
    void (async () => {
      try {
        await primeAuthSession();
      } finally {
        if (!cancelled) setAuthSessionPrimed(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [appReady]);

  const onLayoutRootView = useCallback(async () => {
    if (appReady) await SplashScreen.hideAsync?.();
  }, [appReady]);

  useEffect(() => {
    setApiBaseUrl(process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:8000/api");
    setTokenGetter(() => token ?? null);
  }, [token]);

  /** Keep SecureStore / localStorage in sync with persisted Zustand token (avoids 401s before interceptors see the latest access token). */
  useEffect(() => {
    if (!token) return;
    (async () => {
      try {
        if (Platform.OS === "web" && typeof localStorage !== "undefined") {
          localStorage.setItem(TOKEN_KEY, token);
        } else if (Platform.OS !== "web") {
          await SecureStore.setItemAsync(TOKEN_KEY, token);
        }
        api.defaults.headers.common.Authorization = `Bearer ${token}`;
        scheduleProactiveAccessRefresh(token);
      } catch {
        /* ignore */
      }
    })();
  }, [token]);

  /** No access token in store: drop axios default Bearer (avoids sending stale JWT after logout / refresh failure). */
  useEffect(() => {
    if (token) return;
    try {
      clearProactiveRefreshSchedule();
      delete api.defaults.headers.common.Authorization;
    } catch {
      /* ignore */
    }
  }, [token]);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") void rescheduleProactiveRefreshFromStorage();
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    setOnAuthCleared(() => {
      void (async () => {
        try {
          await clearTokens();
        } catch {
          /* ignore */
        }
        try {
          useAuthStore.getState().logout();
        } catch {
          /* ignore: logout must not break monitoring setup */
        }
      })();
    });
  }, []);

  useEffect(() => {
    setOnAccessTokenRefreshed((access) => {
      try {
        useAuthStore.getState().setToken(access);
      } catch {
        /* ignore */
      }
    });
  }, []);

  useEffect(() => {
    setMonitoringUserIdGetter(() => {
      try {
        const u = useAuthStore.getState().user;
        if (!u) return null;
        return String((u as { id?: number }).id ?? (u as { uuid?: string }).uuid ?? "");
      } catch {
        return null;
      }
    });
  }, [user?.id]);

  if (!appReady || !authSessionPrimed) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color="#1e40af" />
      </View>
    );
  }

  const layoutRTL = isRTL(localeKey);
  const writingDirection: "rtl" | "ltr" = layoutRTL ? "rtl" : "ltr";
  const rootViewStyle: ViewStyle | ViewStyle[] =
    Platform.OS === "web"
      ? [styles.root, { writingDirection }]
      : styles.root;

  return (
    <GoogleAuthBridge>
      <SafeAreaProvider onLayout={onLayoutRootView}>
        <PaperProvider theme={theme as React.ComponentProps<typeof PaperProvider>["theme"]}>
          <View style={rootViewStyle}>
            <NavigationErrorBoundary>
              <AppNavigator>
                <Stack screenOptions={{ headerShown: false }} />
              </AppNavigator>
            </NavigationErrorBoundary>
          </View>
        </PaperProvider>
      </SafeAreaProvider>
    </GoogleAuthBridge>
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
    ...(Platform.OS === "web"
      ? ({ width: "100%", maxWidth: "100%", minHeight: "100%", alignSelf: "stretch" } as ViewStyle)
      : null),
  },
});
