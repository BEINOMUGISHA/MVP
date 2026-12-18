# Multilingualization implementation report

Date: 17 December 2026

## 1. Languages supported before this work

The shared message catalog already contained English (`en`), Kiswahili (`sw`) and Luganda (`lg`). All three catalogs contained the same 114 keys. The existing internal Luganda key is preserved.

## 2. Languages registered

The registry now includes English, Kiswahili, Luganda, Runyankole, Lusoga, Acholi/Acoli, Lango/Leblango, Ateso and Lugbara. The additional internal IDs are `nyn`, `xog`, `ach`, `laj`, `teo` and `lgg`; English, Kiswahili and Luganda remain `en`, `sw` and `lg`.

The registry maps each internal ID to a BCP 47 locale tag. Lango uses `laj-UG`; Lugbara uses `lgg-UG`. The supplied duplicate `lgg` for Lango was corrected. See the [complete audit](./I18N_COMPLETE_TRANSLATION_AUDIT.md) for sources and the full mapping.

## 3. Translation architecture

- A shared registry in `packages/shared/src/i18n.ts` owns internal IDs, BCP 47 tags, display labels and translation readiness.
- Existing English, Swahili and Luganda messages remain in the shared catalog. `getMessage` falls back to English for missing entries.
- Web and mobile providers keep a device-local choice for guests and expose the same shared keys.
- Shared locale-aware number, date, time, relative-time and currency formatting helpers were added. Currency formatting keeps the supplied ISO code and amount; no conversion is performed.
- `pnpm i18n:coverage` generates the catalog-key report at `docs/I18N_TRANSLATION_COVERAGE.md`.

## 4. Files and components changed

The changes are in the shared locale registry/formatters, validation and profile schemas, Convex profile storage, web and mobile locale providers, web and mobile auth/settings selectors, profile-preference API, i18n tests, audit/coverage tooling, and this report. `DATABASE.md` documents the new optional `profiles.preferredLanguage` field.

## 5. Workflows covered by this implementation

- Language selection is available in the web header, web registration, mobile registration, mobile sign-in and mobile account settings.
- Registration stores the selected internal locale ID in the Convex profile.
- Signed-in preference changes are written to the profile; guests retain the choice locally.
- Mobile account restoration reads the saved profile language. Web sign-in returns the saved language and applies it.
- Kiswahili and Luganda are enabled alongside English. The six additional locales remain selectable with an explicit review-pending English fallback label.

English, Kiswahili and Luganda are enabled in the shared UI catalog. This does not yet translate every workflow or every screen.

## 6. Measured translation coverage

The generated report measures only 114 shared dictionary keys. It does not measure every visible string or whether a screen calls the translation provider.

| Language       | Shared catalog coverage | Application-surface coverage                           |
| -------------- | ----------------------: | ------------------------------------------------------ |
| English        |          114/114 (100%) | Not fully migrated; hardcoded user-facing text remains |
| Kiswahili      |          114/114 (100%) | Enabled; most screens still contain inline English; native review pending |
| Luganda        |          114/114 (100%) | Enabled; most screens still contain inline English; native review pending |
| Runyankole     |              0/114 (0%) | English fallback; native translation pending           |
| Lusoga         |              0/114 (0%) | English fallback; native translation pending           |
| Acholi/Acoli   |              0/114 (0%) | English fallback; native translation pending           |
| Lango/Leblango |              0/114 (0%) | English fallback; native translation pending           |
| Ateso          |              0/114 (0%) | English fallback; native translation pending           |
| Lugbara        |              0/114 (0%) | English fallback; native translation pending           |

| Platform/package   | Audit scope                                          | Implemented coverage                                                                                                                               |
| ------------------ | ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Web                | 96 route pages and 112 shared components inventoried | Shared provider, global selector, signup preference and sign-in restoration; most pages still contain inline English                               |
| Mobile Android/iOS | 60 route components inventoried                      | Shared provider, signup/sign-in/settings selectors, secure local preference and profile synchronization; most screens still contain inline English |
| Mobile web         | Shares the Expo application/provider                 | Not acceptance-tested in a browser                                                                                                                 |
| Convex/backend     | Auth, profile and notification/email code searched   | Profile preference persistence; user-facing email/validation templates remain English                                                              |

## 7. Review and quality status

- Native-language review is still needed for the existing Kiswahili and Luganda catalogs.
- The screen-copy export now inventories 3,189 strings per locale from web and mobile JSX for reviewers. It is an inventory only; the blank `reviewedTranslation` cells must be completed and approved before those strings can be shipped as translated.
- Qualified translators are needed to produce and review the six new indigenous-language catalogs. No unreviewed machine translations were added.
- Real estate terminology glossary, translation import/export, approval interface, and administrative change audit are not implemented.

## 8. Automated quality checks

The i18n tests cover retention of the existing catalogs, unique locale tags/internal IDs, explicit fallback and selected currency/amount preservation. A Convex auth test covers profile persistence during signup.

- `pnpm typecheck`: passed across all 8 packages.
- `pnpm test`: passed, 1,040 tests across 210 suites.
- `pnpm lint`: passed across all 8 packages.
- `pnpm i18n:coverage`: passed; generated the catalog report. This only measures dictionary entries, not UI surface coverage.

These results do not claim cross-platform UI or localization acceptance testing.

Run:

```sh
pnpm i18n:coverage
pnpm typecheck
pnpm test
```

## 9. Business and data preservation

Language values are profile preferences only. Roles, authorization, payment references, database enum values and workflow statuses stay in their existing machine-readable form. The viewing fee and one-payment/one-property/designated-viewing-window rules were not changed.

## 10. Limitations and next steps

Production-wide acceptance is not complete: most of the 156 audited route files and reusable components still contain hardcoded English; notification and email templates are not localized; screen copy and the Luganda/Kiswahili catalogs still need native review; missing catalogs need native speakers; and Android, iOS and mobile-web layout/accessibility workflows still require end-to-end checks. The six additional locales use visibly marked English fallback.

To add a language, add a unique internal ID and registered BCP 47 tag in `APP_LOCALE_REGISTRY`, add a reviewed catalog with the English key set, record native-language review, add it to profile validation and the Convex profile validator, then run `pnpm i18n:coverage`, `pnpm typecheck` and `pnpm test`. Do not reuse another language's ISO code.
