# Multilingual setup (Stayline mobile / Expo)

The Expo app uses **i18next** + **react-i18next**. Translation JSON lives under `mobile/src/i18n/locales/<locale>/translation.json`.

## Supported languages (12)

| Code | Language |
|------|----------|
| `en` | English |
| `de` | German |
| `fr` | French |
| `es` | Spanish |
| `ko` | Korean |
| `ja` | Japanese |
| `zh-Hans` | Chinese (Simplified) |
| `da` | Danish |
| `el` | Greek |
| `tr` | Turkish |
| `it` | Italian |
| `ru` | Russian |

## Configuration

- **`mobile/src/i18n/index.ts`** — `SUPPORTED_LANGUAGES`, `normalizeAppLocale`, `initI18n`, `fallbackLng: "en"`, `lowerCaseLng: false` (preserves `zh-Hans`). Legacy stored tags `zh-cn` / `zh-hans` map to `zh-Hans`. Stored `ar` / `ur` are migrated to `en`.
- **`mobile/src/hooks/useTranslation.ts`** — Normalized `language` and `changeLanguage`.
- **`mobile/src/components/ui/LanguageSwitcher.tsx`** — Header + drawer + settings; scrollable list with native endonyms and flag emoji.
- **Persistence** — `AsyncStorage` key `stayline_language` (`LANG_STORAGE_KEY`).

## Translation file structure

- Master keys: **`mobile/src/i18n/locales/en/translation.json`**.
- Each locale file mirrors the same nested keys (objects / string leaves). Interpolation uses `{{name}}` like English.
- Optional root **`_meta`** in generated files (disclaimer / tooling). It is **stripped at import** in `index.ts` and never passed to i18next.

## Baseline vs machine refresh

The **de, fr, es, ko, ja, zh-Hans, da, el, tr, it, ru** files were bootstrapped as **copies of English** plus `_meta`, so **no string is missing** and the app never shows raw key paths. They are **not** a substitute for native review for guest-facing or legal copy.

Legal/policy hub routes and English master copy are documented in **`docs/POLICIES_TERMS_IMPLEMENTATION.md`** (`policyEnBundle.ts` + `/(tabs)/policies/*`).

To **refresh** locales using the public **LibreTranslate** HTTP API (no API key in repo; rate limits apply):

```bash
cd mobile
npm run i18n:fill-locales
```

Optional:

- `ONLY_LANG=de npm run i18n:fill-locales` — single locale.
- `LIBRETRANSLATE_URL=https://your-instance npm run i18n:fill-locales` — self-hosted instance (comma-separated URLs try each in order if one returns HTML/errors).
- `LIBRETRANSLATE_API_KEY=...` — if your instance requires a key.
- `MYMEMORY_EMAIL=...` — optional; raises daily quota when the script falls back to MyMemory (used if all LibreTranslate `/translate` calls fail).
- Default mirrors: `libretranslate.com`, `translate.argosopentech.com`, `libretranslate.de` (public `/translate` often returns HTML; the script falls back to MyMemory automatically).

Outputs overwrite `translation.json` per locale (and keep `_meta`). Cache directory: `mobile/scripts/.translation-cache/` (gitignored).

## Adding a new key

1. Add the English string under the correct namespace in **`en/translation.json`**.
2. Add the same path to every other locale file (or run `i18n:fill-locales` after updating the script’s target list).
3. Use `t('namespace.key')` or existing namespace in components.

## Testing

1. Change language in the **header** and in **Settings**; confirm UI updates without reload.
2. Reload the app / hard refresh web — language should persist.
3. **German / Russian** — long words on buttons and nav do not clip critically.
4. **CJK** — room titles and body text render (system / web fonts).

## Limitations

- **Numeric amounts and Stripe** still follow product currency rules; switching language does not convert money.
- **Django admin** is not localized by this project (mobile + optional web client only).
- **Machine translation** can be wrong for idioms, luxury tone, and legal text — budget for **native review** before marketing or compliance sign-off.

## Best practices for translators

- Keep keys **stable**; change values, not key paths.
- Preserve `{{variables}}` exactly.
- Prefer **formal, concise** luxury-hospitality tone.
- Do not embed HTML in JSON unless the consuming component already expects it.
