import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { APP_LOCALES, MESSAGES } from '@webinfo-net/shared';

describe('shared translation catalog', () => {
  it('provides a non-empty translation for every message key in every locale', () => {
    const englishKeys = Object.keys(MESSAGES.en).sort();

    for (const locale of APP_LOCALES) {
      assert.deepEqual(Object.keys(MESSAGES[locale]).sort(), englishKeys, `${locale} keys`);

      for (const [key, message] of Object.entries(MESSAGES[locale])) {
        assert.ok(message.trim(), `${locale}.${key} must not be empty`);
      }
    }
  });
});
