import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { dashboardDestinationFor } from '@webinfo-net/shared';

import { mobileRouteFor } from '../lib/destination.js';

/**
 * The screens the phone opens.
 *
 * The phone carries a smaller part of the platform than the website does, so
 * the same role can land somewhere different on each. What must not change is
 * the rule: every role opens its own area, and nobody opens anybody else's.
 */
describe('the screen the phone opens for a role', () => {
  it('opens the agency workspace for agency staff', () => {
    const destination = dashboardDestinationFor({ role: 'agent', hasAgencyMembership: true });

    assert.equal(mobileRouteFor(destination), '/workspace');
  });

  it('opens the tenancy for a tenant', () => {
    const destination = dashboardDestinationFor({ role: 'tenant', hasAgencyMembership: false });

    assert.equal(mobileRouteFor(destination), '/tenancy');
  });

  it('opens the saved list for a buyer', () => {
    const destination = dashboardDestinationFor({ role: 'buyer', hasAgencyMembership: false });

    assert.equal(mobileRouteFor(destination), '/saved');
  });

  it('opens the profile for a landlord and the admin area for platform staff', () => {
    assert.equal(
      mobileRouteFor(dashboardDestinationFor({ role: 'landlord', hasAgencyMembership: false })),
      '/profile',
    );
    assert.equal(
      mobileRouteFor(
        dashboardDestinationFor({ role: 'platform-super-admin', hasAgencyMembership: false }),
      ),
      '/admin',
    );
  });

  it('opens the account of somebody whose role is not known', () => {
    assert.equal(mobileRouteFor(null), '/(tabs)');
    assert.equal(mobileRouteFor(undefined), '/(tabs)');
  });
});
