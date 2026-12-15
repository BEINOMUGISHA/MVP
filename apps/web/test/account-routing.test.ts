import assert from 'node:assert/strict';
import test from 'node:test';

import { dashboardDestinationForRole } from '@webinfo-net/shared';

test('platform administrators are routed to the platform dashboard', () => {
  assert.equal(dashboardDestinationForRole('platform-super-admin'), '/admin');
  assert.equal(dashboardDestinationForRole('platform-support-admin'), '/admin');
  assert.equal(dashboardDestinationForRole('platform-admin'), '/admin');
});

test('agency staff are routed to the agency workspace', () => {
  for (const role of [
    'agency-owner',
    'agency-admin',
    'agency-manager',
    'property-manager',
    'agent',
  ]) {
    assert.equal(dashboardDestinationForRole(role), '/dashboard');
  }
});

test('marketplace accounts and unknown roles remain in the marketplace', () => {
  assert.equal(dashboardDestinationForRole('buyer'), '/listings');
  assert.equal(dashboardDestinationForRole('tenant'), '/listings');
  assert.equal(dashboardDestinationForRole(undefined), '/listings');
});
