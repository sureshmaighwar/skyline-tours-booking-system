/**
 * Design system tokens for Stayline mobile UI.
 * Use consistently across all pages. See mobile/src/styles/DESIGN_SYSTEM.md.
 * RTL: Use I18nManager.isRTL for layout direction.
 */
export const colors = {
  // Stayline brand
  primary: "#1e40af",
  primaryDark: "#1e3a8a",
  primaryLight: "#3b82f6",
  secondary: "#3b82f6",
  secondaryDark: "#2563eb",
  secondaryLight: "#60a5fa",
  accent: "#ec4899",
  accentDark: "#db2777",
  accentLight: "#f472b6",
  // Semantic (design system)
  success: "#10b981",
  successLight: "#34d399",
  warning: "#f59e0b",
  warningLight: "#fbbf24",
  error: "#ef4444",
  errorLight: "#f87171",
  info: "#0288d1",
  infoLight: "#03a9f4",
  // Neutrals
  white: "#ffffff",
  black: "#000000",
  gray50: "#fafafa",
  gray100: "#f5f5f5",
  gray200: "#eeeeee",
  gray300: "#e0e0e0",
  gray400: "#bdbdbd",
  gray500: "#9e9e9e",
  gray600: "#757575",
  gray700: "#616161",
  gray800: "#424242",
  gray900: "#212121",
  // Border (design system card/input)
  border: "#e5e7eb",
  borderInput: "#d1d5db",
} as const;

/** 4px grid */
export const spacing = {
  0: 0,
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
  8: 32,
  10: 40,
  12: 48,
  16: 64,
  20: 80,
  24: 96,
} as const;

/** Font sizes and line heights. Body ~1.4, headings ~1.2 */
export const typography = {
  xs: { fontSize: 12, lineHeight: 16 },
  sm: { fontSize: 14, lineHeight: 20 },
  base: { fontSize: 16, lineHeight: 24 },
  lg: { fontSize: 18, lineHeight: 22 },
  xl: { fontSize: 20, lineHeight: 28 },
  "2xl": { fontSize: 24, lineHeight: 29 },
  "3xl": { fontSize: 32, lineHeight: 38 },
  "4xl": { fontSize: 40, lineHeight: 44 },
} as const;

export const radius = {
  none: 0,
  sm: 4,
  md: 8,
  lg: 12,
  xl: 16,
  "2xl": 24,
  full: 9999,
} as const;

export const danger = colors.error;

/** sm = cards default, md = hover/dropdown, lg = modal */
export const shadows = {
  sm: {
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 3,
    elevation: 2,
  },
  md: {
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 4,
  },
  lg: {
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 16,
    elevation: 8,
  },
  /** Guest-facing cards and booking panels */
  card: {
    shadowColor: "#1e3a8a",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 20,
    elevation: 4,
  },
  hero: {
    shadowColor: "#1e3a8a",
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.15,
    shadowRadius: 24,
    elevation: 6,
  },
} as const;

/** Guest / customer page surfaces */
export const surfaces = {
  page: "#f8fafc",
  card: "#ffffff",
  muted: "#f1f5f9",
  heroOverlay: "rgba(255,255,255,0.12)",
} as const;

export const gradients = {
  heroStart: "#1e40af",
  heroEnd: "#3b82f6",
} as const;

/** Max content width for customer pages on web */
export const guestLayout = {
  maxWidth: 1280,
  pagePadding: 24,
} as const;

/** Glass / frosted surfaces (apply backdropFilter on web in StyleSheet) */
export const glass = {
  background: "rgba(255, 255, 255, 0.82)",
  backgroundDark: "rgba(15, 23, 42, 0.45)",
  border: "rgba(255, 255, 255, 0.35)",
} as const;

/** Display typography for editorial headings */
export const displayType = {
  title: { fontSize: 36, lineHeight: 42, fontWeight: "800" as const, letterSpacing: -0.8 },
  subtitle: { fontSize: 18, lineHeight: 26, fontWeight: "500" as const },
} as const;

/** Animation durations (ms). Use with Reanimated withTiming(ease-out). */
export const animation = {
  fadeIn: 300,
  slideUp: 300,
  scaleIn: 200,
  hover: 150,
} as const;

export const theme = {
  colors,
  spacing,
  typography,
  radius,
  shadows,
  animation,
  danger,
  surfaces,
  gradients,
  guestLayout,
  glass,
  displayType,
} as const;

export type Theme = typeof theme;
