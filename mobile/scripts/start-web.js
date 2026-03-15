/**
 * Start Expo web with EXPO_PLATFORM=web so Babel skips NativeWind (avoids PostCSS async error).
 * Usage: node scripts/start-web.js [--clear]   or   npm run web   /   npm run web:clear
 */
process.env.EXPO_PLATFORM = "web";
const { spawnSync } = require("child_process");
const args = ["expo", "start", "--web", ...process.argv.slice(2)];
const r = spawnSync("npx", args, { stdio: "inherit", shell: true });
process.exit(r.status != null ? r.status : 1);
