/**
 * Babel config for Expo + NativeWind v2 + Reanimated.
 * On web we skip nativewind/babel to avoid "Use process(css).then(cb) to work with async plugins"
 * and rely on WebTailwindStyles / +html fallback CSS. Set EXPO_PLATFORM=web (see scripts/start-web.js
 * and scripts/export-web.js — `expo export -p web` alone does not set it).
 */
module.exports = function (api) {
  api.cache.using(
    () =>
      `${process.env.EXPO_PLATFORM || ""}:${process.env.NODE_ENV || ""}:${process.env.JEST_WORKER_ID ? "jest" : ""}`
  );

  const skipNativeWind =
    process.env.EXPO_PLATFORM === "web" ||
    process.env.NODE_ENV === "test" ||
    Boolean(process.env.JEST_WORKER_ID);
  const plugins = [
    // Skip NativeWind on web/Jest: PostCSS async plugins break sync Babel transform.
    ...(skipNativeWind ? [] : ["nativewind/babel"]),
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
