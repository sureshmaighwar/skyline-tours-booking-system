Stayline logo export package

App bundling (Metro / Expo)
- src/constants/brandAssets.ts requires the files below. If any are missing, `npm install` and `npm run web`
  run `scripts/ensure-brand-assets.cjs`, which writes tiny placeholder PNGs so Metro never 500s.
- Replace those placeholders with your real exports from this package (same paths / filenames).
- If your machine shows logos but this clone does not, the binaries were never copied into `assets/images/`
  (only PLACE_EXPORTS_HERE.txt is not enough — you need the actual .png / .ico files in this folder).

What is included
- full-logo/: cropped, web-ready full logo PNG files
- icon/: cropped icon-only PNG files based on the window mark
- favicon.ico
- favicon-16x16.png
- favicon-32x32.png
- apple-touch-icon.png
- android-chrome-192x192.png
- android-chrome-512x512.png
- site.webmanifest
- favicon-html-snippet.txt

Recommended use
- Header / navbar logo: full-logo/stayline-logo-horizontal-600w.png or 800w
- Website footer: full-logo/stayline-logo-horizontal-400w.png
- Social/profile/logo tile: full-logo/stayline-logo-square-512x512.png
- Favicon/browser tab: favicon.ico
- PWA / app icon: android-chrome-192x192.png and android-chrome-512x512.png

Important
These files were exported from your uploaded raster logo image, not from a vector source file.
For true print-grade scaling, SVG / AI / EPS would be the professional master format.
