# Auto language detection (Stayline / Skyline mobile)

This document describes how the Expo app picks the UI language on cold start. **Detection is frontend-only** (no Django changes, no paid geolocation APIs, no analytics).

## Summary

1. On launch, `initI18n()` calls `detectLanguage()` in `mobile/src/utils/autoLanguageDetector.ts`.
2. **Manual** choice (user picked a language in the app) is stored in AsyncStorage and **never** overridden by auto-detection.
3. **Auto** choice is cached for **seven days**; after that, the app re-reads browser languages (web) or device locale (iOS/Android).
4. **Legacy** installs that only had the plain key `stayline_language` (no JSON prefs) are treated as **manual** once and migrated into the new prefs shape.

## Storage keys

| Key | Content |
|-----|---------|
| `stayline_language` | Current locale string (e.g. `fr`, `zh-Hans`). Legacy mirror; still written on every resolution. |
| `stayline_language_prefs` | JSON: `{ "locale": "fr", "source": "manual" \| "auto", "ts": <ms> }` |

`source: "manual"` is written when the user selects a language in `LanguageSwitcher` via `setStoredLanguage(locale)` (default source is manual).

## How detection works

### Web (React Native Web)

- Uses `navigator.languages` when available, else `navigator.language`.
- Tags are matched in order with prefix rules (e.g. `fr-FR`, `fr-BE` → French; `zh-CN`, `zh-TW` → `zh-Hans` per product mapping).
- Unsupported tags fall back through `normalizeAppLocale()` in `mobile/src/i18n/localeCodes.ts`, then to English.

### Native (iOS / Android)

- Uses `expo-localization` (`Localization.getLocales()`) and the same normalization to a supported bundle key.

### IP / country geolocation

**Not implemented** in code. It would add latency, rate limits, and privacy review. If you add it later, keep it optional and run **only** when browser/device language resolves to `en` and you still want a country-based guess; never override `source: "manual"`.

## Reference: country → language (for future IP fallback)

If you wire a free geo API later, this table matches the product brief (not used by the current build):

| Country | Language code |
|---------|-----------------|
| DE | de |
| FR | fr |
| ES | es |
| KR | ko |
| JP | ja |
| CN, TW, HK, SG | zh-Hans |
| DK | da |
| GR | el |
| TR | tr |
| IT | it |
| RU | ru |
| UA, BY, KZ | ru |
| * | en |

## Manual override

Whenever the user selects a language in the existing UI, the app calls `setStoredLanguage(locale)`, which persists **`source: "manual"`**. Subsequent launches skip environment detection for language.

## Testing

1. **First visit, French browser**  
   Clear site data (or remove `stayline_language` / `stayline_language_prefs`). Set browser primary language to French. Open the web app → UI should load in French (after the existing i18n loading gate).

2. **Manual override**  
   Switch to German in settings. Reload → stays German.

3. **Unsupported locale**  
   Primary language `pt-BR` with no supported prefix → English (or first supported match in the list if any).

4. **Stale auto (seven days)**  
   Set prefs JSON to `{ "locale": "en", "source": "auto", "ts": <now minus 8 days> }`, clear manual flag, reload → app may re-detect from browser/device.

5. **Fresh auto (under seven days)**  
   Same with `ts` recent → keeps stored locale without re-detecting.

6. **Native**  
   Change device system language to Japanese, remove prefs keys, cold start → Japanese if bundles load.

## Privacy

- No coordinates, no IP logging, no third-party calls for language in the shipped flow.
- Only locale string and a small JSON preference object are stored locally.

## Adding a new supported locale

1. Add the code to `SUPPORTED_LANGUAGES` in `mobile/src/i18n/localeCodes.ts` and add bundles under `mobile/src/i18n/locales/`.
2. Extend `NAVIGATOR_PREFIX_RULES` and/or `normalizeAppLocale()` / aliases in `localeCodes.ts` if needed for browser tags.
3. Add the row to the language switcher list in `LanguageSwitcher.tsx` (UI list is explicit).

## Code map

- `mobile/src/utils/autoLanguageDetector.ts` — `detectLanguage()`, `peekEffectiveStoredLanguage()`
- `mobile/src/i18n/localeCodes.ts` — supported set, normalization, storage key constants
- `mobile/src/i18n/index.ts` — `initI18n()`, `setStoredLanguage()`, i18next init
- `mobile/app/_layout.tsx` — awaits `initI18n()` before rendering translated tree (unchanged pattern)

Canonical path for this doc: **`skyline_booking/docs/AUTO_LANGUAGE_DETECTION.md`** (not repo root `DOCS/`).
