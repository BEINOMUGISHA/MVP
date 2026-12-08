/**
 * The property viewing module.
 *
 * These tests are about the promises a viewing makes:
 *
 *  1. booking reserves one credit per property;
 *  2. the same request key is the same booking, not two;
 *  3. two bookings may not hold the same agent at the same time;
 *  4. an expired pass cannot be used for a new booking;
 *  5. a pass without enough credits cannot be used either;
 *  6. a cancellation gives the credit back;
 *  7. a reschedule keeps the credit and frees the old slot;
 *  8. a viewing cannot be completed before it was confirmed;
 *  9. a completed viewing spends the credit;
 * 10. feedback needs a viewing that happened;
 * 11. the agent has a day, and the customer has a history;
 * 12. and the reminders fire when they are due.
 */
import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import {
  acknowledgeViewing,
  addViewingFollowUp,
  agentSchedule,
  bookViewings,
  cancelBooking,
  completeViewingFollowUp,
  confirmViewing,
  getViewingDetail,
  listAgentViewings,
  listAvailableSlots,
  moveViewing,
  myViewingHistory,
  recordAttendance,
  runViewingReminders,
  setViewingAvailability,
  setViewingMeetingPoint,
  startViewing,
  submitViewingFeedback,
} from '../viewings.js';
import { invoke, SWEEP_SECRET } from './harness.js';
import { type Id } from '../lib/types.js';
import { VIEWING_SUBJECTS, createViewingWorld, type ViewingWorld } from './fixtures.js';

/* -------------------------------------------------------------------------- */
/* The world                                                                    */
/* -------------------------------------------------------------------------- */

/**
 * A slot an hour into tomorrow, in local time.
 *
 * The slot grid is local — East Africa Time, which is three hours ahead of
 * UTC — so the tests choose slots the way the platform offers them: on the
 * local clock.
 */
function tomorrowSlot(localHour: number): { start: number; end: number } {
  const start = new Date();
  start.setUTCDate(start.getUTCDate() + 1);
  start.setUTCHours(localHour - 3, 0, 0, 0);
  return { start: start.getTime(), end: start.getTime() + 30 * 60_000 };
}

/** The local date of a timestamp, as `YYYY-MM-DD`. */
function dateKeyOf(timestamp: number): string {
  const shifted = new Date(timestamp + 180 * 60_000);
  return `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, '0')}-${String(
    shifted.getUTCDate(),
  ).padStart(2, '0')}`;
}

