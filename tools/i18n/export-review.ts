import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

import { APP_LOCALE_REGISTRY, MESSAGES } from '../../packages/shared/src/i18n.ts';

function csv(value: string): string {
  return `"${value.replaceAll('"', '""')}"`;
}

const outputDirectory = resolve(process.cwd(), 'docs/i18n/review');
await mkdir(outputDirectory, { recursive: true });

for (const locale of APP_LOCALE_REGISTRY.filter(({ id }) => id !== 'en')) {
  const catalog = MESSAGES[locale.id as keyof typeof MESSAGES];
  const lines = [
    ['key', 'englishSource', 'existingTranslation', 'reviewedTranslation', 'reviewer', 'decision']
      .map(csv)
      .join(','),
  ];

  for (const [key, englishSource] of Object.entries(MESSAGES.en)) {
    const existingTranslation = catalog?.[key as keyof typeof catalog] ?? '';
    lines.push([key, englishSource, existingTranslation, '', '', ''].map(csv).join(','));
  }

  await writeFile(
    resolve(outputDirectory, `${locale.id}.csv`),
    `\uFEFF${lines.join('\r\n')}\r\n`,
    'utf8',
  );
}

console.log(`Wrote ${APP_LOCALE_REGISTRY.length - 1} review sheets to ${outputDirectory}`);
