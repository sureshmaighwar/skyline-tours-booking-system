/**
 * Font families for i18n: Tajawal (Arabic), Noto Nastaliq Urdu (Urdu), system default (English).
 * Load these in root layout with useFonts.
 */
export const FONT_FAMILIES = {
  en: {
    regular: "System",
    medium: "System",
    bold: "System",
  },
  ar: {
    regular: "Tajawal_400Regular",
    medium: "Tajawal_500Medium",
    bold: "Tajawal_700Bold",
  },
  ur: {
    regular: "NotoNastaliqUrdu_400Regular",
    medium: "NotoNastaliqUrdu_500Medium",
    bold: "NotoNastaliqUrdu_700Bold",
  },
} as const;

export type LocaleFontKey = keyof typeof FONT_FAMILIES;
