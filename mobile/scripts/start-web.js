/**
 * Start Expo web with EXPO_PLATFORM=web so Babel skips NativeWind (avoids PostCSS async error).
 * Usage: node scripts/start-web.js [--clear]   or   npm run web   /   npm run web:clear
 *
 * Runs ensure-brand-assets first so `public/` favicons exist even if postinstall was skipped,
 * and so mirrors pick up newly dropped PNGs under assets/images/.
 */
const path = require("path");
const { spawnSync } = require("child_process");

const mobileRoot = path.join(__dirname, "..");
const ensure = spawnSync(process.execPath, [path.join(__dirname, "ensure-brand-assets.cjs")], {
  cwd: mobileRoot,
  stdio: "inherit",
});
if (ensure.status !== 0 && ensure.status != null) {
  process.exit(ensure.status);
}

process.env.EXPO_PLATFORM = "web";
const args = ["expo", "start", "--web", ...process.argv.slice(2)];
const r = spawnSync("npx", args, { cwd: mobileRoot, stdio: "inherit", shell: true });
process.exit(r.status != null ? r.status : 1);
