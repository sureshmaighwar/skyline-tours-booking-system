/**
 * Metro config for Expo. NativeWind v2 uses the Babel plugin to compile
 * className to StyleSheet; no Metro CSS loader required.
 */
const { getDefaultConfig } = require("@expo/metro-config");
const path = require("path");
const fs = require("fs");

const projectRoot = __dirname;
const monorepoRoot = path.resolve(projectRoot, "..");
const sharedRoot = path.resolve(monorepoRoot, "shared");

const config = getDefaultConfig(projectRoot);

// Monorepo: watch `shared/` only — NOT the whole skyline_booking tree. Watching the parent repo
// makes Metro hit booking.com_scraping/.booking_browser_profile (Chrome/Playwright lock files
// like SingletonCookie) → EACCES and web start fails.
if (fs.existsSync(sharedRoot)) {
  config.watchFolders = [sharedRoot];
  config.resolver.nodeModulesPaths = [
    path.resolve(projectRoot, "node_modules"),
    path.resolve(monorepoRoot, "node_modules"),
  ];
  config.resolver.disableHierarchicalLookup = false;
  config.resolver.extraNodeModules = {
    "@shared": sharedRoot,
  };
}

// Web platform support and proper MIME types for JS/CSS
config.resolver.sourceExts = [...config.resolver.sourceExts, "mjs", "cjs", "css"];

// Do not override transformer.getTransformOptions – Expo default handles web bundle correctly.
// Custom getTransformOptions (e.g. experimentalImportSupport: false) can cause 500 on web.

// Skip Sentry Metro to avoid 500 on web bundle; re-enable for native release builds if needed via EXPO_USE_SENTRY_METRO=1
let finalConfig = config;
if (process.env.EXPO_USE_SENTRY_METRO === "1") {
  try {
    const { getSentryExpoConfig } = require("@sentry/react-native/metro");
    finalConfig = getSentryExpoConfig(projectRoot, { config });
  } catch (e) {
    // Sentry metro not available or throws – use default config
  }
}

module.exports = finalConfig;
