/**
 * The viewing journey.
 *
 * These tests are about the promises the last minute of the customer's time
 * has to keep:
 *
 *  1. a customer with no account can arrange a viewing;
 *  2. the fixed UGX 5,000 fee is enforced by the server;
 *  3. one request key means one booking and one payment;
 *  4. the slot is held while the payment is in flight;
 *  5. the money settling confirms the booking;
 *  6. and the money failing gives the slot back;
 *  7. a listing without a fee still requires payment;
 *  8. the reference code is what unlocks the address;
 *  9. and a wrong reference code unlocks nothing.
 */
import assert from 'node:assert/strict';
import { after, beforeEach, describe, test } from 'node:test';

import { buildSandboxCallback } from '../lib/payments/sandbox.js';
import { getMapLocation } from '../maps.js';
import { handleProviderCallback } from '../payments.js';
import { confirmViewing } from '../viewings.js';
import { getViewingAccess, expireUnpaidViewings, startViewing } from '../viewingPayments.js';
import { type Id } from '../lib/types.js';
import { createViewingWorld, VIEWING_SUBJECTS, type ViewingWorld } from './fixtures.js';
import { invoke, SWEEP_SECRET } from './harness.js';

/* -------------------------------------------------------------------------- */
/* The world                                                                    */
/* -------------------------------------------------------------------------- */

let world: ViewingWorld;

/** What the agency charges for one viewing in these tests. */
const VIEWING_FEE = 5_000;

/**
 * The secret the sandbox signs its callbacks with in these tests.
 *
 * The deployment chooses this; it is not written in the source, because a
 * secret in the source is a published secret and a published secret lets
 * anybody forge a payment that succeeded.
 */
const SANDBOX_SECRET = 'test-only-sandbox-secret';

/** The customer who arranges the viewing. It is a guest, with no account. */
const GUEST = {
  name: 'Beino Mugisha',
  phone: '0772123456',
  email: 'beino@example.test',
};

beforeEach(() => {
  world = createViewingWorld();

  // The gateway runs in the sandbox for the whole suite: no provider has
  // credentials here, and a sandbox payment never moves money. The sandbox
  // still needs a secret of its own, because a callback that signs a payment
  // as paid is worth forging.
  process.env.PAYMENT_GATEWAY_MODE = 'sandbox';
  process.env.PAYMENT_SANDBOX_SECRET = SANDBOX_SECRET;
});

after(() => {
  delete process.env.PAYMENT_GATEWAY_MODE;
  delete process.env.PAYMENT_SANDBOX_SECRET;
});

/** A slot an hour into tomorrow. */
function tomorrowSlot(): { start: number; end: number } {
  const start = new Date();
  start.setUTCDate(start.getUTCDate() + 1);
  start.setUTCHours(10, 0, 0, 0);
  return { start: start.getTime(), end: start.getTime() + 30 * 60_000 };
}

/** The price the listing charges, set on the listing itself. */
function chargeViewingFee(fee: number | undefined): void {
  world.store.patch(world.propertyId, { viewingFee: fee });
}

/** Every booking on record. */
function bookings() {
  return world.store.all('viewingBookings') as Array<Record<string, unknown>>;
}

/** Every payment transaction on record. */
function transactions() {
  return world.store.all('paymentTransactions') as Array<Record<string, unknown>>;
}

/**
 * Arrange a viewing as a guest.
 */
async function arrange(overrides: Record<string, unknown> = {}) {
  world.store.signOut();
  const slot = tomorrowSlot();

  return invoke(startViewing, world.ctx, {
    input: {
      propertyId: world.propertyId,
      scheduledFor: slot.start,
      slotEnd: slot.end,
      slot: 'morning',
      name: GUEST.name,
      phone: GUEST.phone,
      email: GUEST.email,
      requestId: 'journey-key-0001',
      ...overrides,
    },
  });
}

/**
 * Deliver a provider callback, exactly as the provider would send it.
 */
async function deliver(reference: string, status: 'succeeded' | 'failed', amount?: number) {
  const callback = await buildSandboxCallback({
    provider: 'flutterwave',
    reference,
    status,
    amount: amount ?? VIEWING_FEE,
    currency: 'UGX',
  });

  return invoke(handleProviderCallback, world.ctx, {
    provider: 'flutterwave',
    rawBody: callback.rawBody,
    headers: callback.headers,
  });
}