/** The local weekday of a timestamp, where 0 is Sunday. */
function weekdayOf(timestamp: number): number {
  const parts = dateKeyOf(timestamp).split('-');
  const year = Number(parts[0]);
  const month = Number(parts[1]);
  const day = Number(parts[2]);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

let world: ViewingWorld;

beforeEach(() => {
  world = createViewingWorld();
});

/* -------------------------------------------------------------------------- */
/* Booking                                                                      */
/* -------------------------------------------------------------------------- */

describe('booking', () => {
  test('booking a viewing reserves one credit per property', async () => {
    world.store.signIn(VIEWING_SUBJECTS.customer);

    const slot = tomorrowSlot(9);

    const result = await invoke(bookViewings, world.ctx, {
      input: {
        propertyIds: [world.propertyId, world.secondPropertyId],
        entitlementId: world.entitlementId,
        scheduledFor: slot.start,
        slotEnd: slot.end,
        slot: 'morning',
        requestId: 'request-multi-0001',
      },
    });

    assert.equal(result.bookings.length, 2, 'one booking per property');

    const entitlement = world.store.get(world.entitlementId)!;
    assert.equal(entitlement.creditsReserved, 2, 'two credits reserved');
    assert.equal(entitlement.creditsConsumed, 0, 'no credit spent yet');
    assert.equal(entitlement.creditsTotal, 5, 'the pass still owns five credits');

    for (const booking of result.bookings) {
      assert.equal(booking.status, 'requested', 'a new booking waits for the agent');
      assert.equal(booking.creditState, 'reserved');
      assert.equal(booking.agentId, world.agentId);
      assert.equal(booking.slotStart, slot.start);
      assert.equal(booking.slotEnd, slot.end);
    }
  });

  test('the same request key is the same booking, not two', async () => {
    world.store.signIn(VIEWING_SUBJECTS.customer);

    const slot = tomorrowSlot(10);

    const input = {
      propertyIds: [world.propertyId],
      entitlementId: world.entitlementId,
      scheduledFor: slot.start,
      slotEnd: slot.end,
      slot: 'morning',
      requestId: 'request-same-0001',
    };

    const first = await invoke(bookViewings, world.ctx, { input });
    const second = await invoke(bookViewings, world.ctx, { input });

    assert.equal(first.bookings[0]!.id, second.bookings[0]!.id, 'the same booking comes back');
    assert.equal(world.store.all('viewingBookings').length, 1, 'only one booking exists');

    const entitlement = world.store.get(world.entitlementId)!;
    assert.equal(entitlement.creditsReserved, 1, 'only one credit was reserved');
  });

  test('a repeated multi-property request comes back whole', async () => {
    world.store.signIn(VIEWING_SUBJECTS.customer);

    const slot = tomorrowSlot(11);

    const input = {
      propertyIds: [world.propertyId, world.secondPropertyId],
      entitlementId: world.entitlementId,
      scheduledFor: slot.start,
      slotEnd: slot.end,
      slot: 'morning',
      requestId: 'request-multi-again1',
    };

    const first = await invoke(bookViewings, world.ctx, { input });
    const second = await invoke(bookViewings, world.ctx, { input });

    assert.equal(first.bookings.length, 2);
    assert.equal(
      second.bookings.length,
      2,
      'the whole appointment comes back, not just its first property',
    );
    assert.equal(world.store.all('viewingBookings').length, 2, 'and nothing was booked twice');
    assert.equal(
      world.store.get(world.entitlementId)!.creditsReserved,
      2,
      'and only two credits were reserved',
    );
  });

  test('a booking cannot be made with somebody else’s pass', async () => {
    world.store.signIn(VIEWING_SUBJECTS.customer);

    const slot = tomorrowSlot(11);

    await assert.rejects(
      invoke(bookViewings, world.ctx, {
        input: {
          propertyIds: [world.propertyId],
          entitlementId: world.otherEntitlementId,
          scheduledFor: slot.start,
          slotEnd: slot.end,
          slot: 'morning',
          requestId: 'request-foreign-0001',
        },
      }),
      /belongs to another account/,
    );
  });

  test('a property outside the pass cannot be booked', async () => {
    world.store.signIn(VIEWING_SUBJECTS.customer);

    const slot = tomorrowSlot(12);

    // A listing that the agency does not own, and the pass does not reach.
    const otherProperty = world.store.insert('properties', {
      agencyId: world.store.insert('agencies', {
        name: 'Entebbe Estates',
        slug: 'entebbe-estates',
        contactEmail: 'hello@entebbeestates.test',
        contactPhone: '+256772000002',
        isVerified: true,
        isActive: true,
        commissionRate: 5,
        createdAt: 1700000000000,
        updatedAt: 1700000000000,
      }),
      agentId: world.agentId,
      title: 'Bungalow in Entebbe',
      description: 'Away from the noise.',
      propertyType: 'house',
      transactionType: 'rent',
      status: 'published',
      rentAmount: 900_000,
      currency: 'UGX',
      paymentPeriod: 'monthly',
      negotiability: 'negotiable',
      bedrooms: 2,
      bathrooms: 1,
      sizeSqm: 120,
      parkingSpaces: 1,
      furnishing: 'unfurnished',
      district: 'Wakiso',
      city: 'Entebbe',
      area: 'Kiwafu',
      availabilityStatus: 'available-now',
      amenities: ['water'],
      imageUrls: [],
      videoUrls: [],
      viewCount: 0,
      inquiryCount: 0,
      favoriteCount: 0,
      isFeatured: false,
      isVerified: true,
      verificationStatus: 'verified',
      isArchived: false,
      publishedAt: 1700000000000,
      createdAt: 1700000000000,
      updatedAt: 1700000000000,
    });

    await assert.rejects(
      invoke(bookViewings, world.ctx, {
        input: {
          propertyIds: [otherProperty],
          entitlementId: world.entitlementId,
          scheduledFor: slot.start,
          slotEnd: slot.end,
          slot: 'morning',
          requestId: 'request-outside-0001',
        },
      }),
      /outside the agencies your pass covers/,
    );
  });
});

/* -------------------------------------------------------------------------- */
/* Conflicts                                                                    */
/* -------------------------------------------------------------------------- */

describe('conflicts', () => {
  test('two bookings may not hold the same agent at the same time', async () => {
    world.store.signIn(VIEWING_SUBJECTS.customer);

    const slot = tomorrowSlot(13);

    await invoke(bookViewings, world.ctx, {
      input: {
        propertyIds: [world.propertyId],
        entitlementId: world.entitlementId,
        scheduledFor: slot.start,
        slotEnd: slot.end,
        slot: 'afternoon',
        requestId: 'request-first-00001',
      },
    });

    // The second customer takes the very same slot.
    world.store.signIn(VIEWING_SUBJECTS.otherCustomer);

    await assert.rejects(
      invoke(bookViewings, world.ctx, {
        input: {
          propertyIds: [world.secondPropertyId],
          entitlementId: world.otherEntitlementId,
          scheduledFor: slot.start,
          slotEnd: slot.end,
          slot: 'afternoon',
          requestId: 'request-second-0001',
        },
      }),
      /slot has just been taken/,
    );

    assert.equal(
      world.store.all('viewingBookings').length,
      1,
      'the second booking was not written',
    );
  });

  test('a booking that overlaps the edge of another one is still a conflict', async () => {
    world.store.signIn(VIEWING_SUBJECTS.customer);

    const slot = tomorrowSlot(14);

    await invoke(bookViewings, world.ctx, {
      input: {
        propertyIds: [world.propertyId],
        entitlementId: world.entitlementId,
        scheduledFor: slot.start,
        slotEnd: slot.end,
        slot: 'afternoon',
        requestId: 'request-edge-00001',
      },
    });

    world.store.signIn(VIEWING_SUBJECTS.otherCustomer);

    // Half an hour later, and half an hour long: it overlaps the first slot.
    await assert.rejects(
      invoke(bookViewings, world.ctx, {
        input: {
          propertyIds: [world.secondPropertyId],
          entitlementId: world.otherEntitlementId,
          scheduledFor: slot.start + 15 * 60_000,
          slotEnd: slot.start + 45 * 60_000,
          slot: 'afternoon',
          requestId: 'request-edge-00002',
        },
      }),
      /slot has just been taken/,
    );
  });

  test('a cancelled booking gives its slot back', async () => {
    world.store.signIn(VIEWING_SUBJECTS.customer);

    const slot = tomorrowSlot(15);

    const first = await invoke(bookViewings, world.ctx, {
      input: {
        propertyIds: [world.propertyId],
        entitlementId: world.entitlementId,
        scheduledFor: slot.start,
        slotEnd: slot.end,
        slot: 'afternoon',
        requestId: 'request-give-back-01',
      },
    });

    await invoke(cancelBooking, world.ctx, {
      input: { bookingId: first.bookings[0]!.id, reason: 'Plans changed.' },
    });

    world.store.signIn(VIEWING_SUBJECTS.otherCustomer);

    // The slot is free again.
    const second = await invoke(bookViewings, world.ctx, {
      input: {
        propertyIds: [world.secondPropertyId],
        entitlementId: world.otherEntitlementId,
        scheduledFor: slot.start,
        slotEnd: slot.end,
        slot: 'afternoon',
        requestId: 'request-give-back-02',
      },
    });

    assert.equal(second.bookings[0]!.status, 'requested');
  });
});

/* -------------------------------------------------------------------------- */
/* The pass                                                                     */
/* -------------------------------------------------------------------------- */

describe('the pass', () => {
  test('an expired pass cannot be used for a new booking', async () => {
    world.store.signIn(VIEWING_SUBJECTS.customer);

    // Move the pass into the past.
    world.store.patch(world.entitlementId, { expiresAt: Date.now() - 1000 });

    const slot = tomorrowSlot(16);

    await assert.rejects(
      invoke(bookViewings, world.ctx, {
        input: {
          propertyIds: [world.propertyId],
          entitlementId: world.entitlementId,
          scheduledFor: slot.start,
          slotEnd: slot.end,
          slot: 'afternoon',
          requestId: 'request-expired-001',
        },
      }),
      /has expired/,
    );

    assert.equal(world.store.all('viewingBookings').length, 0, 'no booking was written');
  });

  test('a pass without enough credits cannot be used', async () => {
    world.store.signIn(VIEWING_SUBJECTS.customer);

    // One credit left, three properties chosen.
    world.store.patch(world.entitlementId, { creditsTotal: 1 });

    const slot = tomorrowSlot(17);

    await assert.rejects(
      invoke(bookViewings, world.ctx, {
        input: {
          propertyIds: [world.propertyId, world.secondPropertyId],
          entitlementId: world.entitlementId,
          scheduledFor: slot.start,
          slotEnd: slot.end,
          slot: 'evening',
          requestId: 'request-no-credit-01',
        },
      }),
      /credit\(s\) left/,
    );
  });

  test('a cancelled booking gives the credit back', async () => {
    world.store.signIn(VIEWING_SUBJECTS.customer);

    const slot = tomorrowSlot(18);

    const result = await invoke(bookViewings, world.ctx, {
      input: {
        propertyIds: [world.propertyId],
        entitlementId: world.entitlementId,
        scheduledFor: slot.start,
        slotEnd: slot.end,
        slot: 'evening',
        requestId: 'request-cancel-0001',
      },
    });

    assert.equal(world.store.get(world.entitlementId)!.creditsReserved, 1);

    const cancelled = await invoke(cancelBooking, world.ctx, {
      input: { bookingId: result.bookings[0]!.id, reason: 'Something came up.' },
    });

    assert.equal(cancelled.status, 'cancelled');
    assert.equal(cancelled.creditState, 'released');

    const entitlement = world.store.get(world.entitlementId)!;
    assert.equal(entitlement.creditsReserved, 0, 'the credit is available again');
    assert.equal(entitlement.creditsConsumed, 0, 'and it was never spent');
  });

  test('a booking that has happened cannot be cancelled', async () => {
    world.store.signIn(VIEWING_SUBJECTS.customer);

    const slot = tomorrowSlot(19);

    const result = await invoke(bookViewings, world.ctx, {
      input: {
        propertyIds: [world.propertyId],
        entitlementId: world.entitlementId,
        scheduledFor: slot.start,
        slotEnd: slot.end,
        slot: 'evening',
        requestId: 'request-toolong-0001',
      },
    });

    await invoke(cancelBooking, world.ctx, {
      input: { bookingId: result.bookings[0]!.id, reason: 'Changed my mind.' },
    });

    await assert.rejects(
      invoke(cancelBooking, world.ctx, {
        input: { bookingId: result.bookings[0]!.id, reason: 'Changed my mind again.' },
      }),
      /already been cancelled/,
    );
  });
});

/* -------------------------------------------------------------------------- */
/* Rescheduling                                                                 */
/* -------------------------------------------------------------------------- */

describe('rescheduling', () => {
  test('moving a booking keeps the credit and frees the old slot', async () => {
    world.store.signIn(VIEWING_SUBJECTS.customer);

    const first = tomorrowSlot(8);
    const second = tomorrowSlot(16);

    const result = await invoke(bookViewings, world.ctx, {
      input: {
        propertyIds: [world.propertyId],
        entitlementId: world.entitlementId,
        scheduledFor: first.start,
        slotEnd: first.end,
        slot: 'morning',
        requestId: 'request-move-00001',
      },
    });

    const bookingId = result.bookings[0]!.id;

    const moved = await invoke(moveViewing, world.ctx, {
      input: {
        bookingId,
        scheduledFor: second.start,
        slotEnd: second.end,
        slot: 'afternoon',
        reason: 'I am at work that morning.',
      },
    });

    assert.equal(moved.status, 'rescheduled', 'the booking waits to be agreed again');
    assert.equal(moved.scheduledFor, second.start);
    assert.equal(moved.previousScheduledFor, first.start, 'the old slot is remembered');
    assert.equal(moved.creditState, 'reserved', 'the credit never left the customer');

    const entitlement = world.store.get(world.entitlementId)!;
    assert.equal(entitlement.creditsReserved, 1, 'still one credit reserved');

    // The old slot is free for somebody else.
    world.store.signIn(VIEWING_SUBJECTS.otherCustomer);

    const taken = await invoke(bookViewings, world.ctx, {
      input: {
        propertyIds: [world.secondPropertyId],
        entitlementId: world.otherEntitlementId,
        scheduledFor: first.start,
        slotEnd: first.end,
        slot: 'morning',
        requestId: 'request-move-00002',
      },
    });

    assert.equal(taken.bookings[0]!.status, 'requested');
  });

  test('moving a booking onto a taken slot is refused', async () => {
    world.store.signIn(VIEWING_SUBJECTS.customer);

    const first = tomorrowSlot(9);
    const second = tomorrowSlot(17);

    const mine = await invoke(bookViewings, world.ctx, {
      input: {
        propertyIds: [world.propertyId],
        entitlementId: world.entitlementId,
        scheduledFor: first.start,
        slotEnd: first.end,
        slot: 'morning',
        requestId: 'request-clash-0001',
      },
    });

    world.store.signIn(VIEWING_SUBJECTS.otherCustomer);

    await invoke(bookViewings, world.ctx, {
      input: {
        propertyIds: [world.secondPropertyId],
        entitlementId: world.otherEntitlementId,
        scheduledFor: second.start,
        slotEnd: second.end,
        slot: 'afternoon',
        requestId: 'request-clash-0002',
      },
    });

    world.store.signIn(VIEWING_SUBJECTS.customer);

    await assert.rejects(
      invoke(moveViewing, world.ctx, {
        input: {
          bookingId: mine.bookings[0]!.id,
          scheduledFor: second.start,
          slotEnd: second.end,
          slot: 'afternoon',
        },
      }),
      /slot has just been taken/,
    );
  });

  test('a cancelled booking cannot be moved', async () => {
    world.store.signIn(VIEWING_SUBJECTS.customer);

    const slot = tomorrowSlot(10);

    const result = await invoke(bookViewings, world.ctx, {
      input: {
        propertyIds: [world.propertyId],
        entitlementId: world.entitlementId,
        scheduledFor: slot.start,
        slotEnd: slot.end,
        slot: 'morning',
        requestId: 'request-nomove-0001',
      },
    });

    await invoke(cancelBooking, world.ctx, {
      input: { bookingId: result.bookings[0]!.id, reason: 'Cancelled.' },
    });

    await assert.rejects(
      invoke(moveViewing, world.ctx, {
        input: {
          bookingId: result.bookings[0]!.id,
          scheduledFor: slot.start + 60 * 60_000,
          slotEnd: slot.start + 90 * 60_000,
          slot: 'morning',
        },
      }),
      /cannot become rescheduled|cancelled/,
    );
  });
});

/* -------------------------------------------------------------------------- */
/* The lifecycle                                                                */
/* -------------------------------------------------------------------------- */

describe('the lifecycle', () => {
  async function bookOne(): Promise<{ bookingId: Id<'viewingBookings'> }> {
    world.store.signIn(VIEWING_SUBJECTS.customer);
    const slot = tomorrowSlot(11);
    const result = await invoke(bookViewings, world.ctx, {
      input: {
        propertyIds: [world.propertyId],
        entitlementId: world.entitlementId,
        scheduledFor: slot.start,
        slotEnd: slot.end,
        slot: 'morning',
        requestId: 'request-life-000001',
      },
    });
    return { bookingId: result.bookings[0]!.id };
  }

  test('a viewing cannot be completed before it was confirmed', async () => {
    const { bookingId } = await bookOne();

    world.store.signIn(VIEWING_SUBJECTS.agent);

    await assert.rejects(
      invoke(recordAttendance, world.ctx, {
        input: { bookingId, attended: true },
      }),
      /cannot become completed/,
    );
  });

  test('the agent confirms, and the reminders are queued', async () => {
    const { bookingId } = await bookOne();

    world.store.signIn(VIEWING_SUBJECTS.agent);

    const confirmed = await invoke(confirmViewing, world.ctx, { bookingId });

    assert.equal(confirmed.status, 'confirmed');
    assert.ok(confirmed.agentConfirmedAt, 'the agent recorded when they agreed');

    const reminders = world.store.all('viewingReminders');
    assert.equal(reminders.length, 2, 'an evening-before and an hour-before reminder');

    const notifications = world.store.all('notifications');
    assert.ok(
      notifications.some((note) => note.title === 'Your viewing is confirmed'),
      'the customer was told',
    );
  });

  test('the customer acknowledges the appointment', async () => {
    const { bookingId } = await bookOne();

    world.store.signIn(VIEWING_SUBJECTS.agent);
    await invoke(confirmViewing, world.ctx, { bookingId });

    world.store.signIn(VIEWING_SUBJECTS.customer);
    const acknowledged = await invoke(acknowledgeViewing, world.ctx, { bookingId });

    assert.equal(acknowledged.status, 'confirmed');
    assert.ok(acknowledged.confirmedAt, 'the customer recorded their agreement');
  });

  test('a viewing that happens spends the credit', async () => {
    const { bookingId } = await bookOne();

    world.store.signIn(VIEWING_SUBJECTS.agent);
    await invoke(confirmViewing, world.ctx, { bookingId });
    await invoke(startViewing, world.ctx, { bookingId });

    const completed = await invoke(recordAttendance, world.ctx, {
      input: { bookingId, attended: true },
    });

    assert.equal(completed.status, 'completed');
    assert.equal(completed.creditState, 'consumed');
    assert.equal(completed.attended, true);

    const entitlement = world.store.get(world.entitlementId)!;
    assert.equal(entitlement.creditsReserved, 0);
    assert.equal(entitlement.creditsConsumed, 1, 'the credit is spent');
  });

  test('a customer who does not turn up still spends the credit', async () => {
    const { bookingId } = await bookOne();

    world.store.signIn(VIEWING_SUBJECTS.agent);
    await invoke(confirmViewing, world.ctx, { bookingId });

    const missed = await invoke(recordAttendance, world.ctx, {
      input: { bookingId, attended: false },
    });

    assert.equal(missed.status, 'no-show');
    assert.equal(missed.attended, false);
    assert.equal(world.store.get(world.entitlementId)!.creditsConsumed, 1);
  });

  test('feedback needs a viewing that happened', async () => {
    const { bookingId } = await bookOne();

    world.store.signIn(VIEWING_SUBJECTS.customer);

    await assert.rejects(
      invoke(submitViewingFeedback, world.ctx, {
        input: { bookingId, rating: 5, comment: 'Lovely.' },
      }),
      /only be left once the viewing has been completed/,
    );

    world.store.signIn(VIEWING_SUBJECTS.agent);
    await invoke(confirmViewing, world.ctx, { bookingId });
    await invoke(recordAttendance, world.ctx, { input: { bookingId, attended: true } });

    world.store.signIn(VIEWING_SUBJECTS.customer);
    const feedback = await invoke(submitViewingFeedback, world.ctx, {
      input: { bookingId, rating: 5, comment: 'Lovely.', nextStep: 'offer' },
    });

    assert.equal(feedback.rating, 5);
    assert.equal(feedback.sentiment, 'positive');
    assert.equal(feedback.nextStep, 'offer');
  });

  test('feedback may only be left once', async () => {
    const { bookingId } = await bookOne();

    world.store.signIn(VIEWING_SUBJECTS.agent);
    await invoke(confirmViewing, world.ctx, { bookingId });
    await invoke(recordAttendance, world.ctx, { input: { bookingId, attended: true } });

    world.store.signIn(VIEWING_SUBJECTS.customer);
    await invoke(submitViewingFeedback, world.ctx, { input: { bookingId, rating: 4 } });

    await assert.rejects(
      invoke(submitViewingFeedback, world.ctx, { input: { bookingId, rating: 2 } }),
      /already been left/,
    );
  });
});

/* -------------------------------------------------------------------------- */
/* The agent                                                                    */
/* -------------------------------------------------------------------------- */

describe('the agent', () => {
  test('the agent has a day', async () => {
    world.store.signIn(VIEWING_SUBJECTS.customer);

    const slot = tomorrowSlot(12);

    await invoke(bookViewings, world.ctx, {
      input: {
        propertyIds: [world.propertyId],
        entitlementId: world.entitlementId,
        scheduledFor: slot.start,
        slotEnd: slot.end,
        slot: 'morning',
        requestId: 'request-day-000001',
      },
    });

    world.store.signIn(VIEWING_SUBJECTS.agent);

    const schedule = await invoke(agentSchedule, world.ctx, {
      date: dateKeyOf(slot.start),
    });

    assert.equal(schedule.viewings.length, 1, 'the day holds one viewing');
    assert.equal(schedule.viewings[0]!.property?.title, 'Bungalow in Ntinda');
    assert.ok(schedule.slots.length > 0, 'the working day is broken into slots');
    assert.ok(
      schedule.slots.some((slotEntry) => slotEntry.taken),
      'the booked slot is marked as taken',
    );
  });

  test('the agent sees the viewings assigned to them', async () => {
    world.store.signIn(VIEWING_SUBJECTS.customer);

    const slot = tomorrowSlot(13);

    await invoke(bookViewings, world.ctx, {
      input: {
        propertyIds: [world.propertyId],
        entitlementId: world.entitlementId,
        scheduledFor: slot.start,
        slotEnd: slot.end,
        slot: 'afternoon',
        requestId: 'request-assigned-01',
      },
    });

    world.store.signIn(VIEWING_SUBJECTS.agent);

    const assigned = await invoke(listAgentViewings, world.ctx, {});
    assert.equal(assigned.length, 1);
    assert.equal(assigned[0]!.property?.title, 'Bungalow in Ntinda');
  });

  test('a follow-up task can be raised and closed', async () => {
    world.store.signIn(VIEWING_SUBJECTS.customer);

    const slot = tomorrowSlot(14);

    const booked = await invoke(bookViewings, world.ctx, {
      input: {
        propertyIds: [world.propertyId],
        entitlementId: world.entitlementId,
        scheduledFor: slot.start,
        slotEnd: slot.end,
        slot: 'afternoon',
        requestId: 'request-follow-0001',
      },
    });

    const bookingId = booked.bookings[0]!.id;

    world.store.signIn(VIEWING_SUBJECTS.agent);

    const task = await invoke(addViewingFollowUp, world.ctx, {
      input: { bookingId, note: 'Call the customer about the offer.' },
    });

    assert.equal(task.status, 'pending');

    const closed = await invoke(completeViewingFollowUp, world.ctx, {
      input: { followUpId: task.id, outcome: 'Customer is thinking it over.' },
    });

    assert.equal(closed.status, 'done');
    assert.equal(closed.outcome, 'Customer is thinking it over.');
  });

  test('the agent sets their working hours', async () => {
    world.store.signIn(VIEWING_SUBJECTS.agent);

    const result = await invoke(setViewingAvailability, world.ctx, {
      input: {
        agencyId: world.agencyId,
        weekday: 2,
        startMinute: 8 * 60,
        endMinute: 12 * 60,
        slotMinutes: 30,
      },
    });

    assert.equal(result.ok, true);

    const rows = world.store.all('viewingAvailability');
    assert.equal(rows.length, 1);
    assert.equal(rows[0]!.startMinute, 8 * 60);
    assert.equal(rows[0]!.slotMinutes, 30);
  });

  test('the agent sets where they will meet the customer', async () => {
    world.store.signIn(VIEWING_SUBJECTS.agent);

    const result = await invoke(setViewingMeetingPoint, world.ctx, {
      input: {
        propertyId: world.propertyId,
        label: 'Acacia Road gate',
        instructions: 'Wait by the blue gate.',
        latitude: 0.3477,
        longitude: 32.5826,
      },
    });

    assert.ok(result.id, 'the meeting point was written');

    const meetingPoint = world.store.get(result.id)!;
    assert.equal(meetingPoint.label, 'Acacia Road gate');
  });
});

/* -------------------------------------------------------------------------- */
/* The slots                                                                    */
/* -------------------------------------------------------------------------- */

describe('the slots', () => {
  test('a taken slot is offered as unavailable', async () => {
    world.store.signIn(VIEWING_SUBJECTS.customer);

    const slot = tomorrowSlot(15);

    await invoke(bookViewings, world.ctx, {
      input: {
        propertyIds: [world.propertyId],
        entitlementId: world.entitlementId,
        scheduledFor: slot.start,
        slotEnd: slot.end,
        slot: 'afternoon',
        requestId: 'request-slots-0001',
      },
    });

    const slots = await invoke(listAvailableSlots, world.ctx, {
      propertyId: world.propertyId,
      date: dateKeyOf(slot.start),
    });

    assert.ok(slots.slots.length > 0, 'the day is broken into slots');

    const taken = slots.slots.find((entry) => entry.start === slot.start);
    assert.ok(taken, 'the booked slot is on the list');
    assert.equal(taken!.available, false, 'and it is not available');

    const others = slots.slots.filter((entry) => entry.start !== slot.start);
    assert.ok(
      others.every((entry) => entry.available),
      'the rest of the day is open',
    );
  });

  test('the agent’s own hours decide the shape of the day', async () => {
    world.store.signIn(VIEWING_SUBJECTS.agent);

    const day = Date.now() + 3 * 24 * 60 * 60_000;
    const weekday = weekdayOf(day);

    await invoke(setViewingAvailability, world.ctx, {
      input: {
        agencyId: world.agencyId,
        weekday,
        startMinute: 9 * 60,
        endMinute: 11 * 60,
        slotMinutes: 30,
      },
    });

    const slots = await invoke(listAvailableSlots, world.ctx, {
      propertyId: world.propertyId,
      date: dateKeyOf(day),
    });

    assert.equal(slots.slots.length, 4, 'two hours of half-hour slots');
    assert.ok(slots.slots.every((entry) => entry.available));
  });
});

/* -------------------------------------------------------------------------- */
/* The reminders                                                                */
/* -------------------------------------------------------------------------- */

describe('the reminders', () => {
  test('the sweep is refused without the deployment’s secret', async () => {
    // The sweep writes a notification for every customer it reminds, so it is
    // closed to the public. A stranger who finds the function on the
    // deployment gets nothing.
    await assert.rejects(
      invoke(runViewingReminders, world.ctx, {
        at: Date.now(),
        cronToken: 'not-the-secret',
      }),
      /scheduled job/,
    );
  });

  test('a reminder fires when it is due, and only once', async () => {
    world.store.signIn(VIEWING_SUBJECTS.customer);

    const slot = tomorrowSlot(16);

    const booked = await invoke(bookViewings, world.ctx, {
      input: {
        propertyIds: [world.propertyId],
        entitlementId: world.entitlementId,
        scheduledFor: slot.start,
        slotEnd: slot.end,
        slot: 'afternoon',
        requestId: 'request-remind-0001',
      },
    });

    world.store.signIn(VIEWING_SUBJECTS.agent);
    await invoke(confirmViewing, world.ctx, { bookingId: booked.bookings[0]!.id });

    // Nothing is due yet. The sweep is run at a moment that is always before
    // the earliest reminder — the day-before one — rather than at the wall
    // clock, which would otherwise make this assertion true only until
    // the day-before reminder's time went past.
    const early = await invoke(runViewingReminders, world.ctx, {
      at: slot.start - 25 * 60 * 60_000,
      cronToken: SWEEP_SECRET,
    });
    assert.equal(early.sent, 0, 'nothing has come due');

    // The evening before the viewing.
    const due = await invoke(runViewingReminders, world.ctx, {
      at: slot.start - 23 * 60 * 60_000,
      cronToken: SWEEP_SECRET,
    });
    assert.equal(due.sent, 1, 'the evening-before reminder fired');

    const again = await invoke(runViewingReminders, world.ctx, {
      at: slot.start - 23 * 60 * 60_000,
      cronToken: SWEEP_SECRET,
    });
    assert.equal(again.sent, 0, 'it does not fire twice');

    const notifications = world.store.all('notifications');
    assert.ok(
      notifications.some((note) => note.title === 'Your viewing is tomorrow'),
      'the customer was reminded',
    );
  });

  test('a cancelled viewing is not reminded about', async () => {
    world.store.signIn(VIEWING_SUBJECTS.customer);

    const slot = tomorrowSlot(17);

    const booked = await invoke(bookViewings, world.ctx, {
      input: {
        propertyIds: [world.propertyId],
        entitlementId: world.entitlementId,
        scheduledFor: slot.start,
        slotEnd: slot.end,
        slot: 'afternoon',
        requestId: 'request-remind-0002',
      },
    });

    world.store.signIn(VIEWING_SUBJECTS.agent);
    await invoke(confirmViewing, world.ctx, { bookingId: booked.bookings[0]!.id });

    world.store.signIn(VIEWING_SUBJECTS.customer);
    await invoke(cancelBooking, world.ctx, {
      input: { bookingId: booked.bookings[0]!.id, reason: 'Cancelled.' },
    });

    const due = await invoke(runViewingReminders, world.ctx, {
      at: slot.start - 23 * 60 * 60_000,
      cronToken: SWEEP_SECRET,
    });

    assert.equal(due.sent, 0, 'a cancelled viewing is not worth reminding anyone about');
  });
});

/* -------------------------------------------------------------------------- */
/* Reading                                                                      */
/* -------------------------------------------------------------------------- */

describe('reading', () => {
  test('the customer has a history', async () => {
    world.store.signIn(VIEWING_SUBJECTS.customer);

    const slot = tomorrowSlot(18);

    await invoke(bookViewings, world.ctx, {
      input: {
        propertyIds: [world.propertyId],
        entitlementId: world.entitlementId,
        scheduledFor: slot.start,
        slotEnd: slot.end,
        slot: 'evening',
        requestId: 'request-history-001',
      },
    });

    const history = await invoke(myViewingHistory, world.ctx, {});
    assert.equal(history.length, 1);
    assert.equal(history[0]!.property?.title, 'Bungalow in Ntinda');
    assert.equal(history[0]!.agent?.fullName, 'Grace Nakato');
  });

  test('one viewing carries the property, the agent and the customer', async () => {
    world.store.signIn(VIEWING_SUBJECTS.customer);

    const slot = tomorrowSlot(19);

    const booked = await invoke(bookViewings, world.ctx, {
      input: {
        propertyIds: [world.propertyId],
        entitlementId: world.entitlementId,
        scheduledFor: slot.start,
        slotEnd: slot.end,
        slot: 'evening',
        requestId: 'request-detail-0001',
      },
    });

    const detail = await invoke(getViewingDetail, world.ctx, {
      bookingId: booked.bookings[0]!.id,
    });

    assert.equal(detail.property?.title, 'Bungalow in Ntinda');
    assert.equal(detail.agent?.fullName, 'Grace Nakato');
    assert.equal(detail.customer?.fullName, 'Rita Kato');
  });

  test('another customer cannot read a viewing that is not theirs', async () => {
    world.store.signIn(VIEWING_SUBJECTS.customer);

    const slot = tomorrowSlot(20);

    const booked = await invoke(bookViewings, world.ctx, {
      input: {
        propertyIds: [world.propertyId],
        entitlementId: world.entitlementId,
        scheduledFor: slot.start,
        slotEnd: slot.end,
        slot: 'evening',
        requestId: 'request-private-001',
      },
    });

    world.store.signIn(VIEWING_SUBJECTS.otherCustomer);

    await assert.rejects(
      invoke(getViewingDetail, world.ctx, { bookingId: booked.bookings[0]!.id }),
      /not authorised/,
    );
  });
});
