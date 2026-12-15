import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import {
  confirmListingAvailability,
  decideListingReport,
  decidePropertyVerification,
  decideDuplicateListingFlag,
  listDuplicateListingFlags,
  scanDuplicateListings,
  submitListingReport,
  submitPropertyVerification,
} from '../trust.js';

import { invoke } from './harness.js';
import { SUBJECTS, createSecurityWorld } from './fixtures.js';
import type { SecurityWorld } from './fixtures.js';
import type { Id } from '../lib/types.js';

let world: SecurityWorld;

beforeEach(() => {
  world = createSecurityWorld();
});

describe('the marketplace trust workflow', () => {
  test('a visitor or customer can report a listing', async () => {
    world.store.signIn(SUBJECTS.buyer);

    const result = await invoke(submitListingReport, world.ctx, {
      propertyId: world.propertyA,
      category: 'fraud',
      description: 'The photographs do not match the location given in the listing.',
    });

    assert.ok(result.reportId);
  });

  test('only the super administrator can decide a listing report', async () => {
    world.store.signIn(SUBJECTS.buyer);
    const result = await invoke(submitListingReport, world.ctx, {
      propertyId: world.propertyA,
      category: 'duplicate',
      description: 'This property appears to be advertised twice.',
    });

    world.store.signIn(SUBJECTS.supportAdmin);
    await assert.rejects(
      () =>
        invoke(decideListingReport, world.ctx, {
          reportId: result.reportId as Id<'listingReports'>,
          status: 'dismissed',
          resolution: 'A support administrator cannot decide this report.',
        }),
      /super administrator/i,
    );
  });

  test('an agency submits property verification and only the super administrator decides it', async () => {
    world.store.signIn(SUBJECTS.agencyAOwner);
    const submitted = await invoke(submitPropertyVerification, world.ctx, {
      propertyId: world.propertyA,
      evidenceReferences: ['storage://title-deed'],
      inspectionRequired: true,
    });

    world.store.signIn(SUBJECTS.supportAdmin);
    await assert.rejects(
      () =>
        invoke(decidePropertyVerification, world.ctx, {
          verificationId: submitted.verificationId as Id<'propertyVerifications'>,
          decision: 'verified',
          reviewNotes: 'Evidence reviewed.',
        }),
      /super administrator/i,
    );

    world.store.signIn(SUBJECTS.superAdmin);
    const decided = await invoke(decidePropertyVerification, world.ctx, {
      verificationId: submitted.verificationId as Id<'propertyVerifications'>,
      decision: 'verified',
      reviewNotes: 'Title deed and physical location checked.',
    });

    assert.equal(decided.status, 'verified');
  });

  test('an agency member can confirm availability only for an owned property', async () => {
    world.store.signIn(SUBJECTS.agencyAOwner);
    const result = await invoke(confirmListingAvailability, world.ctx, {
      propertyId: world.propertyA,
      availabilityStatus: 'available-now',
      notes: 'Confirmed by the landlord today.',
    });

    assert.equal(result.availabilityStatus, 'available-now');

    await assert.rejects(
      () =>
        invoke(confirmListingAvailability, world.ctx, {
          propertyId: world.propertyB,
          availabilityStatus: 'sold',
        }),
      /not authorised|permission|does not belong/i,
    );
  });

  test('the platform can scan and decide duplicate listing candidates', async () => {
    const propertyA = world.store.get(world.propertyA);
    const propertyB = world.store.get(world.propertyB);
    assert.ok(propertyA);
    assert.ok(propertyB);

    world.store.patch(world.propertyA, {
      status: 'published',
      title: 'Identical Kampala bungalow',
      area: 'Ntinda',
      address: 'Plot 10 Ntinda Road',
      price: 500_000_000,
    });
    world.store.patch(world.propertyB, {
      status: 'published',
      title: 'Identical Kampala bungalow',
      area: 'Ntinda',
      address: 'Plot 10 Ntinda Road',
      price: 500_000_000,
    });

    world.store.signIn(SUBJECTS.superAdmin);
    const scan = await invoke(scanDuplicateListings, world.ctx, {});
    assert.ok(scan.flagsCreated >= 1);

    const flags = await invoke(listDuplicateListingFlags, world.ctx, {});
    assert.ok(flags.length >= 1);

    const decision = await invoke(decideDuplicateListingFlag, world.ctx, {
      flagId: flags[0]?.id as Id<'duplicateListingFlags'>,
      status: 'dismissed',
      resolution: 'Separate agencies advertised the same physical property.',
    });
    assert.equal(decision.status, 'dismissed');
  });
});
