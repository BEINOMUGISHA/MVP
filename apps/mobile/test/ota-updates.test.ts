import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  OTA_CHECK_COOLDOWN_MS,
  OTA_RETRY_COOLDOWN_MS,
  shouldCheckOTA,
} from '../lib/ota-update-policy.js';

describe('OTA update checks', () => {
  test('checks once when the app has no prior check', () => {
    assert.equal(shouldCheckOTA(null, 1_700_000_000_000), true);
  });

  test('does not repeat during the cooldown', () => {
    const now = 1_700_000_000_000;
    assert.equal(shouldCheckOTA(now - OTA_CHECK_COOLDOWN_MS + 1, now), false);
  });

  test('checks again after the cooldown', () => {
    const now = 1_700_000_000_000;
    assert.equal(shouldCheckOTA(now - OTA_CHECK_COOLDOWN_MS, now), true);
  });

  test('uses a short retry cooldown', () => {
    assert.equal(OTA_RETRY_COOLDOWN_MS, 30 * 1000);
  });
});
