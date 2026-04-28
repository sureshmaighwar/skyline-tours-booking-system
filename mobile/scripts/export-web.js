/**
 * Static web export with EXPO_PLATFORM=web so Babel skips nativewind/babel.
 * Without this, Metro hits: "Use process(css).then(cb) to work with async plugins"
 * (NativeWind PostCSS path is sync-incompatible with web bundle).
 *
 * Usage: npm run web:build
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

const env = { ...process.env, EXPO_PLATFORM: "web" };
const r = spawnSync("npx", ["expo", "export", "-p", "web"], {
  cwd: mobileRoot,
  stdio: "inherit",
  shell: true,
  env,
});
process.exit(r.status != null ? r.status : 1);
