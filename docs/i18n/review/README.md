# Native translation review

The CSV files in this directory are reviewer handoff files. One `screen-copy-<locale>.csv` file is generated for each non-English locale. `en` is the source language.

## Regenerate the files

Run `pnpm i18n:review-export` to generate the shared-catalog sheets and `pnpm i18n:screen-copy-export` to scan web and mobile JSX screens and export their visible copy.

## Reviewer workflow

Assign one native reviewer to each locale. Reviewers should fill `reviewedTranslation`, identify themselves in `reviewer`, and set `decision` to `approved` or `needs-context`. Keep the `file`, `line`, `kind`, and `sourceText` columns unchanged so approved copy can be mapped back to the screen.

The `sw.csv` and `lg.csv` sheets contain the existing catalog text for review. The other six shared-catalog sheets have blank translation cells. All eight screen-copy sheets inventory web and mobile strings and have blank translation cells because that copy has not yet been translated and approved. English, Kiswahili and Luganda are enabled in the app's shared catalog; the screen-copy sheets are the handoff for completing their remaining screen coverage and reviewing the other locales.

## Scope and limits

The screen scanner covers JSX text, selected user-facing JSX attributes, and common toast or alert calls under the web and mobile source trees. It is an inventory aid; it does not transform the source code or prove that every dynamic message was found. Reviewers should flag ambiguous copy in `decision` and refer to `file` and `line` for context.

Approved strings still need to be added to the shared locale catalogs and wired into the screens before a locale can be called complete. The `ready` status for English, Kiswahili and Luganda means their shared catalog is enabled; it does not assert that every screen has been migrated or natively reviewed. Keep the six fallback locales at `fallback-pending` until translations are reviewed and integrated.
