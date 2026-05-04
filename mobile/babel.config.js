/**
 * Babel config for Expo + NativeWind v2 + Reanimated.
 * On web we skip nativewind/babel to avoid "Use process(css).then(cb) to work with async plugins"
 * and rely on WebTailwindStyles / +html fallback CSS. Set EXPO_PLATFORM=web (see scripts/start-web.js
 * and scripts/export-web.js — `expo export -p web` alone does not set it).
 */
module.exports = function (api) {
  api.cache.using(() => process.env.EXPO_PLATFORM || "");

  const isWeb = process.env.EXPO_PLATFORM === "web";
  const plugins = [
    // Skip NativeWind on web: PostCSS async plugins break Metro sync transform; web uses fallback CSS.
    ...(isWeb ? [] : ["nativewind/babel"]),
    [
      "module-resolver",
      {
        root: ["./"],
        alias: { "@": "./src" },
      },
    ],
    "@babel/plugin-proposal-export-namespace-from",
    "react-native-reanimated/plugin",
  ];

  return {
    presets: ["babel-preset-expo"],
    plugins,
  };
};
