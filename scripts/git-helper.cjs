/* One-off helper: run git from this repo when shell cannot cd (apostrophe in path). Usage: node scripts/git-helper.cjs status */
const { execSync, spawnSync } = require("child_process");
const path = require("path");
const repoRoot = path.resolve(__dirname, "..");
const args = process.argv.slice(2);
if (args.length === 0) {
  console.error("Usage: node scripts/git-helper.cjs <git-args...>");
  process.exit(1);
}
const r = spawnSync("git", args, { cwd: repoRoot, shell: true, stdio: "inherit" });
process.exit(r.status ?? 1);
