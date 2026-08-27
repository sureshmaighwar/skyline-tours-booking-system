/**
 * Reads en/translation.json, translates unique leaf strings via LibreTranslate (POST), then Lingva (GET),
 * then MyMemory; rebuilds nested JSON per target locale, writes mobile/src/i18n/locales/<lang>/translation.json
 *
 * Usage (from mobile/): node scripts/fill-translation-locales.mjs
 * Optional: ONLY_LANG=de node scripts/fill-translation-locales.mjs
 * Optional: LIBRETRANSLATE_URL=https://libretranslate.com (comma-separated = fallbacks)
 * Optional: LIBRETRANSLATE_API_KEY=... when your instance requires a key
 * Optional: MYMEMORY_EMAIL=you@domain.com — raises MyMemory daily quota (fallback API)
 * Optional: LINGVA_URL=https://lingva.ml (comma-separated) — Lingva GET /api/v1/{src}/{tgt}/{q} fallback when Libre fails
 * Optional: FILL_I18N_DELAY_MS — ms between strings when FILL_I18N_CONCURRENCY=1 only
 * Optional: FILL_I18N_CONCURRENCY — parallel in-flight translations per locale (default 6, max 20). Much faster than serial.
 * Optional: FILL_I18N_SKIP_MYMEMORY=1 — never call MyMemory (faster when quota is dead; Lingva failures → EN).
 * Optional: FILL_I18N_FETCH_TIMEOUT_MS — per HTTP request timeout (default 28000). Prevents hung fetches.
 *
 * Caches responses in scripts/.translation-cache/ to avoid re-hitting the API.
 * zh-Hans uses LibreTranslate target code "zh" (simplified Chinese).
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import crypto from "crypto";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MOBILE_ROOT = path.join(__dirname, "..");
const EN_PATH = path.join(MOBILE_ROOT, "src/i18n/locales/en/translation.json");
const CACHE_DIR = path.join(__dirname, ".translation-cache");

/** Normalize base URL (no trailing slash, no /translate suffix). */
function normalizeLibreBase(raw) {
  let u = String(raw || "").trim().replace(/\/$/, "");
  if (u.endsWith("/translate")) u = u.slice(0, -"/translate".length);
  return u;
}

/**
 * Public instances often return HTML (captcha, outage page, or web UI) while still HTTP 200.
 * Default list tries several mirrors; override with LIBRETRANSLATE_URL (comma-separated).
 */
function resolveLibreBases() {
  const fromEnv = process.env.LIBRETRANSLATE_URL?.trim();
  if (fromEnv) {
    return [...new Set(fromEnv.split(",").map((s) => normalizeLibreBase(s)).filter(Boolean))];
  }
  // libretranslate.de often serves HTML on /translate even when /languages works; keep last.
  return [
    "https://libretranslate.com",
    "https://translate.argosopentech.com",
    "https://libretranslate.de",
  ];
}

/** LibreTranslate `target` code -> MyMemory `langpair` right side (see mymemory.translated.net). */
const MYMEMORY_TARGET = {
  de: "de",
  fr: "fr",
  es: "es",
  ko: "ko",
  ja: "ja",
  zh: "zh-CN",
  da: "da",
  el: "el",
  tr: "tr",
  it: "it",
  ru: "ru",
};

const LIBRE_BASES = resolveLibreBases();
/** After a successful translate, prefer this host for the rest of the run. */
let preferredBaseIndex = 0;

/** Lingva instances (JSON `translation` field). Public Libre /translate often returns HTML. */
function resolveLingvaBases() {
  const fromEnv = process.env.LINGVA_URL?.trim();
  if (fromEnv) {
    return [...new Set(fromEnv.split(",").map((s) => String(s).trim().replace(/\/$/, "")).filter(Boolean))];
  }
  return [
    "https://lingva.ml",
    "https://translate.jae.fi",
    "https://lingva.lunar.icu",
    "https://translate.igna.wtf",
  ];
}

