/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./app/**/*.{js,jsx,ts,tsx}",
    "./src/**/*.{js,jsx,ts,tsx}",
    "../shared/**/*.{js,jsx,ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: "#1976d2",
          dark: "#1565c0",
          light: "#42a5f5",
        },
        secondary: {
          DEFAULT: "#9c27b0",
          dark: "#7b1fa2",
          light: "#ba68c8",
        },
        success: { DEFAULT: "#2e7d32", light: "#4caf50" },
        warning: { DEFAULT: "#ed6c02", light: "#ff9800" },
        error: { DEFAULT: "#d32f2f", light: "#ef5350" },
        info: { DEFAULT: "#0288d1", light: "#03a9f4" },
      },
      fontFamily: {
        sans: ["System"],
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
      boxShadow: {
        sm: "0 1px 2px 0 rgb(0 0 0 / 0.05)",
        md: "0 2px 4px -1px rgb(0 0 0 / 0.08)",
        lg: "0 4px 8px -2px rgb(0 0 0 / 0.12)",
      },
    },
  },
  plugins: [],
};
