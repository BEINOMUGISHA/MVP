import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

import { APP_LOCALE_REGISTRY, MESSAGES } from '../../packages/shared/src/i18n.ts';

const englishKeys = Object.keys(MESSAGES.en);
const rows = APP_LOCALE_REGISTRY.map((locale) => {
  const catalog = MESSAGES[locale.id as keyof typeof MESSAGES];
  const translated = catalog
    ? Object.keys(catalog).filter((key) => Boolean(catalog[key as keyof typeof catalog]?.trim()))
    : [];
  const missing = englishKeys.filter((key) => !translated.includes(key));
  const percentage =
    englishKeys.length === 0 ? 0 : Math.round((translated.length / englishKeys.length) * 100);
  return {
    ...locale,
    translated: translated.length,
    total: englishKeys.length,
    percentage,
    missing,
  };
});

const generatedAt = new Date().toISOString();
const markdown = [
  '# Translation catalog coverage',
  '',
  `Generated ${generatedAt}. This report measures the shared dictionary only; it does not claim that every screen uses translation keys.`,
  '',
  '| Locale | BCP 47 | Catalog keys | Coverage | Status |',
  '| --- | --- | ---: | ---: | --- |',
  ...rows.map(
    (row) =>
      `| ${row.label} (${row.id}) | \`${row.tag}\` | ${row.translated}/${row.total} | ${row.percentage}% | ${row.status} |`,
  ),
  '',
  '## Missing catalog keys',
  '',
  ...rows.flatMap((row) =>
    row.missing.length
      ? [`### ${row.label} (${row.id})`, '', ...row.missing.map((key) => `- \`${key}\``), '']
      : [],
  ),
  'Catalog coverage is not application surface coverage. Use `docs/I18N_COMPLETE_TRANSLATION_AUDIT.md` and `docs/I18N_COMPLETE_TRANSLATION_REPORT.md` for current implementation limits and the manual surface audit.',
  '',
].join('\n');

const output = resolve(process.cwd(), 'docs/I18N_TRANSLATION_COVERAGE.md');
await writeFile(output, markdown, 'utf8');
console.log(`Wrote ${output}`);
for (const row of rows)
  console.log(`${row.id}: ${row.percentage}% (${row.translated}/${row.total}) — ${row.status}`);