const LINGVA_BASES = resolveLingvaBases();
let preferredLingvaIndex = 0;

/** Set by probeLibreTranslatePost(): true if POST /translate works on at least one base. */
let libreTranslatePostOk = false;

/** After first MyMemory 429/quota response, skip MyMemory for the rest of the run (saves minutes). */
let myMemoryKnownBad = false;

function resolveInterStringDelayMs() {
  const parsed = Number(process.env.FILL_I18N_DELAY_MS);
  if (Number.isFinite(parsed) && parsed >= 0) return parsed;
  return libreTranslatePostOk ? 80 : 120;
}

function resolveConcurrency() {
  const n = Number(process.env.FILL_I18N_CONCURRENCY);
  if (Number.isFinite(n) && n >= 1) return Math.min(20, Math.floor(n));
  return 6;
}

/** Node fetch has no default timeout; public APIs can stall forever and block the whole locale queue. */
function resolveFetchTimeoutMs() {
  const n = Number(process.env.FILL_I18N_FETCH_TIMEOUT_MS);
  if (Number.isFinite(n) && n >= 8000) return n;
  return 28_000;
}

async function fetchWithTimeout(url, init = {}) {
  const timeoutMs = resolveFetchTimeoutMs();
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } catch (e) {
    if (e && e.name === "AbortError") {
      throw new Error(`Request timed out after ${timeoutMs}ms`);
    }
    throw e;
  } finally {
    clearTimeout(t);
  }
}

/** i18n folder name -> Lingva target code */
const TARGETS = [
  ["de", "de"],
  ["fr", "fr"],
  ["es", "es"],
  ["ko", "ko"],
  ["ja", "ja"],
  ["zh-Hans", "zh"],
  ["da", "da"],
  ["el", "el"],
  ["tr", "tr"],
  ["it", "it"],
  ["ru", "ru"],
];

function hash(s) {
  return crypto.createHash("sha256").update(s).digest("hex").slice(0, 24);
}

function flattenLeaves(obj, prefix = "") {
  const out = [];
  if (obj === null || typeof obj !== "object") return out;
  for (const k of Object.keys(obj)) {
    const p = prefix ? `${prefix}.${k}` : k;
    const v = obj[k];
    if (typeof v === "string") out.push([p, v]);
    else if (v && typeof v === "object" && !Array.isArray(v)) out.push(...flattenLeaves(v, p));
  }
  return out;
}

function setDeep(root, dotPath, value) {
  const parts = dotPath.split(".");
  let cur = root;
  for (let i = 0; i < parts.length - 1; i++) {
    const p = parts[i];
    if (!cur[p] || typeof cur[p] !== "object") cur[p] = {};
    cur = cur[p];
  }
  cur[parts[parts.length - 1]] = value;
}

function buildTree(flatPairs) {
  const root = {};
  for (const [dotPath, val] of flatPairs) setDeep(root, dotPath, val);
  return root;
}

async function translatePost(base, sourceLang, targetLang, text) {
  const payload = {
    q: text,
    source: sourceLang,
    target: targetLang,
    format: "text",
  };
  const apiKey = process.env.LIBRETRANSLATE_API_KEY?.trim();
  if (apiKey) payload.api_key = apiKey;

  const res = await fetchWithTimeout(`${base}/translate`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      "User-Agent": "skyline-tours-mobile/1.0 (fill-translation-locales.mjs)",
    },
    body: JSON.stringify(payload),
  });

  const raw = await res.text().catch(() => "");
  if (!res.ok) {
    throw new Error(`LibreTranslate HTTP ${res.status} at ${base}: ${raw.slice(0, 200)}`);
  }

  const trimmed = raw.trim();
  if (trimmed.startsWith("<") || trimmed.startsWith("<!")) {
    throw new Error(
      `LibreTranslate returned HTML at ${base}/translate (wrong route, outage, or bot wall). Try LIBRETRANSLATE_URL=another instance.`,
    );
  }

  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new Error(`LibreTranslate non-JSON at ${base}: ${raw.slice(0, 160)}`);
  }

  if (data && typeof data.error === "string") {
    throw new Error(`LibreTranslate at ${base}: ${data.error}`);
  }

  const t = data?.translatedText;
  if (typeof t !== "string") throw new Error(`Bad LibreTranslate JSON at ${base} (no translatedText)`);
  return t;
}

