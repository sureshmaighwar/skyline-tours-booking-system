/**
 * Ensures brand image files exist so Metro `require(...)` paths never 404/500.
 * Writes a tiny valid PNG anywhere a file is missing — replace with real exports
 * from your design package (see assets/images/README.txt).
 *
 * Also mirrors favicon / PWA files into `public/` so /favicon-32x32.png etc. work on web.
 */
const fs = require("fs");
const path = require("path");

const mobileRoot = path.join(__dirname, "..");
const imagesRoot = path.join(mobileRoot, "assets", "images");
const publicRoot = path.join(mobileRoot, "public");

// 1×1 PNG — replace with real Stayline art when available
const pngB64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
const pngBuf = Buffer.from(pngB64, "base64");

/** Paths under assets/images/ (bundled by Metro). */
const bundledRelative = [
  "full-logo/stayline-logo-horizontal-600w.png",
  "full-logo/stayline-logo-horizontal-400w.png",
  "full-logo/stayline-logo-square-512x512.png",
  "icon/android-chrome-192x192.png",
  "icon/android-chrome-512x512.png",
  "favicon-32x32.png",
  "favicon-16x16.png",
  "apple-touch-icon.png",
  "splash.png",
  "adaptive-icon.png",
  "notification-icon.png",
  "icon.png",
];

/** Served at site root on web (see app/+html.tsx, site.webmanifest). */
const publicMirrorNames = [
  "favicon-32x32.png",
  "favicon-16x16.png",
  "apple-touch-icon.png",
  "android-chrome-192x192.png",
  "android-chrome-512x512.png",
];

function writeIfMissing(absPath, buf) {
  if (fs.existsSync(absPath)) return false;
  fs.mkdirSync(path.dirname(absPath), { recursive: true });
  fs.writeFileSync(absPath, buf);
  return true;
}

let placeholdersCreated = 0;

for (const rel of bundledRelative) {
  const dest = path.join(imagesRoot, rel);
  if (writeIfMissing(dest, pngBuf)) {
    console.log("ensure-brand-assets: created", path.relative(mobileRoot, dest));
    placeholdersCreated++;
  }
}

fs.mkdirSync(publicRoot, { recursive: true });

const faviconFallback = path.join(imagesRoot, "favicon-32x32.png");
const squareLogoFallback = path.join(imagesRoot, "full-logo", "stayline-logo-square-512x512.png");

function fileSizeSafe(absPath) {
  try {
    return fs.statSync(absPath).size;
  } catch {
    return 0;
  }
}

for (const name of publicMirrorNames) {
  const fromImages = path.join(imagesRoot, name.startsWith("android-chrome") ? `icon/${name}` : name);
  const destPublic = path.join(publicRoot, name);
  if (fs.existsSync(fromImages)) {
    fs.copyFileSync(fromImages, destPublic);
  } else if (!fs.existsSync(destPublic) && fs.existsSync(faviconFallback)) {
    fs.copyFileSync(faviconFallback, destPublic);
    console.log("ensure-brand-assets: mirrored to public/", name, "(fallback favicon-32x32)");
  }
}

// If icon PNGs are placeholders (1x1), replace them using the real square logo when available.
const iconTargets = [
  path.join(imagesRoot, "icon", "android-chrome-192x192.png"),
  path.join(imagesRoot, "icon", "android-chrome-512x512.png"),
  path.join(imagesRoot, "favicon-32x32.png"),
  path.join(imagesRoot, "favicon-16x16.png"),
  path.join(imagesRoot, "apple-touch-icon.png"),
];
if (fs.existsSync(squareLogoFallback) && fileSizeSafe(squareLogoFallback) > 1024) {
  for (const target of iconTargets) {
    const s = fileSizeSafe(target);
    if (s > 0 && s < 500) {
      fs.copyFileSync(squareLogoFallback, target);
      console.log(
        "ensure-brand-assets: replaced placeholder icon with square-logo fallback:",
        path.relative(mobileRoot, target)
      );
    }
  }
  // Re-mirror resolved icons to public/ for browser tab + PWA links.
  for (const name of publicMirrorNames) {
    const fromImages = path.join(imagesRoot, name.startsWith("android-chrome") ? `icon/${name}` : name);
    const destPublic = path.join(publicRoot, name);
    if (fs.existsSync(fromImages)) fs.copyFileSync(fromImages, destPublic);
  }
}

/** Browser tab: real ICO from your export package (not generated). */
const faviconIcoSrc = path.join(imagesRoot, "favicon.ico");
const faviconIcoPublic = path.join(publicRoot, "favicon.ico");
if (fs.existsSync(faviconIcoSrc)) {
  fs.copyFileSync(faviconIcoSrc, faviconIcoPublic);
}

let manifestCopied = false;
const manifestSrc = path.join(imagesRoot, "site.webmanifest");
const manifestDest = path.join(publicRoot, "site.webmanifest");
if (fs.existsSync(manifestSrc) && !fs.existsSync(manifestDest)) {
  fs.copyFileSync(manifestSrc, manifestDest);
  console.log("ensure-brand-assets: copied site.webmanifest → public/");
  manifestCopied = true;
}

const horizontal600 = path.join(imagesRoot, "full-logo", "stayline-logo-horizontal-600w.png");
if (fs.existsSync(horizontal600)) {
  try {
    if (fs.statSync(horizontal600).size < 500) {
      console.warn(
        "ensure-brand-assets: full-logo/stayline-logo-horizontal-600w.png is very small — likely the 1×1 placeholder. " +
          "Copy your real exports into assets/images/ (see assets/images/README.txt) so the header logo and favicons look correct."
      );
    }
  } catch (_e) {
    /* ignore */
  }
}

if (placeholdersCreated === 0 && !manifestCopied) {
  console.log("ensure-brand-assets: OK (public/ synced from assets/images when sources exist).");
} else if (placeholdersCreated > 0) {
  console.log(
    `ensure-brand-assets: wrote ${placeholdersCreated} placeholder PNG(s). Replace with real files per assets/images/README.txt.`
  );
}
