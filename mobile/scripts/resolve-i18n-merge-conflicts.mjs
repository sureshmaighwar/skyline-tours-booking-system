/**
 * One-off: remove git merge conflict markers in locale translation.json files, keeping HEAD side.
 * Run from repo root: node mobile/scripts/resolve-i18n-merge-conflicts.mjs
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const localesDir = path.join(__dirname, "..", "src", "i18n", "locales");

const dirs = ["da", "de", "el", "es", "fr", "it", "ja", "ko", "ru", "tr", "zh-Hans"];
// Multiline: <<<<<<< HEAD ... ======= ... >>>>>>> commit
const re =
  /^<<<<<<< HEAD\r?\n([\s\S]*?)^=======\r?\n[\s\S]*?^>>>>>>> [^\r\n]+\r?\n/gm;

for (const d of dirs) {
  const p = path.join(localesDir, d, "translation.json");
  if (!fs.existsSync(p)) {
    console.warn("skip missing", p);
    continue;
  }
  let s = fs.readFileSync(p, "utf8");
  const next = s.replace(re, (_, head) => head);
  if (next === s) {
    console.warn("no conflicts resolved:", d);
    continue;
  }
  if (/^<<<<<<< |^=======\r?$|^>>>>>>> /m.test(next)) {
    console.error("still has markers:", d);
    process.exitCode = 1;
    continue;
  }
  fs.writeFileSync(p, next, "utf8");
  console.log("resolved", d);
}
