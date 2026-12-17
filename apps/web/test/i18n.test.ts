import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  APP_LOCALES,
  APP_LOCALE_REGISTRY,
  MESSAGES,
  getMessage,
  isAppLocale,
  localeTag,
  formatLocaleCurrency,
} from '@webinfo-net/shared';

describe('shared translation catalog', () => {
  it('preserves every existing translated catalog with complete keys', () => {
    const englishKeys = Object.keys(MESSAGES.en).sort();

    for (const locale of ['en', 'sw', 'lg'] as const) {
      assert.deepEqual(Object.keys(MESSAGES[locale]).sort(), englishKeys, `${locale} keys`);

      for (const [key, message] of Object.entries(MESSAGES[locale])) {
        assert.ok(message.trim(), `${locale}.${key} must not be empty`);
      }
    }
  });

  it('registers unique BCP 47 tags and supports every listed internal locale ID', () => {
    assert.deepEqual(
      APP_LOCALE_REGISTRY.map(({ id }) => id),
      APP_LOCALES,
    );
    assert.equal(
      new Set(APP_LOCALE_REGISTRY.map(({ tag }) => tag.toLowerCase())).size,
      APP_LOCALES.length,
    );
    for (const { id, tag } of APP_LOCALE_REGISTRY) {
      assert.ok(isAppLocale(id));
      assert.equal(localeTag(id), tag);
    }
    assert.equal(localeTag('laj'), 'laj-UG');
    assert.equal(localeTag('lgg'), 'lgg-UG');
  });

  it('uses an explicit English fallback for pending native-language review', () => {
    for (const locale of APP_LOCALES) {
      assert.equal(getMessage(locale, 'language').trim().length > 0, true);
    }
    assert.equal(APP_LOCALE_REGISTRY.find(({ id }) => id === 'lgg')?.status, 'fallback-pending');
  });

  it('formats money in the selected locale without converting the amount or currency', () => {
    const display = formatLocaleCurrency(5000, 'UGX', 'nyn');
    assert.match(display, /UGX/i);
    assert.match(display.replaceAll(',', ''), /5000/);
  });
});
