/**
 * Android: warn on path/java/adb; prepend default adb to PATH when present.
 * Sets EXPO_OFFLINE=1 by default to avoid Expo API fetch crashes (TypeError: bodyStream)
 * when network/proxy blocks native-module version checks.
 */
const { spawn, execSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const isWin = process.platform === "win32";
const cwd = process.cwd();
if (cwd.includes("'")) {
  console.warn("");
  console.warn("[skyline] Project path contains an apostrophe (').");
  console.warn("  Some Android SDK / Node spawn calls fail with ENOENT.");
  console.warn("  Workaround (CMD as Admin once):");
  console.warn('    subst K: "E:\\Project\'s\\Sky-Line-Tours\\Room-Booking"');
  console.warn("    cd /d K:\\skyline_booking\\mobile");
  console.warn("    npm run android");
  console.warn("");
}

const localTools = path.join(
  process.env.LOCALAPPDATA || "",
  "Android",
  "Sdk",
  "platform-tools"
);
const adbExe = path.join(localTools, "adb.exe");

let adbOnPath = false;
if (isWin) {
  try {
    execSync("where adb", { stdio: "pipe", shell: true });
    adbOnPath = true;
  } catch {
    adbOnPath = false;
  }
} else {
  try {
    execSync("command -v adb", { stdio: "pipe", shell: true });
    adbOnPath = true;
  } catch {
    adbOnPath = false;
  }
}

if (!adbOnPath && fs.existsSync(adbExe)) {
  process.env.PATH = localTools + path.delimiter + (process.env.PATH || "");
  adbOnPath = true;
}

if (!adbOnPath) {
  console.warn("[skyline] adb not found on PATH.");
  console.warn("  Add Android SDK platform-tools, e.g.:");
  console.warn(" ", localTools);
  console.warn("  Or Android Studio → SDK Manager → Android SDK location.");
  console.warn("");
}

if (isWin) {
  try {
    execSync("where java", { stdio: "pipe", shell: true });
  } catch {
    console.warn("[skyline] java not found on PATH (needed for Android builds).");
    console.warn("  Install JDK 17+ or set JAVA_HOME to Android Studio's bundled JBR.");
    console.warn("");
  }
}

if (process.env.EXPO_OFFLINE === undefined) {
  process.env.EXPO_OFFLINE = "1";
}

const child = spawn("npx", ["expo", "start", "--android"], {
  stdio: "inherit",
  shell: true,
  env: process.env,
});
child.on("exit", (code) => process.exit(code ?? 0));
