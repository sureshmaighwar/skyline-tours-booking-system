/**
 * iOS Simulator requires macOS + Xcode. On Windows/Linux, avoid broken `open` / App Store prompts.
 * Forwards --clear to Metro as -c when falling back to plain `expo start`.
 */
const { spawn } = require("child_process");

const wantClear = process.argv.includes("--clear");

if (process.platform !== "darwin") {
  console.warn("");
  console.warn("[skyline] `expo start --ios` only works on macOS with Xcode installed.");
  console.warn("  Your OS: " + process.platform);
  console.warn("  On Windows: use  npm run web  or  npm start  and open the app in Expo Go on an iPhone,");
  console.warn("  or use EAS Build for a dev client. You cannot run the iOS Simulator here.");
  console.warn("");
  console.warn("Starting Metro only" + (wantClear ? " (cache cleared)" : "") + "...\n");
  const args = ["expo", "start"];
  if (wantClear) args.push("-c");
  const child = spawn("npx", args, { stdio: "inherit", shell: true, env: process.env });
  child.on("exit", (code) => process.exit(code ?? 0));
} else {
  const args = ["expo", "start", "--ios"];
  if (wantClear) args.push("--clear");
  const child = spawn("npx", args, { stdio: "inherit", shell: true, env: process.env });
  child.on("exit", (code) => process.exit(code ?? 0));
}
