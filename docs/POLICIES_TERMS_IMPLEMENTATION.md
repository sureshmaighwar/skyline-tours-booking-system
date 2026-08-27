# Policies & terms (Stayline mobile / Expo)

**Status:** Technically implemented. **Not legally valid** until a qualified attorney reviews and adapts this text for each jurisdiction where you operate or where users reside.

## What was built

| Route | Screen |
|--------|--------|
| `/(tabs)/policies` | Hub listing all policy documents |
| `/(tabs)/policies/privacy` | Privacy Policy |
| `/(tabs)/policies/terms` | Terms & Conditions |
| `/(tabs)/policies/cancellation` | Cancellation Policy |
| `/(tabs)/policies/payment` | Payment Policy |
| `/(tabs)/policies/cookies` | Cookie Policy |
| `/(tabs)/policies/acceptable-use` | Acceptable Use Policy |

Legacy `/(auth)/terms` **redirects** to `/(tabs)/policies/terms`.

## Translation keys

- **English master copy** lives in `mobile/src/i18n/policyEnBundle.ts` (merged into the `en` resource in `mobile/src/i18n/index.ts` at runtime).
- **Other locales** (`de`, `fr`, …): until you add the same key paths under each `translation.json`, **i18next falls back to English** for missing keys — no raw `key.path` strings in the UI.
- **Footer / auth / settings** strings added under `home.footer.*` and `auth.*` / `profile.*` in `mobile/src/i18n/locales/en/translation.json` (other languages fall back to `en` for those keys if absent).

### Key naming pattern

| Area | Pattern | Examples |
|------|---------|----------|
| Hub | `policies.index.*` | `title`, `subtitle`, `card_privacy`, `meta_title` |
| Each policy | `policies.<slug>.*` | `privacy`, `terms`, `cancellation`, `payment`, `cookies`, `acceptable_use` |
| Sections | `s{n}_h`, `s{n}_p` | `policies.privacy.s1_h`, `policies.privacy.s1_p`, … |
| SEO (web) | `meta_title`, `meta_description` | Set `document.title` + `<meta name="description">` on web only |
| CTAs | `policies.cta.*` | `view_terms`, `view_privacy`, `checkout_note`, `confirmation_note` |

## How to update content

1. **Edit English:** change `mobile/src/i18n/policyEnBundle.ts` (and `locales/en/translation.json` for footer/auth/settings strings).
2. **Add translated policies:** copy the `policies` object structure into `mobile/src/i18n/locales/<lang>/translation.json` (or run `npm run i18n:fill-locales` after adding English-only strings to `en` — machine output is **not** a substitute for legal translation).

## Backend

**Not implemented.** Policies are static in the mobile bundle. To make them CMS-driven later, add a Django `Policy` model + read-only API and replace `PolicyDocumentView` data source — keep the same route URLs for SEO stability.

## Legal review checklist (before production reliance)

- [ ] Entity name, registration number, and registered address are correct.
- [ ] Governing law, courts, and arbitration (if any) match counsel advice.
- [ ] GDPR / UK GDPR / CCPA / ePrivacy / PECR obligations reflected where applicable.
- [ ] Payment processor and subprocessor list is accurate.
- [ ] Cancellation and refund rules match what checkout and contracts actually do.
- [ ] Cookie banner / consent UX matches the Cookie Policy.
- [ ] Arabic or other RTL locales: if reintroduced, re-test layout on policy pages.

## Testing checklist

1. Open each route above on **web** and **mobile**; confirm no horizontal overflow at ~320px width.
2. Switch **each** of the 12 languages: policy pages should show **English** text until translated (fallback), not raw keys.
3. Footer: Terms & Privacy point to new routes; “Legal” subsection links work.
4. Register: terms + privacy links open correct pages.
5. Settings: “Legal documents” row opens hub.
6. Checkout (guest step): links under terms checkbox work.
7. Confirmation (success): policy links work.
8. `/(auth)/terms` redirects to full Terms.

## SEO note

Meta title/description are updated in-memory on web via `document` in `PolicyDocumentView` and the policies index. For static export, consider adding route-specific `<title>` in your hosting layer or Expo head configuration if you need crawlers to see titles without executing JS.

## Hard truth

These policies are **draft technical placeholders**. They are **not** “legally compliant” or binding until reviewed and signed off by **qualified counsel** in each relevant jurisdiction.
