import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { rolePermissions } from '@webinfo-net/business-logic';

import { visibleDashboardNav } from '../src/components/layout/nav-config.js';

function destinations(permissions?: Parameters<typeof visibleDashboardNav>[0]) {
  return visibleDashboardNav(permissions).flatMap((group) => group.items.map((item) => item.href));
}

describe('agency dashboard navigation follows the role permission matrix', () => {
  it('fails closed when no agency permission context exists', () => {
    assert.deepEqual(destinations(), []);
  });

  it('keeps an agent on their operational workspace and assigned work', () => {
    const hrefs = destinations(rolePermissions('agent'));

    assert.ok(hrefs.includes('/dashboard/workspace'));
    assert.ok(!hrefs.includes('/dashboard/properties'));
    assert.ok(hrefs.includes('/dashboard/properties/new'));
    assert.ok(!hrefs.includes('/dashboard/leads'));
    assert.ok(hrefs.includes('/dashboard/enquiries'));
    assert.ok(hrefs.includes('/dashboard/viewings'));
    assert.ok(!hrefs.includes('/dashboard/financials'));
    assert.ok(!hrefs.includes('/dashboard/commissions'));
    assert.ok(!hrefs.includes('/dashboard/team'));
    assert.ok(!hrefs.includes('/dashboard/subscription'));
  });

  it('gives property managers rental operations and reports, not agency administration', () => {
    const hrefs = destinations(rolePermissions('property-manager'));

    assert.ok(hrefs.includes('/dashboard/leases'));
    assert.ok(hrefs.includes('/dashboard/maintenance'));
    assert.ok(hrefs.includes('/dashboard/rent'));
    assert.ok(hrefs.includes('/dashboard/financials'));
    assert.ok(!hrefs.includes('/dashboard/team'));
    assert.ok(!hrefs.includes('/dashboard/settings'));
    assert.ok(!hrefs.includes('/dashboard/subscription'));
  });

  it('gives team controls to admins and owners, and billing controls to owners', () => {
    for (const role of ['agency-admin', 'agency-owner'] as const) {
      const hrefs = destinations(rolePermissions(role));
      assert.ok(hrefs.includes('/dashboard/team'), role);
    }

    assert.ok(!destinations(rolePermissions('agency-admin')).includes('/dashboard/subscription'));
    assert.ok(destinations(rolePermissions('agency-owner')).includes('/dashboard/subscription'));
  });

  it('does not put platform payment reconciliation in agency navigation', () => {
    const hrefs = destinations(rolePermissions('agency-owner'));
    assert.ok(!hrefs.includes('/dashboard/payments'));
  });
});