/**
 * Lingva: GET /api/v1/{source}/{target}/{urlEncodedQuery}
 * Official handler returns 404 unless the path splits into exactly [source, target, query].
 * Raw "/" in the query becomes "%2F"; many proxies decode that into extra path segments → 404.
 * So: split the string on "/", translate each segment (no "/" left in the path segment), rejoin.
 */
async function translateLingvaNoSlashSegment(sourceLang, targetLang, text) {
  if (!text) return "";

  const maxChunk = 220;
  const parts = [];
  let rest = text;
  while (rest.length > 0) {
    let piece = rest.slice(0, maxChunk);
    if (piece.length < rest.length) {
      const cut = piece.lastIndexOf(" ");
      if (cut > maxChunk * 0.4) piece = rest.slice(0, cut + 1);
    }
    if (piece.length === 0) piece = rest.slice(0, maxChunk);
    parts.push(piece);
    rest = rest.slice(piece.length);
  }

  const out = [];
  for (const piece of parts) {
    const enc = encodeURIComponent(piece);
    const errs = [];
    let got = null;
    for (let i = 0; i < LINGVA_BASES.length; i++) {
      const idx = (preferredLingvaIndex + i) % LINGVA_BASES.length;
      const base = LINGVA_BASES[idx];
      const url = `${base}/api/v1/${sourceLang}/${targetLang}/${enc}`;
      try {
        const res = await fetchWithTimeout(url, {
          headers: {
            Accept: "application/json",
            "User-Agent": "skyline-tours-mobile/1.0 (fill-translation-locales.mjs)",
          },
        });
        const raw = await res.text().catch(() => "");
        const trimmed = raw.trim();
        if (!res.ok || trimmed.startsWith("<")) {
          errs.push(`${base}: HTTP ${res.status}`);
          continue;
        }
        let data;
        try {
          data = JSON.parse(raw);
        } catch {
          errs.push(`${base}: non-JSON`);
          continue;
        }
        if (data && typeof data.error === "string" && data.error.length > 0) {
          errs.push(`${base}: ${data.error.slice(0, 80)}`);
          continue;
        }
        const t = data?.translation;
        if (typeof t !== "string") {
          errs.push(`${base}: missing translation`);
          continue;
        }
        preferredLingvaIndex = idx;
        got = t;
        break;
      } catch (e) {
        errs.push(`${base}: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    if (got === null) {
      throw new Error(`Lingva failed (${errs.join("; ")})`);
    }
    out.push(got);
    if (parts.length > 1) await sleep(25);
  }
  return out.join("");
}

async function translateLingva(sourceLang, targetLang, text) {
  if (!text) return "";
  if (!text.includes("/")) {
    return translateLingvaNoSlashSegment(sourceLang, targetLang, text);
  }
  const segments = text.split("/");
  const translated = [];
  for (const seg of segments) {
    translated.push(await translateLingvaNoSlashSegment(sourceLang, targetLang, seg));
  }
  return translated.join("/");
}

/**
 * Public LibreTranslate /translate often returns HTML (keyed API, WAF) while /languages is JSON.
 * Fallback: MyMemory get API (JSON), chunked for long strings.
 */
async function translateMyMemory(sourceLang, targetLang, text) {
  const tgt = MYMEMORY_TARGET[targetLang];
  if (!tgt) throw new Error(`MyMemory: unsupported target "${targetLang}"`);

  const maxChunk = 450;
  const parts = [];
  let rest = text;
  while (rest.length > 0) {
    let piece = rest.slice(0, maxChunk);
    if (piece.length < rest.length) {
      const cut = piece.lastIndexOf(" ");
      if (cut > maxChunk * 0.4) piece = rest.slice(0, cut + 1);
    }
    if (piece.length === 0) piece = rest.slice(0, maxChunk);
    parts.push(piece);
    rest = rest.slice(piece.length);
  }

  const email = process.env.MYMEMORY_EMAIL?.trim();
  const out = [];
  for (const piece of parts) {
    const qs = new URLSearchParams({
      q: piece,
      langpair: `${sourceLang}|${tgt}`,
    });
    if (email) qs.set("de", email);

    if (myMemoryKnownBad || process.env.FILL_I18N_SKIP_MYMEMORY === "1") {
      throw new Error("MyMemory skipped (quota exhausted earlier or FILL_I18N_SKIP_MYMEMORY=1)");
    }

    const url = `https://api.mymemory.translated.net/get?${qs.toString()}`;
    const res = await fetchWithTimeout(url, {
      headers: { "User-Agent": "skyline-tours-mobile/1.0 (fill-translation-locales.mjs)" },
    });
    const raw = await res.text().catch(() => "");
    const trimmed = raw.trim();
    if (trimmed.startsWith("<")) {
      throw new Error("MyMemory returned HTML (blocked or bad gateway)");
    }
    let data;
    try {
      data = JSON.parse(raw);
    } catch {
      throw new Error(`MyMemory non-JSON: ${raw.slice(0, 120)}`);
    }

    const st = data.responseStatus;
    const rateLimited = st === 429 || res.status === 429 || data.quotaFinished;
    if (rateLimited) {
      myMemoryKnownBad = true;
      console.warn("  MyMemory quota/rate hit — skipping MyMemory for the rest of this run (use Lingva / self-hosted or MYMEMORY_EMAIL).");
      throw new Error(`MyMemory quota/rate (HTTP ${st})`);
    }
    if (st === 403) {
      throw new Error(`MyMemory forbidden (HTTP ${st})`);
    }
    if (st !== 200 && data.responseData?.error) {
      throw new Error(`MyMemory: ${data.responseData.error}`);
    }

    const t = data.responseData?.translatedText;
    if (typeof t !== "string") throw new Error("MyMemory: missing translatedText");
    out.push(t);
    if (parts.length > 1) await sleep(200);
  }
  return out.join("");
}

async function translateOne(sourceLang, targetLang, text) {
  const libreErrors = [];
  if (libreTranslatePostOk) {
    for (let i = 0; i < LIBRE_BASES.length; i++) {
      const idx = (preferredBaseIndex + i) % LIBRE_BASES.length;
      const base = LIBRE_BASES[idx];
      try {
        const out = await translatePost(base, sourceLang, targetLang, text);
        preferredBaseIndex = idx;
        return out;
      } catch (e) {
        libreErrors.push(`${base}: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
  }

  try {
    return await translateLingva(sourceLang, targetLang, text);
  } catch (lingvaErr) {
    const lv = lingvaErr instanceof Error ? lingvaErr.message : String(lingvaErr);
    if (myMemoryKnownBad || process.env.FILL_I18N_SKIP_MYMEMORY === "1") {
      throw new Error(
        libreTranslatePostOk
          ? `LibreTranslate failed (${libreErrors.length} hosts); Lingva: ${lv}; MyMemory skipped`
          : `Lingva: ${lv}; MyMemory skipped`,
      );
    }
    try {
      return await translateMyMemory(sourceLang, targetLang, text);
    } catch (mmErr) {
      const tail = mmErr instanceof Error ? mmErr.message : String(mmErr);
      throw new Error(
        libreTranslatePostOk
          ? `LibreTranslate failed (${libreErrors.length} hosts); Lingva: ${lv}; MyMemory: ${tail}`
          : `Lingva: ${lv}; MyMemory: ${tail}`,
      );
    }
  }
}

async function loadCache(key) {
  const f = path.join(CACHE_DIR, `${key}.json`);
  if (!fs.existsSync(f)) return null;
  try {
    return JSON.parse(fs.readFileSync(f, "utf8")).text;
  } catch {
    return null;
  }
}

async function saveCache(key, text) {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  const f = path.join(CACHE_DIR, `${key}.json`);
  fs.writeFileSync(f, JSON.stringify({ text }, null, 0), "utf8");
}

async function translateWithCache(sourceLang, targetLang, text) {
  const key = `${sourceLang}_${targetLang}_${hash(text)}`;
  const hit = await loadCache(key);
  if (hit !== null) return hit;
  const translated = await translateOne(sourceLang, targetLang, text);
  await saveCache(key, translated);
  return translated;
}

function stripMetaTree(tree) {
  const { _meta, ...rest } = tree;
  void _meta;
  return rest;
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

/**
 * Run up to `workerCount` async jobs over `items` in parallel (shared index), preserve order in returned array.
 */
async function mapConcurrent(items, workerCount, fn) {
  if (items.length === 0) return [];
  const results = new Array(items.length);
  let next = 0;
  const workers = Math.min(workerCount, items.length);
  async function worker() {
    while (true) {
      const i = next++;
      if (i >= items.length) return;
      results[i] = await fn(items[i], i);
    }
  }
  await Promise.all(Array.from({ length: workers }, () => worker()));
  return results;
}

async function probeLibreAtStart() {
  for (const base of LIBRE_BASES) {
    try {
      const res = await fetchWithTimeout(`${base}/languages`, {
        headers: { Accept: "application/json", "User-Agent": "skyline-tours-mobile/1.0 (fill-translation-locales.mjs)" },
      });
      const raw = await res.text();
      if (!res.ok || raw.trim().startsWith("<")) continue;
      const j = JSON.parse(raw);
      if (Array.isArray(j) && j.length > 0) {
        preferredBaseIndex = LIBRE_BASES.indexOf(base);
        if (preferredBaseIndex < 0) preferredBaseIndex = 0;
        console.log("LibreTranslate /languages OK at:", base);
        return;
      }
    } catch {
      /* try next */
    }
  }
  console.warn(
    "LibreTranslate: no /languages probe succeeded; translate will still try each base per string.",
  );
}

/** Prefer a host where POST /translate works (many only expose JSON on /languages). */
async function probeLibreTranslatePost() {
  libreTranslatePostOk = false;
  for (let b = 0; b < LIBRE_BASES.length; b++) {
    const base = LIBRE_BASES[b];
    try {
      await translatePost(base, "en", "de", "ok");
      preferredBaseIndex = b;
      libreTranslatePostOk = true;
      console.log("LibreTranslate /translate probe OK at:", base);
      return;
    } catch {
      /* try next */
    }
  }
  console.warn(
    "LibreTranslate: /translate failed on all bases; will use Lingva then MyMemory per string.",
  );
}

async function probeLingvaAtStart() {
  for (let b = 0; b < LINGVA_BASES.length; b++) {
    const base = LINGVA_BASES[b];
    try {
      const url = `${base}/api/v1/en/de/hello`;
      const res = await fetchWithTimeout(url, {
        headers: {
          Accept: "application/json",
          "User-Agent": "skyline-tours-mobile/1.0 (fill-translation-locales.mjs)",
        },
      });
      const raw = await res.text().catch(() => "");
      if (!res.ok || raw.trim().startsWith("<")) continue;
      const j = JSON.parse(raw);
      if (typeof j.translation === "string" && j.translation.length > 0) {
        preferredLingvaIndex = b;
        console.log("Lingva /api/v1 probe OK at:", base);
        return;
      }
    } catch {
      /* try next */
    }
  }
  console.warn("Lingva: probe failed on all bases; translate will still try Lingva per string.");
}

async function main() {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  console.log("LibreTranslate bases:", LIBRE_BASES.join(", "));
  console.log("Lingva bases:", LINGVA_BASES.join(", "));
  await probeLibreAtStart();
  await probeLibreTranslatePost();
  await probeLingvaAtStart();

  const enRaw = JSON.parse(fs.readFileSync(EN_PATH, "utf8"));
  const en = stripMetaTree(enRaw);
  const flat = flattenLeaves(en);
  const uniqueTexts = [...new Set(flat.map(([, v]) => v))];
  console.log("Leaf paths:", flat.length, "unique strings:", uniqueTexts.length);

  const only = process.env.ONLY_LANG?.trim();
  const targets = only ? TARGETS.filter(([f]) => f === only) : TARGETS;
  if (only && targets.length === 0) {
    console.error("Unknown ONLY_LANG:", only);
    process.exit(1);
  }

  const delayMs = resolveInterStringDelayMs();
  const concurrency = resolveConcurrency();
  if (!process.env.FILL_I18N_DELAY_MS) {
    console.log("Inter-string delay ms (serial mode only; set FILL_I18N_DELAY_MS to override):", delayMs);
  }
  console.log("Parallel workers per locale (set FILL_I18N_CONCURRENCY=1 for serial):", concurrency);
  console.log(
    "Per-locale API calls (cached hits skip network):",
    uniqueTexts.length,
    "×",
    targets.length,
    "locales =",
    uniqueTexts.length * targets.length,
    "max.",
  );
  console.log(
    "Locales run sequentially (next locale starts after the previous file is finished):",
    targets.map(([f]) => f).join(", "),
  );

  for (const [folder, lingvaTarget] of targets) {
    console.log("\n==>", folder, "(LibreTranslate / Lingva target:", lingvaTarget + ")");
    const map = new Map();

    if (concurrency <= 1) {
      let i = 0;
      for (const text of uniqueTexts) {
        i++;
        try {
          const tr = await translateWithCache("en", lingvaTarget, text);
          map.set(text, tr);
        } catch (e) {
          console.warn("  fail, using EN:", String(e).slice(0, 120));
          map.set(text, text);
        }
        process.stdout.write(`  ${folder}: ${i}/${uniqueTexts.length}\r`);
        await sleep(delayMs);
      }
    } else {
      let completed = 0;
      const rowResults = await mapConcurrent(uniqueTexts, concurrency, async (text) => {
        try {
          const tr = await translateWithCache("en", lingvaTarget, text);
          return { text, tr, err: null };
        } catch (e) {
          return { text, tr: text, err: e };
        } finally {
          completed++;
          process.stdout.write(`  ${folder}: ${completed}/${uniqueTexts.length}\r`);
        }
      });
      let failWarn = 0;
      for (const row of rowResults) {
        if (row.err) {
          if (failWarn < 6) console.warn("  fail, using EN:", String(row.err).slice(0, 120));
          else if (failWarn === 6) console.warn("  … (further EN fallbacks not logged)");
          failWarn++;
        }
        map.set(row.text, row.tr);
      }
    }
    const outFlat = flat.map(([pathKey, orig]) => [pathKey, map.get(orig) ?? orig]);
    const tree = buildTree(outFlat);
    const outDir = path.join(MOBILE_ROOT, "src/i18n/locales", folder);
    fs.mkdirSync(outDir, { recursive: true });
    const banner = {
      _meta: {
        sourceLocale: "en",
        targetLocale: folder,
        generator: "scripts/fill-translation-locales.mjs (LibreTranslate; Lingva; MyMemory fallback)",
        disclaimer:
          "Machine-translated from English. Native speaker review required before marketing/legal use.",
        generatedAt: new Date().toISOString(),
      },
    };
    const merged = { ...banner, ...tree };
    const outPath = path.join(outDir, "translation.json");
    fs.writeFileSync(outPath, JSON.stringify(merged, null, 2) + "\n", "utf8");
    process.stdout.write("\n");
    console.log("  wrote", outPath);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
