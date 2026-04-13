/**
 * Tailwind for NativeWind v2. On web, `babel.config.js` skips `nativewind/babel` and Metro
 * serves RN without PostCSS @tailwind — use `WebTailwindStyles` + `tailwind:web` for CSS.
 * Do not add `@tailwind` injection in JS on web (Constructable Stylesheets reject @import).
 * @type {import('tailwindcss').Config}
 */
module.exports = {
  content: [
    "./app/**/*.{js,jsx,ts,tsx}",
    "./app/**/*.web.{js,jsx,ts,tsx}",
    "./src/**/*.{js,jsx,ts,tsx}",
    "./src/**/*.web.{js,jsx,ts,tsx}",
    "./index.{js,ts,tsx}",
    "../shared/**/*.{js,jsx,ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: "#1e40af",
          dark: "#1e3a8a",
          light: "#3b82f6",
        },
        secondary: {
          DEFAULT: "#3b82f6",
          dark: "#2563eb",
          light: "#60a5fa",
        },
        accent: {
          DEFAULT: "#ec4899",
          dark: "#db2777",
          light: "#f472b6",
        },
        success: { DEFAULT: "#2e7d32", light: "#4caf50" },
        warning: { DEFAULT: "#ed6c02", light: "#ff9800" },
        error: { DEFAULT: "#d32f2f", light: "#ef5350" },
        danger: "#d32f2f",
        info: { DEFAULT: "#0288d1", light: "#03a9f4" },
      },
      fontFamily: {
        sans: ["System", "Inter", "Poppins", "sans-serif"],
        arabic: ["Tajawal_400Regular", "Tajawal_500Medium", "Tajawal_700Bold", "System", "sans-serif"],
        urdu: ["NotoNastaliqUrdu_400Regular", "NotoNastaliqUrdu_500Medium", "NotoNastaliqUrdu_700Bold", "System", "sans-serif"],
      },
      keyframes: {
        "fade-in": { "0%": { opacity: "0" }, "100%": { opacity: "1" } },
        "slide-up": { "0%": { transform: "translateY(10px)", opacity: "0" }, "100%": { transform: "translateY(0)", opacity: "1" } },
        "scale-in": { "0%": { transform: "scale(0.95)", opacity: "0" }, "100%": { transform: "scale(1)", opacity: "1" } },
      },
      animation: {
        "fade-in": "fade-in 0.3s ease-out forwards",
        "slide-up": "slide-up 0.35s ease-out forwards",
        "scale-in": "scale-in 0.25s ease-out forwards",
      },
      spacing: {
        0: "0",
        1: "4px",
        2: "8px",
        3: "12px",
        4: "16px",
        5: "20px",
        6: "24px",
        8: "32px",
        10: "40px",
        12: "48px",
        16: "64px",
        20: "80px",
        24: "96px",
      },
      fontSize: {
        xs: ["12px", { lineHeight: "16px" }],
        sm: ["14px", { lineHeight: "20px" }],
        base: ["16px", { lineHeight: "24px" }],
        lg: ["18px", { lineHeight: "28px" }],
        xl: ["20px", { lineHeight: "28px" }],
        "2xl": ["24px", { lineHeight: "32px" }],
        "3xl": ["30px", { lineHeight: "36px" }],
      },
      borderRadius: {
        none: "0",
        sm: "4px",
        md: "8px",
        lg: "12px",
        xl: "16px",
        "2xl": "24px",
        full: "9999px",
      },
      // Disable boxShadow in theme so NativeWind doesn't pass CSS shadows to css-to-react-native
      // (that library fails on Tailwind's default "rgb(0 0 0 / 0.05)" etc., causing 500 on bundle).
      // Web still gets shadows from WebTailwindStyles / +html fallback CSS.
      boxShadow: {
        none: "none",
        sm: "none",
        DEFAULT: "none",
        md: "none",
        lg: "none",
        xl: "none",
        "2xl": "none",
        inner: "none",
      },
    },
  },
  plugins: [],
};
