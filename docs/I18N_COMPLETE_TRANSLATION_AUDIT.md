# Complete multilingualization audit

Audit date: 17 December 2026. This is a source inspection, not a claim that the application is fully translated.

## Existing implementation

- No i18next, FormatJS, next-intl or comparable translation dependency is installed. The project has a small first-party catalog in `packages/shared/src/i18n.ts` and matching locale providers in `apps/web` and `apps/mobile`.
- Existing locale IDs are `en`, `sw` and `lg` (English, Kiswahili and Luganda). `en` is the default. Existing Swahili and Luganda messages are retained.
- The shared catalog contains 114 keys for global navigation, common account settings, and selected marketplace and dashboard labels. The web and mobile providers expose `t(key)`; language persistence was local-only before this implementation.
- Before this implementation, the web header and mobile account settings were the only visible language selectors found in the first-party UI. Mobile assistant and selected marketplace/dashboard components use the provider. This change adds selectors to registration/sign-in/settings, but the remainder of the app commonly renders inline English copy.
- Repository scan found 96 web route pages, 60 mobile route components and 112 reusable web components. These contain hard-coded English strings across auth, onboarding, role workspaces, property management, billing, payments, viewings, notifications, administration, analytics and support.
- Shared currency formatting currently uses a fixed Uganda English locale. Date and number formatting is mixed across app-local `Intl` calls and hand-built strings; there is no shared locale-aware formatting API.
- Convex authentication sends English email copy for one-time codes and password recovery. In-app notification bodies can be user- or system-generated text, but no locale-aware message-key template layer exists.
- Validation schemas in `packages/validation` return English messages. Data enum values and workflow identifiers are already language-neutral and must stay that way.
- No app-wide locale preference existed in the profile before this implementation. Guest language choices were local to each device and did not sync.
- Third-party controls and system surfaces (Expo/OS dialogs, payment provider pages, maps and browser-native date/input controls) are not covered by the app catalog and need separate platform review.

## Language identifiers

Internal IDs are distinct from display text. Registered BCP 47 tags use the Uganda region for the requested languages. The existing internal Luganda ID `lg` is retained for backward compatibility; its tag is `lg-UG`. Lango is `laj-UG`; Lugbara is `lgg-UG`.

| Language         | Internal ID | BCP 47 tag | Catalog state                                          |
| ---------------- | ----------- | ---------- | ------------------------------------------------------ |
| English          | `en`        | `en-UG`    | Complete source catalog                                |
| Kiswahili        | `sw`        | `sw-UG`    | Enabled catalog; screen copy still needs native review |
| Luganda          | `lg`        | `lg-UG`    | Enabled catalog; screen copy still needs native review |
| Runyankole       | `nyn`       | `nyn-UG`   | English fallback; translation pending                  |
| Lusoga           | `xog`       | `xog-UG`   | English fallback; translation pending                  |
| Acholi / Acoli   | `ach`       | `ach-UG`   | English fallback; translation pending                  |
| Lango / Leblango | `laj`       | `laj-UG`   | English fallback; translation pending                  |
| Ateso            | `teo`       | `teo-UG`   | English fallback; translation pending                  |
| Lugbara          | `lgg`       | `lgg-UG`   | English fallback; translation pending                  |

The duplicate `lgg` in the supplied language list was resolved: ISO 639-3 `lgg` identifies Lugbara, while Lango (Uganda) is `laj`. Code names were cross-checked against the IANA/W3C language-tag guidance and ISO 639-3 references. Source links: [IANA Language Subtag Registry](https://www.iana.org/assignments/language-subtag-registry), [W3C Choosing a Language Tag](https://www.w3.org/International/questions/qa-choosing-language-tags), [Lango ISO 639-3 entry](https://glottolog.org/resource/languoid/id/lang1324), and [Lugbara ISO 639-3 entry](https://phoible.org/languages/lugb1240).

## Remaining gaps identified

- Translation-key integration does not cover all screens, including most dashboard pages, complex forms, status tables, chart labels and dialogs.
- New Ugandan-language catalogs are not supplied. The UI explicitly marks them as English fallback; no unreviewed translations were fabricated.
- Swahili and Luganda are enabled in the shared UI catalog, but screen-level copy still needs qualified native-language review.
- Server-generated OTP/reset email content and validation errors remain English.
- Notification templates, template review/approval tooling, glossary management, administrative catalog editing, import/export, and audit records for translation edits remain unimplemented.
- Cross-platform typography, long-label layout, screen-reader output, RTL extensibility and OS/browser-native controls have not been systematically checked.
- Locale synchronization is implemented for account profile preference reads/writes, registration and the account/login flow, but background notification/email language selection and all authentication transitions need end-to-end verification.

## 19 December 2026 audit addendum

Ran `pnpm run i18n:coverage` (exit 0). It reports 114/114 shared catalog keys
for `en`, `sw` and `lg`, and 0/114 for each of `nyn`, `xog`, `ach`, `laj`,
`teo` and `lgg`, which currently use the explicitly documented English
fallback. This measures catalog keys only; it does not establish translation
coverage across every rendered page, validation message, notification or
server-generated email. The multilingual acceptance criterion therefore
remains PARTIALLY IMPLEMENTED.
