/**
 * Web production export with EXPO_PLATFORM=web so Babel skips nativewind/babel
 * (otherwise PostCSS hits "Use process(css).then(cb) to work with async plugins").
 *
 * Usage: node scripts/export-web.js [-- ...extra expo export args]
 *        npm run web:build
 */
const path = require("path");
const fs = require("fs");
const { spawnSync } = require("child_process");

const mobileRoot = path.join(__dirname, "..");
const expoPkg = path.join(mobileRoot, "node_modules", "expo", "package.json");
const expoBin = path.join(
  mobileRoot,
  "node_modules",
  ".bin",
  process.platform === "win32" ? "expo.cmd" : "expo"
);

if (!fs.existsSync(expoPkg)) {
  console.error(
    "expo is not installed in node_modules (npm ci likely left a partial install).\n" +
      "On the VPS run:\n" +
      "  cd mobile && rm -rf node_modules && npm cache clean --force && npm ci\n" +
      "Then re-run deploy."
  );
  process.exit(1);
}
const ensure = spawnSync(process.execPath, [path.join(__dirname, "ensure-brand-assets.cjs")], {
  cwd: mobileRoot,
  stdio: "inherit",
});
if (ensure.status !== 0 && ensure.status != null) {
  process.exit(ensure.status);
}

const extra = process.argv.slice(2);
const exportArgs = ["export", "-p", "web", ...extra];
const exportEnv = { ...process.env, EXPO_PLATFORM: "web" };

const r = fs.existsSync(expoBin)
  ? spawnSync(expoBin, exportArgs, {
      cwd: mobileRoot,
      stdio: "inherit",
      env: exportEnv,
    })
  : spawnSync("npx", ["expo", ...exportArgs], {
      cwd: mobileRoot,
      stdio: "inherit",
      shell: true,
      env: exportEnv,
    });
process.exit(r.status != null ? r.status : 1);
