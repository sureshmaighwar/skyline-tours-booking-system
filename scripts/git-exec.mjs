/**
 * Run git from repo root when the path contains characters that break some shells.
 * Usage: node scripts/git-exec.mjs status
 *        node scripts/git-exec.mjs add -A
 */
import { execSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
if (args.length === 0) {
  console.error("Usage: node scripts/git-exec.mjs <git args...>");
  process.exit(1);
}
const r = spawnSync("git", args, { cwd: root, shell: true, stdio: "inherit" });
process.exit(r.status ?? 1);
