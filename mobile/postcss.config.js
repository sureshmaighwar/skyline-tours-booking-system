// PostCSS config: used by Metro (web) to process global.css with Tailwind.
// Native builds do not use this; they use NativeWind babel plugin instead.
module.exports = {
  plugins: {
    tailwindcss: {},
    autoprefixer: {},
  },
};