/* -------------------------------------------------------------------------- */
/* Arranging                                                                   */
/* -------------------------------------------------------------------------- */

describe('arranging a viewing', () => {
  test('a customer with no account can arrange a viewing', async () => {
    chargeViewingFee(VIEWING_FEE);

    const journey = await arrange();

    assert.equal(journey.accessCode, '', 'no access code is issued before payment');
    assert.ok(journey.payment?.reference, 'a payment reference is provided');
    assert.equal(journey.property.id, world.propertyId);
    assert.equal(journey.agent.name, 'Grace Nakato', 'and they know who they are meeting');
  });

  test('the reference is one the customer can read over the phone', async () => {
    chargeViewingFee(VIEWING_FEE);

    const journey = await arrange();

    await payAndRefresh(journey);
    assert.match(journey.accessCode, /^VW-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
  });

  test('the fixed price overrides both listing and request amounts', async () => {
    chargeViewingFee(30_000);

    const journey = await arrange({ fee: 1, amount: 1 });

    assert.equal(journey.fee, VIEWING_FEE, 'the platform fee is UGX 5,000');
    assert.equal(journey.payment!.amount, VIEWING_FEE, 'and the payment is for it');
  });

  test('a missing listing fee still requires the platform viewing payment', async () => {
    chargeViewingFee(undefined);

    const journey = await arrange();

    assert.equal(journey.isFree, false);
    assert.equal(journey.fee, VIEWING_FEE);
    assert.equal(journey.payment?.amount, VIEWING_FEE);
    assert.equal(journey.confirmed, false, 'payment must settle first');
  });

  test('one request key means one booking and one payment', async () => {
    chargeViewingFee(VIEWING_FEE);

    const first = await arrange();
    const second = await arrange();

    assert.equal(first.bookingId, second.bookingId, 'the same booking');
    assert.equal(bookings().length, 1, 'and only one booking was written');
    assert.equal(transactions().length, 1, 'and only one payment was started');
  });

  test('the slot is held while the payment is in flight', async () => {
    chargeViewingFee(VIEWING_FEE);

    const journey = await arrange();

    const booking = bookings().find((row) => row._id === journey.bookingId)!;

    assert.equal(booking.status, 'requested', 'the booking is waiting for the money');
    assert.equal(booking.creditState, 'none', 'and it holds no credit');
  });

  test('the slot cannot be taken twice', async () => {
    chargeViewingFee(VIEWING_FEE);

    await arrange();

    await assert.rejects(
      () => arrange({ requestId: 'journey-key-0002' }),
      /just been taken|slot/i,
      'the second customer is refused',
    );
  });
});

/* -------------------------------------------------------------------------- */
/* Paying                                                                       */
/* -------------------------------------------------------------------------- */

describe('paying for a viewing', () => {
  test('the money settling confirms the booking', async () => {
    chargeViewingFee(VIEWING_FEE);

    const journey = await arrange();

    await payAndRefresh(journey);

    const booking = bookings().find((row) => row._id === journey.bookingId)!;

    assert.equal(booking.status, 'confirmed', 'the booking is confirmed');
  });

  test('the booking is linked to the payment that paid for it', async () => {
    chargeViewingFee(VIEWING_FEE);

    const journey = await arrange();

    const transaction = transactions().find((row) => row.reference === journey.payment!.reference)!;
    const booking = bookings().find((row) => row._id === journey.bookingId)!;

    assert.equal(booking.paymentId, transaction._id);
    assert.equal(booking.viewingFee, VIEWING_FEE);
    assert.equal(transaction.relatedType, 'viewingBooking');
    assert.equal(transaction.relatedId, journey.bookingId);
  });

  test('the money failing gives the slot back', async () => {
    chargeViewingFee(VIEWING_FEE);

    const journey = await arrange();

    await deliver(journey.payment!.reference, 'failed');

    const booking = bookings().find((row) => row._id === journey.bookingId)!;

    assert.equal(booking.status, 'cancelled', 'the booking is cancelled');
    assert.equal(booking.cancellationReason, 'The viewing fee was not paid.');
  });

  test('a payment for a different amount confirms nothing', async () => {
    chargeViewingFee(VIEWING_FEE);

    const journey = await arrange();

    const outcome = await deliver(journey.payment!.reference, 'succeeded', 1);

    assert.equal(outcome.accepted, false, 'the platform refuses the amount');
    assert.match(outcome.reason ?? '', /settled 1 but the payment was for/i);

    const booking = bookings().find((row) => row._id === journey.bookingId)!;

    assert.notEqual(booking.status, 'confirmed', 'and the viewing is not confirmed');
  });
});

/* -------------------------------------------------------------------------- */
/* The slot going back                                                           */
/* -------------------------------------------------------------------------- */

describe('the slot going back', () => {
  test('the sweep is refused without the deployment’s secret', async () => {
    chargeViewingFee(VIEWING_FEE);

    await arrange();

    // The sweep writes to the database, so it is closed to the public. A
    // stranger who finds the function on the deployment gets nothing.
    await assert.rejects(
      invoke(expireUnpaidViewings, world.ctx, {
        at: Date.now() + 31 * 60_000,
        cronToken: 'not-the-secret',
      }),
      /scheduled job/,
    );
  });

  test('a payment that never settles gives the slot back', async () => {
    chargeViewingFee(VIEWING_FEE);

    const journey = await arrange();

    const sweep = await invoke(expireUnpaidViewings, world.ctx, {
      at: Date.now() + 31 * 60_000,
      cronToken: SWEEP_SECRET,
    });

    assert.equal(sweep.released, 1, 'the slot was given back');

    const booking = bookings().find((row) => row._id === journey.bookingId)!;

    assert.equal(booking.status, 'cancelled');
    assert.equal(booking.cancellationReason, 'The viewing fee was not paid in time.');
  });

  test('a payment that is still in flight keeps its slot', async () => {
    chargeViewingFee(VIEWING_FEE);

    await arrange();

    const sweep = await invoke(expireUnpaidViewings, world.ctx, {
      at: Date.now() + 10 * 60_000,
      cronToken: SWEEP_SECRET,
    });

    assert.equal(sweep.released, 0, 'the customer is still paying');
  });

  test('a paid viewing keeps its slot', async () => {
    chargeViewingFee(VIEWING_FEE);

    const journey = await arrange();
    await payAndRefresh(journey);

    const sweep = await invoke(expireUnpaidViewings, world.ctx, {
      at: Date.now() + 31 * 60_000,
      cronToken: SWEEP_SECRET,
    });

    assert.equal(sweep.released, 0, 'the money arrived');

    const booking = bookings().find((row) => row._id === journey.bookingId)!;

    assert.equal(booking.status, 'confirmed');
  });
});

/* -------------------------------------------------------------------------- */
/* Finding it again                                                             */
/* -------------------------------------------------------------------------- */

describe('finding the viewing again', () => {
  test('the reference brings the booking back', async () => {
    chargeViewingFee(VIEWING_FEE);

    const journey = await arrange();
    await payAndRefresh(journey);

    world.store.signOut();

    const found = await invoke(getViewingAccess, world.ctx, {
      input: { code: journey.accessCode, propertyId: world.propertyId },
    });

    assert.equal(found.bookingId, journey.bookingId);
    assert.equal(found.confirmed, true);
    assert.equal(found.directionsUnlocked, true, 'and the directions are theirs');
  });

  test('the reference is matched whatever case it is written in', async () => {
    chargeViewingFee(VIEWING_FEE);

    const journey = await arrange();
    await payAndRefresh(journey);

    world.store.signOut();

    const found = await invoke(getViewingAccess, world.ctx, {
      input: { code: journey.accessCode.toLowerCase() },
    });

    assert.equal(found.bookingId, journey.bookingId);
  });

  test('a wrong reference finds nothing', async () => {
    chargeViewingFee(VIEWING_FEE);

    await arrange();

    world.store.signOut();

    await assert.rejects(
      () => invoke(getViewingAccess, world.ctx, { input: { code: 'VW-0000-0000' } }),
      /could not find a viewing/i,
    );
  });
});

/* -------------------------------------------------------------------------- */
/* The address                                                                  */
/* -------------------------------------------------------------------------- */

describe('the address', () => {
  test('a customer with the reference and a paid booking gets the address', async () => {
    chargeViewingFee(VIEWING_FEE);

    const journey = await arrange();
    await payAndRefresh(journey);

    world.store.signOut();

    const location = await invoke(getMapLocation, world.ctx, {
      propertyId: world.propertyId,
      accessCode: journey.accessCode,
    });

    assert.equal(location.precision, 'exact', 'the address is theirs');
    assert.equal(location.address, '12 Acacia Road, Ntinda', 'and it is the real one');
  });

  test('a customer with the reference and an unpaid booking does not', async () => {
    chargeViewingFee(VIEWING_FEE);

    const journey = await arrange();

    world.store.signOut();

    const location = await invoke(getMapLocation, world.ctx, {
      propertyId: world.propertyId,
      accessCode: journey.accessCode,
    });

    assert.equal(location.precision, 'approximate', 'the money has not arrived');
    assert.equal(location.address, null);
  });

  test('a customer with no reference does not', async () => {
    chargeViewingFee(VIEWING_FEE);

    await arrange();

    world.store.signOut();

    const location = await invoke(getMapLocation, world.ctx, {
      propertyId: world.propertyId,
    });

    assert.equal(location.precision, 'approximate');
    assert.equal(location.address, null);
  });

  test('a booking that says it is confirmed does not give the address before the payment', async () => {
    chargeViewingFee(VIEWING_FEE);

    const journey = await arrange();

    // The booking claims to be confirmed, but the money has not arrived.
    journey.accessCode = 'VW-ABCD-EFGH';
    world.store.patch(journey.bookingId, { status: 'confirmed', accessCode: journey.accessCode });

    world.store.signOut();

    const location = await invoke(getMapLocation, world.ctx, {
      propertyId: world.propertyId,
      accessCode: journey.accessCode,
    });

    assert.equal(location.precision, 'approximate', 'the money comes before the address');
    assert.equal(location.reason, 'payment-pending');
    assert.equal(location.address, null);
  });
});

/* -------------------------------------------------------------------------- */
/* The money and the agency                                                    */
/* -------------------------------------------------------------------------- */

describe('the money and the agency', () => {
  test('the agency cannot confirm a viewing that has not been paid for', async () => {
    chargeViewingFee(VIEWING_FEE);

    const journey = await arrange();

    world.store.signIn(VIEWING_SUBJECTS.agent);

    await assert.rejects(
      () =>
        invoke(confirmViewing, world.ctx, {
          bookingId: journey.bookingId as Id<'viewingBookings'>,
        }),
      /not been paid/i,
      'the address is not released for a viewing nobody has paid for',
    );

    const booking = bookings().find((row) => row._id === journey.bookingId)!;

    assert.equal(booking.status, 'requested', 'and the booking is still waiting for the money');
  });

  test('the journey says the directions are locked until the money lands', async () => {
    chargeViewingFee(VIEWING_FEE);

    const journey = await arrange();

    assert.equal(journey.paymentState, 'unpaid');
    assert.equal(journey.directionsUnlocked, false, 'so there is nowhere to navigate to yet');

    await payAndRefresh(journey);

    const access = await invoke(getViewingAccess, world.ctx, {
      input: { code: journey.accessCode },
    });

    assert.equal(access.paymentState, 'paid');
    assert.equal(access.directionsUnlocked, true, 'and the route opens once it does');
  });

  test('the agency cannot bypass payment when the listing has no fee', async () => {
    chargeViewingFee(undefined);

    const journey = await arrange();

    assert.equal(journey.paymentState, 'unpaid');
    assert.equal(journey.payment?.amount, VIEWING_FEE);

    world.store.signIn(VIEWING_SUBJECTS.agent);

    await assert.rejects(
      () =>
        invoke(confirmViewing, world.ctx, {
          bookingId: journey.bookingId as Id<'viewingBookings'>,
        }),
      /not been paid/i,
    );

    const booking = bookings().find((row) => row._id === journey.bookingId)!;

    assert.equal(booking.status, 'requested', 'payment cannot be bypassed');
  });
});

/** Obtain the code through the public payment-reference lookup after settlement. */
async function payAndRefresh(journey: Awaited<ReturnType<typeof arrange>>) {
  const outcome = await deliver(journey.payment!.reference, 'succeeded');
  assert.equal(outcome.accepted, true);
  const refreshed = await invoke(getViewingAccess, world.ctx, {
    input: { paymentReference: journey.payment!.reference, propertyId: world.propertyId },
  });
  Object.assign(journey, refreshed);
}
