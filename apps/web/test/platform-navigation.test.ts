import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { platformNavigationScopeForRole } from '../src/lib/platform-navigation.js';

describe('platform dashboard navigation scope', () => {
  it('gives the super-admin the complete platform navigation', () => {
    assert.equal(platformNavigationScopeForRole('platform-super-admin'), 'full');
  });

  it('keeps support and legacy platform admins on the restricted investigation navigation', () => {
    assert.equal(platformNavigationScopeForRole('platform-support-admin'), 'support');
    assert.equal(platformNavigationScopeForRole('platform-admin'), 'support');
  });

  it('fails closed for non-platform and unknown roles', () => {
    assert.equal(platformNavigationScopeForRole('agency-owner'), null);
    assert.equal(platformNavigationScopeForRole(null), null);
  });
});
