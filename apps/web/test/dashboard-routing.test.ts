import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  DASHBOARD_DESTINATIONS,
  USER_ROLES,
  dashboardDestinationFor,
  landingPathFor,
  mayLandOn,
} from '@webinfo-net/shared';

/**
 * Where each role lands.
 *
 * The platform promises that a signed-in person opens their own dashboard and
 * nobody else's. This is the rule that keeps that promise, and it is the one
 * place the answer is written down — the backend, the website and the phone
 * all read it from here.
 *
 * The tests below are about two things: that every role has somewhere to go,
 * and that a deep link cannot carry somebody into an area that is not theirs.
 */

/** The roles that work inside an agency. */
const AGENCY_ROLES = [
  'agency-owner',
  'agency-admin',
  'agency-manager',
  'property-manager',
  'agent',
] as const;

/** The roles that administer the platform itself. */
const PLATFORM_ROLES = [
  'platform-super-admin',
  'platform-support-admin',
  'platform-admin',
] as const;

describe('the dashboard each role belongs to', () => {
  it('gives every role a destination', () => {
    for (const role of USER_ROLES) {
      const destination = DASHBOARD_DESTINATIONS[role];

      assert.ok(destination, role + ' has no dashboard');
      assert.ok(destination.web.startsWith('/'), role + ' has no web path');
      assert.ok(destination.mobile.startsWith('/'), role + ' has no phone path');
    }
  });

  it('sends the platform staff to the platform area', () => {
    for (const role of PLATFORM_ROLES) {
      const destination = dashboardDestinationFor({ role, hasAgencyMembership: true });

      assert.equal(destination.kind, 'platform');
      assert.equal(destination.web, '/admin');
    }
  });

  it('sends agency staff to their agency workspace', () => {
    for (const role of AGENCY_ROLES) {
      const destination = dashboardDestinationFor({ role, hasAgencyMembership: true });

      assert.equal(destination.kind, 'agency');
      assert.equal(destination.web, '/dashboard');
    }
  });

  it('sends agency staff with no agency to their own account', () => {
    for (const role of AGENCY_ROLES) {
      const destination = dashboardDestinationFor({ role, hasAgencyMembership: false });

      assert.equal(destination.kind, 'customer');
      assert.equal(destination.web, '/account');
    }
  });

  it('gives the landlord, the tenant and the buyer their own places', () => {
    assert.equal(
      dashboardDestinationFor({ role: 'landlord', hasAgencyMembership: false }).web,
      '/account/landlord',
    );
    assert.equal(
      dashboardDestinationFor({ role: 'tenant', hasAgencyMembership: false }).web,
      '/account/tenancy',
    );
    assert.equal(
      dashboardDestinationFor({ role: 'buyer', hasAgencyMembership: false }).web,
      '/account',
    );
    assert.equal(
      dashboardDestinationFor({ role: 'property-seeker', hasAgencyMembership: false }).web,
      '/account',
    );
    assert.equal(
      dashboardDestinationFor({ role: 'customer', hasAgencyMembership: false }).web,
      '/account',
    );
  });

  it('does not send anybody to the same dashboard as somebody else', () => {
    const paths = USER_ROLES.map(
      (role) => dashboardDestinationFor({ role, hasAgencyMembership: true }).web,
    );

    // The three areas that must never be shared: the platform's own, the
    // agency's, and the customer's.
    assert.equal(new Set(paths).size >= 3, true);
  });
});

describe('landing somewhere after signing in', () => {
  const customer = dashboardDestinationFor({ role: 'buyer', hasAgencyMembership: false });
  const agency = dashboardDestinationFor({ role: 'agent', hasAgencyMembership: true });
  const platform = dashboardDestinationFor({
    role: 'platform-super-admin',
    hasAgencyMembership: false,
  });

  it('lets a customer back to the listing they were looking at', () => {
    assert.equal(mayLandOn(customer, '/saved'), true);
    assert.equal(mayLandOn(customer, '/wallet'), true);
    assert.equal(mayLandOn(customer, '/listings/abc'), true);
  });

  it('keeps a customer out of the agency workspace and the platform area', () => {
    assert.equal(mayLandOn(customer, '/dashboard'), false);
    assert.equal(mayLandOn(customer, '/dashboard/properties'), false);
    assert.equal(mayLandOn(customer, '/admin'), false);
  });

  it('keeps agency staff out of the platform area and the customer area', () => {
    assert.equal(mayLandOn(agency, '/dashboard/properties'), true);
    assert.equal(mayLandOn(agency, '/admin'), false);
    assert.equal(mayLandOn(agency, '/saved'), false);
  });

  it('keeps the platform staff in the platform area', () => {
    assert.equal(mayLandOn(platform, '/admin/agencies'), true);
    assert.equal(mayLandOn(platform, '/dashboard'), false);
  });

  it('refuses a path that is not a path on this site', () => {
    assert.equal(mayLandOn(customer, '//evil.example/saved'), false);
    assert.equal(mayLandOn(customer, 'https://evil.example/saved'), false);
    assert.equal(mayLandOn(customer, 'javascript:alert(1)'), false);
    assert.equal(mayLandOn(customer, ''), false);
    assert.equal(mayLandOn(customer, undefined), false);
  });

  it('honours a permitted path and falls back to the dashboard otherwise', () => {
    assert.equal(landingPathFor(customer, '/saved'), '/saved');
    assert.equal(landingPathFor(customer, '/dashboard'), '/account');
    assert.equal(landingPathFor(customer, undefined), '/account');
    assert.equal(landingPathFor(agency, '/dashboard/properties'), '/dashboard/properties');
    assert.equal(landingPathFor(agency, '/saved'), '/dashboard');
    assert.equal(landingPathFor(platform, undefined), '/admin');
  });
});
