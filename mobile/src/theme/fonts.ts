/**
 * Font families for UI text. All supported app locales use the system stack (LTR languages).
 */
export const FONT_FAMILIES = {
  en: {
    regular: "System",
    medium: "System",
    bold: "System",
  },
} as const;

export type LocaleFontKey = keyof typeof FONT_FAMILIES;
