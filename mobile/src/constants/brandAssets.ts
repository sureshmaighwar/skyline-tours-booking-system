/**
 * Stayline brand images — headers, footer, hero, auth (Metro `require`).
 *
 * Real artwork: copy the PNG/ICO files into assets/images/ exactly as listed below (see assets/images/README.txt).
 * If any path is missing, `npm install` / `npm run web` runs scripts/ensure-brand-assets.cjs and writes tiny
 * placeholder PNGs so Metro builds — they look “empty” in the UI until you replace them with your real exports.
 */
import type { ImageSourcePropType } from "react-native";

export const brandLogoHorizontal: ImageSourcePropType = require("../../assets/images/full-logo/stayline-logo-horizontal-600w.png");

/** Slightly smaller horizontal mark for footer / tight layouts */
export const brandLogoHorizontalCompact: ImageSourcePropType = require("../../assets/images/full-logo/stayline-logo-horizontal-400w.png");

/** Square mark — splash-style surfaces, avatars */
export const brandLogoSquare: ImageSourcePropType = require("../../assets/images/full-logo/stayline-logo-square-512x512.png");

export const brandAppIcon: ImageSourcePropType = require("../../assets/images/icon/android-chrome-192x192.png");

export const brandAppIconLarge: ImageSourcePropType = require("../../assets/images/icon/android-chrome-512x512.png");
