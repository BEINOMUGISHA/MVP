import assert from 'node:assert/strict';
import test from 'node:test';

import { dashboardDestinationForRole } from '@webinfo-net/shared';

test('every supported role has an explicit compatible destination', () => {
  const routes = {
    'platform-super-admin': '/admin',
    'platform-support-admin': '/admin',
    'platform-admin': '/admin',
    'agency-owner': '/dashboard',
    'agency-admin': '/dashboard',
    'agency-manager': '/dashboard',
    'property-manager': '/dashboard',
    agent: '/dashboard',
    landlord: '/listings',
    tenant: '/listings',
    buyer: '/listings',
    'property-seeker': '/listings',
    customer: '/listings',
  } as const;

  for (const [role, destination] of Object.entries(routes)) {
    assert.equal(dashboardDestinationForRole(role), destination, role);
  }
});

test('unknown or missing roles fail closed to the public marketplace', () => {
  assert.equal(dashboardDestinationForRole('unrecognized-role'), '/listings');
  assert.equal(dashboardDestinationForRole(undefined), '/listings');
  assert.equal(dashboardDestinationForRole(null), '/listings');
});
