/**
 * One-off: replace `isRTL && styles.X` with ternary so TS accepts StyleProp arrays.
 */
const fs = require("fs");
const path = require("path");

function walk(dir, out = []) {
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name);
    if (name === "node_modules" || name === "dist" || name === "web-build") continue;
    const st = fs.statSync(p);
    if (st.isDirectory()) walk(p, out);
    else if (/\.(tsx|ts)$/.test(name)) out.push(p);
  }
  return out;
}

const root = path.join(__dirname, "..");
for (const file of walk(root)) {
  let s = fs.readFileSync(file, "utf8");
  const orig = s;
  s = s.replace(/isRTL && (styles\.\w+)/g, "isRTL ? $1 : undefined");
  s = s.replace(/I18nManager\.isRTL && (styles\.\w+)/g, "I18nManager.isRTL ? $1 : undefined");
  if (s !== orig) {
    fs.writeFileSync(file, s);
    console.log("updated", path.relative(root, file));
  }
}
