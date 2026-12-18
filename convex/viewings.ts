import { ConvexError, v } from 'convex/values';

import {
  buildAvailableSlots,
  canTransitionBooking,
  availableCredits,
  generateSlots,
  isBookingLive,
  isEntitlementUsable,
  isPropertyEligible,
  localDateKey,
  localDayStart,
  localWeekday,
  remindersDue,
  slotPeriod,
  VIEWING_REMINDER_OFFSETS,
} from '@webinfo-net/business-logic';
import {
  addViewingFollowUpSchema,
  bookViewingsSchema,
  cancelBookedViewingSchema,
  completeViewingFollowUpSchema,
  moveViewingSchema,
  viewingAttendanceSchema,
  viewingAvailabilitySchema,
  viewingFeedbackSchema,
  viewingMeetingPointSchema,
} from '@webinfo-net/validation';

import { writeAudit } from './lib/audit';
import { getOptionalUser, now, requireAgencyAccess, requireUser } from './lib/auth';
import { consumeCredit, releaseCredit, reserveCredit } from './lib/credits';
import { landlordOfProperty, notifyLandlordOfInterest } from './lib/interests';
import { notify } from './lib/notifications';
import {
  assertAgentIsFree,
  assertStatusTransition,
  availabilityFor,
  DEFAULT_AVAILABILITY,
  loadBookingForActor,
  occupiedSlots,
  presentBooking,
  slotWindow,
  viewingPaymentState,
  type BookingDoc,
} from './lib/viewingBookings';
import { requireCapability } from './lib/subscriptions';
import { mutation, query, asId, type Ctx, type Doc, type Id } from './lib/types';
import { isScheduledRun } from './lib/sweeps';

/**
 * The property viewing module.
 *
 * This is where a viewing is arranged: the customer picks the listings, the
 * pass, the date and the slot; the agent agrees, hosts, and follows up. It
 * sits on top of the viewing-pass credit engine — a booking *reserves* a
 * credit and the credit is only spent when the viewing has actually happened.
 *
 * ## The shape of a booking
 *
 * One appointment may cover several listings. A customer who picks three
 * properties and one slot gets three bookings that share a slot, an agent and
 * a request key, and three credits reserved — one per property, because one
 * credit buys one property viewing.
 *
 * ## The status machine
 *
 * ```
 *   requested ──► confirmed ──► in-progress ──► completed
 *       │             │                             │
 *       │             └──► rescheduled ──► confirmed │
 *       ▼                     │                       ▼
 *   cancelled ◄───────────────┘                   no-show
 * ```
 *
 * The rules live in `@webinfo-net/business-logic`, so the same answer comes
 * out of a mutation and a test.
 */

/** A property document. */
type PropertyDoc = Doc<'properties'>;

/** The availability of one agent on one weekday. */
type AvailabilityDoc = Doc<'viewingAvailability'>;

/* -------------------------------------------------------------------------- */
/* Helpers                                                                      */
/* -------------------------------------------------------------------------- */

/**
 * The bookings a customer holds, with the details a booking list needs.
 */
async function presentBookingWithDetails(ctx: Ctx, booking: BookingDoc) {
  const property = await ctx.db.get(booking.propertyId);
  const agent = booking.agentId ? await ctx.db.get(booking.agentId) : null;
  const feedback = await ctx.db
    .query('viewingFeedback')
    .withIndex('by_booking', (q) => q.eq('bookingId', booking._id))
    .first();

  return {
    ...presentBooking(booking),
    property: property
      ? {
          id: property._id as string,
          title: property.title,
          slug: property.slug,
          district: property.district,
          imageUrl: property.imageUrls[0] ?? null,
        }
      : null,
    agent: agent
      ? {
          id: agent._id as string,
          fullName: agent.fullName,
          phone: agent.phone,
          email: agent.email,
          avatarUrl: agent.avatarUrl ?? null,
        }
      : null,
    feedback: feedback
      ? {
          id: feedback._id as string,
          rating: feedback.rating,
          sentiment: feedback.sentiment,
          comment: feedback.comment ?? null,
          nextStep: feedback.nextStep ?? null,
          createdAt: feedback.createdAt,
        }
      : null,
  };
}

/* -------------------------------------------------------------------------- */
/* Reading                                                                      */
/* -------------------------------------------------------------------------- */

/**
 * The slots a customer may book on a given date.
 *
 * The slots are generated from the agent's working hours and then have the
 * taken ones marked, so the customer sees the shape of the day rather than a
 * shortlist.
 */
export const listAvailableSlots = query({
  args: {
    propertyId: v.id('properties'),
    /** The local date, as `YYYY-MM-DD`. */
    date: v.string(),
    /** A particular agent, when the customer wants one in mind. */
    agentId: v.optional(v.id('users')),
  },
  handler: async (ctx, args) => {
    const property = await ctx.db.get(args.propertyId);
    if (!property) {
      throw new ConvexError({ code: 'not-found', message: 'That property does not exist.' });
    }

    const agentId = args.agentId ?? property.agentId;
    const dateKey = args.date;
    const dayStartMs = localDayStart(dateKey);
    const weekday = localWeekday(dayStartMs);

    const windows = await availabilityFor(ctx, agentId, weekday);

    const templates =
      windows.length > 0
        ? windows
        : ([
            {
              _id: 'default' as unknown as Id<'viewingAvailability'>,
              agencyId: property.agencyId,
              agentId,
              weekday,
              startMinute: DEFAULT_AVAILABILITY.startMinute,
              endMinute: DEFAULT_AVAILABILITY.endMinute,
              slotMinutes: DEFAULT_AVAILABILITY.slotMinutes,
              isActive: true,
              createdAt: 0,
              updatedAt: 0,
            },
          ] as AvailabilityDoc[]);

    const taken = await occupiedSlots(ctx, agentId, dayStartMs, dayStartMs + 24 * 60 * 60_000);

    const slots = templates.flatMap((window) =>
      buildAvailableSlots(
        {
          ...window,
          propertyIds: window.propertyIds?.map((id) => id as string),
        },
        dateKey,
        taken,
      ),
    );

    return {
      date: dateKey,
      agentId: agentId as string,
      agentName: (await ctx.db.get(agentId))?.fullName ?? null,
      // The booking that holds a slot is not published: a customer only needs
      // to know that the slot is gone.
      slots: slots
        .map(({ bookingId: _bookingId, ...slot }) => slot)
        .sort((a, b) => a.start - b.start),
    };
  },
});

/**
 * The listings a customer may book, given the passes they hold.
 *
 * A pass reaches a package of listings, so the list is what the customer's
 * own passes cover — not every listing on the platform.
 */
export const listBookableProperties = query({
  args: {
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const timestamp = now();

    const entitlements = await ctx.db
      .query('passEntitlements')
      .withIndex('by_user', (q) => q.eq('userId', user._id))
      .collect();

    const usable = entitlements.filter(
      (entitlement) =>
        isEntitlementUsable(
          {
            status: entitlement.status,
            expiresAt: entitlement.expiresAt,
            creditsTotal: entitlement.creditsTotal,
            creditsReserved: entitlement.creditsReserved,
            creditsConsumed: entitlement.creditsConsumed,
          },
          timestamp,
        ).allowed,
    );

    const packages: Doc<'viewingPackages'>[] = [];
    for (const entitlement of usable) {
      if (!entitlement.packageId) continue;
      const pkg = await ctx.db.get(entitlement.packageId);
      if (pkg) packages.push(pkg);
    }

    if (packages.length === 0) {
      return [];
    }

    const properties = await ctx.db.query('properties').collect();

    return properties
      .filter((property) =>
        packages.some(
          (pkg) =>
            isPropertyEligible(
              {
                agencyId: pkg.agencyId,
                scope: pkg.scope,
                participatingAgencyIds: pkg.participatingAgencyIds,
                eligiblePropertyIds: pkg.eligiblePropertyIds,
              },
              {
                _id: property._id as string,
                agencyId: property.agencyId as string,
                status: property.status,
                isArchived: property.isArchived,
              },
            ).allowed,
        ),
      )
      .map((property) => ({
        id: property._id as string,
        title: property.title,
        slug: property.slug,
        district: property.district,
        area: property.area,
        agencyId: property.agencyId as string,
        agentId: property.agentId as string,
        rentAmount: property.rentAmount ?? null,
        transactionType: property.transactionType,
        imageUrl: property.imageUrls[0] ?? null,
      }));
  },
});

/**
 * A customer's own viewing history.
 *
 * The history is ordered newest first and carries the property, the agent and
 * any feedback, so a customer looking back at "the viewing I had in March"
 * finds it without a search.
 */
export const myViewingHistory = query({
  args: {
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);

    const bookings = await ctx.db
      .query('viewingBookings')
      .withIndex('by_user', (q) => q.eq('userId', user._id))
      .collect();

    const presented = await Promise.all(
      bookings.map((booking) => presentBookingWithDetails(ctx, booking)),
    );

    return presented.sort((a, b) => b.scheduledFor - a.scheduledFor);
  },
});

/**
 * The viewings an agent has been assigned.
 */
export const listAgentViewings = query({
  args: {
    /** The local date, as `YYYY-MM-DD`. When absent, every assigned viewing. */
    date: v.optional(v.string()),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);

    const bookings = await ctx.db
      .query('viewingBookings')
      .withIndex('by_agent', (q) => q.eq('agentId', user._id))
      .collect();

    const scoped = args.date
      ? bookings.filter((booking) => localDateKey(booking.scheduledFor) === args.date)
      : bookings;

    const presented = await Promise.all(
      scoped.map((booking) => presentBookingWithDetails(ctx, booking)),
    );

    return presented.sort((a, b) => a.scheduledFor - b.scheduledFor);
  },
});

/**
 * One agent's day.
 *
 * The schedule is the agent's working windows, the viewings inside them and
 * the follow-up tasks that are still outstanding — the three things an agent
 * needs in the morning to know where they have to be.
 */
export const agentSchedule = query({
  args: {
    /** The local date, as `YYYY-MM-DD`. */
    date: v.string(),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);

    const dateKey = args.date;
    const dayStartMs = localDayStart(dateKey);
    const dayEndMs = dayStartMs + 24 * 60 * 60_000;

    const bookings = await ctx.db
      .query('viewingBookings')
      .withIndex('by_agent_scheduled', (q) =>
        q.eq('agentId', user._id).gte('scheduledFor', dayStartMs).lt('scheduledFor', dayEndMs),
      )
      .collect();

    const windows = await availabilityFor(ctx, user._id, localWeekday(dayStartMs));
    const workingWindows =
      windows.length > 0
        ? windows
        : ([
            {
              _id: 'default' as unknown as Id<'viewingAvailability'>,
              agencyId: bookings[0]?.agencyId ?? ('default' as unknown as Id<'agencies'>),
              agentId: user._id,
              weekday: localWeekday(dayStartMs),
              startMinute: DEFAULT_AVAILABILITY.startMinute,
              endMinute: DEFAULT_AVAILABILITY.endMinute,
              slotMinutes: DEFAULT_AVAILABILITY.slotMinutes,
              isActive: true,
              createdAt: 0,
              updatedAt: 0,
            },
          ] as AvailabilityDoc[]);

    const followUps = await ctx.db
      .query('viewingFollowUps')
      .withIndex('by_agent_status', (q) => q.eq('agentId', user._id).eq('status', 'pending'))
      .collect();

    const presented = await Promise.all(
      bookings.map((booking) => presentBookingWithDetails(ctx, booking)),
    );

    return {
      date: dateKey,
      windows: workingWindows.map((window) => ({
        startMinute: window.startMinute,
        endMinute: window.endMinute,
        slotMinutes: window.slotMinutes,
      })),
      slots: workingWindows.flatMap((window) =>
        generateSlots(window, dateKey).map((slot) => ({
          start: slot.start,
          end: slot.end,
          label: slot.label,
          period: slot.period,
          taken: bookings.some((booking) => {
            const occupied = slotWindow(booking);
            return (
              ['requested', 'confirmed', 'in-progress', 'rescheduled'].includes(booking.status) &&
              occupied.start < slot.end &&
              occupied.end > slot.start
            );
          }),
        })),
      ),
      viewings: presented.sort((a, b) => a.scheduledFor - b.scheduledFor),
      followUps: followUps.map((task) => ({
        id: task._id as string,
        bookingId: task.bookingId as string,
        note: task.note,
        dueAt: task.dueAt ?? null,
        createdAt: task.createdAt,
      })),
    };
  },
});

/**
 * One viewing, in full.
 *
 * The customer who booked it sees their own viewing; agency staff see the
 * viewings of their agency. The response carries the property, the agent, the
 * customer, the meeting point and any feedback, so the agent's page and the
 * customer's page can be built from one call.
 */
export const getViewingDetail = query({
  args: {
    bookingId: v.id('viewingBookings'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const booking = await loadBookingForActor(ctx, args.bookingId, user, 'customer');

    const property = await ctx.db.get(booking.propertyId);
    const agent = booking.agentId ? await ctx.db.get(booking.agentId) : null;
    const customer = booking.userId ? await ctx.db.get(booking.userId) : null;
    const meetingPoint = await ctx.db
      .query('viewingMeetingPoints')
      .withIndex('by_property', (q) => q.eq('propertyId', booking.propertyId))
      .first();
    const followUps = await ctx.db
      .query('viewingFollowUps')
      .withIndex('by_booking', (q) => q.eq('bookingId', booking._id))
      .collect();
    const feedback = await ctx.db
      .query('viewingFeedback')
      .withIndex('by_booking', (q) => q.eq('bookingId', booking._id))
      .first();

    return {
      ...presentBooking(booking),
      /** Whether the money for this viewing has arrived. */
      paymentState: await viewingPaymentState(ctx, booking),
      feedback: feedback
        ? {
            id: feedback._id as string,
            rating: feedback.rating,
            sentiment: feedback.sentiment,
            comment: feedback.comment ?? null,
            nextStep: feedback.nextStep ?? null,
            createdAt: feedback.createdAt,
          }
        : null,
      property: property
        ? {
            id: property._id as string,
            title: property.title,
            slug: property.slug,
            district: property.district,
            address: property.address,
            imageUrl: property.imageUrls[0] ?? null,
            rentAmount: property.rentAmount ?? null,
          }
        : null,
      agent: agent
        ? {
            id: agent._id as string,
            fullName: agent.fullName,
            phone: agent.phone,
            email: agent.email,
            avatarUrl: agent.avatarUrl ?? null,
          }
        : null,
      customer: customer
        ? {
            id: customer._id as string,
            fullName: customer.fullName,
            phone: customer.phone,
            email: customer.email,
          }
        : null,
      meetingPoint: meetingPoint
        ? {
            id: meetingPoint._id as string,
            label: meetingPoint.label,
            instructions: meetingPoint.instructions ?? null,
            latitude: meetingPoint.latitude,
            longitude: meetingPoint.longitude,
          }
        : null,
      followUps: followUps.map((task) => ({
        id: task._id as string,
        note: task.note,
        outcome: task.outcome ?? null,
        status: task.status,
        dueAt: task.dueAt ?? null,
        createdAt: task.createdAt,
      })),
    };
  },
});

/**
 * The feedback customers have left for a listing.
 */
export const listViewingFeedback = query({
  args: {
    propertyId: v.optional(v.id('properties')),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);

    const rows = args.propertyId
      ? await ctx.db
          .query('viewingFeedback')
          .withIndex('by_property', (q) => q.eq('propertyId', args.propertyId!))
          .collect()
      : await ctx.db.query('viewingFeedback').collect();

    const visible = [];
    for (const row of rows) {
      const canSee = await requireAgencyAccess(ctx, user, row.agencyId, 'viewing:manage').then(
        () => true,
        () => false,
      );
      if (!canSee) continue;
      visible.push({
        id: row._id as string,
        bookingId: row.bookingId as string,
        propertyId: row.propertyId as string,
        rating: row.rating,
        sentiment: row.sentiment,
        comment: row.comment ?? null,
        nextStep: row.nextStep ?? null,
        createdAt: row.createdAt,
      });
    }

    return visible.sort((a, b) => b.createdAt - a.createdAt);
  },
});

/* -------------------------------------------------------------------------- */
/* Booking                                                                      */
/* -------------------------------------------------------------------------- */

/**
 * Book a viewing for one or more properties.
 *
 * The request is idempotent: two submissions carrying the same `requestId`
 * are the same booking, not two. That is what stops a double-click, or a
 * retry over a flaky connection, from taking two sets of credits for one
 * viewing.
 *
 * One credit is reserved per property, because one credit buys one property
 * viewing.
 */
export const bookViewings = mutation({
  args: {
    input: v.any(),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const input = bookViewingsSchema.parse(args.input);

    // The same request key means the same booking. One appointment may cover
    // several properties, so each booking carries the key with its own
    // listing on the end, and all of them are found again together.
    const existing = (
      await Promise.all(
        input.propertyIds.map((propertyId) =>
          ctx.db
            .query('viewingBookings')
            .withIndex('by_request', (q) => q.eq('requestId', `${input.requestId}:${propertyId}`))
            .first(),
        ),
      )
    ).filter((booking): booking is BookingDoc => Boolean(booking));

    if (existing.length > 0) {
      if (existing.some((booking) => booking.userId !== user._id)) {
        throw new ConvexError({
          code: 'forbidden',
          message: 'That booking key belongs to another account.',
        });
      }

      return {
        bookings: existing.map((booking) => presentBooking(booking)),
        agentId: (existing[0]!.agentId ?? '') as string,
      };
    }

    const entitlement = await ctx.db.get(input.entitlementId as Id<'passEntitlements'>);
    if (!entitlement) {
      throw new ConvexError({
        code: 'not-found',
        message: 'That viewing pass does not exist.',
      });
    }

    if (entitlement.userId !== user._id) {
      throw new ConvexError({
        code: 'forbidden',
        message: 'That pass belongs to another account.',
      });
    }

    const timestamp = now();

    // An expired pass cannot be used for a new booking. The check reads the
    // clock, so it holds whatever the stored status says.
    const usable = isEntitlementUsable(
      {
        status: entitlement.status,
        expiresAt: entitlement.expiresAt,
        creditsTotal: entitlement.creditsTotal,
        creditsReserved: entitlement.creditsReserved,
        creditsConsumed: entitlement.creditsConsumed,
      },
      timestamp,
    );

    if (!usable.allowed) {
      throw new ConvexError({
        code: 'pass-unusable',
        message:
          usable.reason === 'pass-expired'
            ? 'That pass has expired, so it cannot be used for a new booking.'
            : usable.reason === 'no-credits'
              ? 'That pass does not have enough viewing credits left.'
              : 'That pass cannot be used for a new booking.',
      });
    }

    // One credit per property.
    if (
      entitlement.creditsTotal - entitlement.creditsReserved - entitlement.creditsConsumed <
      input.propertyIds.length
    ) {
      throw new ConvexError({
        code: 'insufficient-credits',
        message: `That pass has ${entitlement.creditsTotal - entitlement.creditsReserved - entitlement.creditsConsumed} credit(s) left, but ${input.propertyIds.length} are needed.`,
      });
    }

    // The package decides which listings the pass reaches.
    const pkg = entitlement.packageId ? await ctx.db.get(entitlement.packageId) : null;

    const properties: PropertyDoc[] = [];
    for (const propertyId of input.propertyIds) {
      const property = await ctx.db.get(propertyId as Id<'properties'>);
      if (!property) {
        throw new ConvexError({
          code: 'not-found',
          message: 'That property does not exist.',
        });
      }

      if (pkg) {
        const eligible = isPropertyEligible(
          {
            agencyId: pkg.agencyId,
            scope: pkg.scope,
            participatingAgencyIds: pkg.participatingAgencyIds,
            eligiblePropertyIds: pkg.eligiblePropertyIds,
          },
          {
            _id: property._id as string,
            agencyId: property.agencyId as string,
            status: property.status,
            isArchived: property.isArchived,
          },
        );

        if (!eligible.allowed) {
          throw new ConvexError({
            code: 'not-eligible',
            message:
              eligible.reason === 'outside-scope'
                ? 'That property is outside the agencies your pass covers.'
                : eligible.reason === 'property-not-eligible'
                  ? 'That property is not included in your pass.'
                  : 'That property is not available to view right now.',
          });
        }
      }

      properties.push(property);
    }

    // One appointment is hosted by one agent, so the listings must agree on
    // who is showing them.
    const agentIds = new Set(properties.map((property) => property.agentId as string));
    if (agentIds.size > 1) {
      throw new ConvexError({
        code: 'mixed-agents',
        message: 'Those properties are shown by different agents. Book them separately.',
      });
    }

    const agentId = (input.agentId ?? properties[0]!.agentId) as Id<'users'>;

    // The agent must be free for the whole slot.
    await assertAgentIsFree(ctx, agentId, input.scheduledFor, input.slotEnd);

    // The booking is written first so that the ledger entry that reserves the
    // credits can point at them. If the credits cannot be reserved the whole
    // mutation is abandoned and no booking exists.
    const bookingIds: Id<'viewingBookings'>[] = [];
    for (const property of properties) {
      const bookingId = await ctx.db.insert('viewingBookings', {
        agencyId: property.agencyId,
        propertyId: property._id,
        entitlementId: entitlement._id,
        creditState: 'reserved',
        agentId,
        userId: user._id,
        guestName: user.fullName,
        guestPhone: user.phone ?? '',
        guestEmail: user.email,
        scheduledFor: input.scheduledFor,
        slotStart: input.scheduledFor,
        slotEnd: input.slotEnd,
        slot: input.slot,
        status: 'requested',
        notes: input.notes,
        requestId: `${input.requestId}:${property._id}`,
        reservedAt: timestamp,
        createdAt: timestamp,
        updatedAt: timestamp,
      });
      bookingIds.push(bookingId);
    }

    await reserveCredit(ctx, {
      entitlement,
      amount: properties.length,
      performedByUserId: user._id,
      bookingId: bookingIds[0],
      reference: input.requestId,
    });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: properties[0]!.agencyId,
      action: 'viewing.book',
      entityType: 'viewingBooking',
      entityId: bookingIds[0]!,
      metadata: {
        entitlementId: entitlement._id,
        propertyIds: properties.map((property) => property._id),
        scheduledFor: input.scheduledFor,
        slotEnd: input.slotEnd,
      },
    });

    await notify(ctx, {
      userId: agentId,
      agencyId: properties[0]!.agencyId,
      type: 'viewing',
      title:
        properties.length === 1
          ? 'New viewing requested'
          : `New viewing requested for ${properties.length} properties`,
      body: `${user.fullName} asked to view ${
        properties.length === 1 ? `"${properties[0]!.title}"` : `${properties.length} properties`
      }.`,
      href: `/dashboard/viewings/${bookingIds[0]}`,
    });

    const bookings = await Promise.all(bookingIds.map((id) => ctx.db.get(id)));

    return {
      bookings: bookings.map((booking) => presentBooking(booking!)),
      agentId: agentId as string,
    };
  },
});

/* -------------------------------------------------------------------------- */
/* The lifecycle                                                                */
/* -------------------------------------------------------------------------- */

/**
 * An agent agrees to a requested viewing.
 *
 * Confirming is the moment the address is released: a customer who holds a
 * confirmed viewing may be given the exact location of the listing and the
 * directions to it, and nobody else ever may.
 */
export const confirmViewing = mutation({
  args: {
    bookingId: v.id('viewingBookings'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const booking = await loadBookingForActor(ctx, args.bookingId, user, 'staff');

    assertStatusTransition(booking, 'confirmed');

    // A paid viewing is confirmed by the money, not by the agency. Confirming
    // one whose payment has not arrived would hand the exact address — and
    // the route to it — to a customer who has not paid for it.
    const paymentState = await viewingPaymentState(ctx, booking);

    if (paymentState === 'unpaid') {
      throw new ConvexError({
        code: 'payment-pending',
        message:
          'This viewing has not been paid for yet, so it cannot be confirmed. It will be confirmed as soon as the payment arrives.',
      });
    }

    const timestamp = now();

    await ctx.db.patch(booking._id, {
      status: 'confirmed',
      agentConfirmedAt: timestamp,
      confirmedAt: booking.confirmedAt ?? timestamp,
      agentId: booking.agentId ?? user._id,
      updatedAt: timestamp,
    });

    // The reminders are queued now, so that the customer is told the evening
    // before and again on the morning of the viewing.
    if (booking.userId) {
      for (const [kind, offset] of Object.entries(VIEWING_REMINDER_OFFSETS) as Array<
        [keyof typeof VIEWING_REMINDER_OFFSETS, number]
      >) {
        await ctx.db.insert('viewingReminders', {
          agencyId: booking.agencyId,
          bookingId: booking._id,
          userId: booking.userId,
          kind,
          scheduledFor: booking.scheduledFor - offset,
          createdAt: timestamp,
        });
      }

      await notify(ctx, {
        userId: booking.userId,
        agencyId: booking.agencyId,
        type: 'viewing',
        title: 'Your viewing is confirmed',
        body: 'Your viewing has been confirmed. The address and directions are now available.',
        href: `/viewings/${booking._id}`,
      });
    }

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: booking.agencyId,
      action: 'viewing.confirm',
      entityType: 'viewingBooking',
      entityId: booking._id,
      metadata: { status: 'confirmed' },
    });

    const updated = await ctx.db.get(booking._id);

    return presentBooking(updated!);
  },
});

/**
 * A customer acknowledges a confirmed appointment.
 *
 * The agent has already agreed; this is the customer saying they will be
 * there. It is recorded separately from the agent's confirmation, because the
 * two mean different things to the agency.
 */
export const acknowledgeViewing = mutation({
  args: {
    bookingId: v.id('viewingBookings'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const booking = await loadBookingForActor(ctx, args.bookingId, user, 'customer');

    if (booking.status !== 'confirmed') {
      throw new ConvexError({
        code: 'conflict',
        message:
          booking.status === 'rescheduled'
            ? 'That viewing has been moved and is waiting to be agreed again.'
            : 'That viewing is not confirmed yet.',
      });
    }

    const timestamp = now();

    await ctx.db.patch(booking._id, {
      confirmedAt: timestamp,
      updatedAt: timestamp,
    });

    if (booking.agentId) {
      await notify(ctx, {
        userId: booking.agentId,
        agencyId: booking.agencyId,
        type: 'viewing',
        title: 'Viewing acknowledged',
        body: `${user.fullName} confirmed they will attend the viewing.`,
        href: `/dashboard/viewings/${booking._id}`,
      });
    }

    const updated = await ctx.db.get(booking._id);

    return presentBooking(updated!);
  },
});

/**
 * The viewing is under way.
 */
export const startViewing = mutation({
  args: {
    bookingId: v.id('viewingBookings'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const booking = await loadBookingForActor(ctx, args.bookingId, user, 'staff');

    assertStatusTransition(booking, 'in-progress');

    const timestamp = now();

    await ctx.db.patch(booking._id, {
      status: 'in-progress',
      startedAt: timestamp,
      updatedAt: timestamp,
    });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: booking.agencyId,
      action: 'viewing.start',
      entityType: 'viewingBooking',
      entityId: booking._id,
      metadata: { status: 'in-progress' },
    });

    const updated = await ctx.db.get(booking._id);

    return presentBooking(updated!);
  },
});

/**
 * Record whether the customer turned up.
 *
 * The reserved credit is consumed here — this is the moment it is spent. The
 * customer attended, or booked the slot and did not turn up; either way the
 * agency gave up the slot, and the credit is not returned.
 */
export const recordAttendance = mutation({
  args: {
    input: v.any(),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const input = viewingAttendanceSchema.parse(args.input);

    const booking = await loadBookingForActor(
      ctx,
      asId<'viewingBookings'>(input.bookingId),
      user,
      'staff',
    );

    const outcome = input.attended ? 'completed' : 'no-show';
    assertStatusTransition(booking, outcome);

    if (booking.creditState !== 'reserved') {
      throw new ConvexError({
        code: 'conflict',
        message:
          booking.creditState === 'consumed'
            ? 'That viewing has already been completed.'
            : 'That booking is not holding a credit.',
      });
    }

    if (!booking.entitlementId) {
      throw new ConvexError({
        code: 'conflict',
        message: 'That booking was not paid for with a credit.',
      });
    }

    const entitlement = await ctx.db.get(booking.entitlementId);
    if (!entitlement) {
      throw new ConvexError({
        code: 'not-found',
        message: 'The pass for that booking no longer exists.',
      });
    }

    const timestamp = now();

    await consumeCredit(ctx, {
      entitlement,
      amount: 1,
      performedByUserId: user._id,
      bookingId: booking._id,
    });

    await ctx.db.patch(booking._id, {
      status: outcome,
      creditState: 'consumed',
      completedAt: timestamp,
      attendanceRecordedAt: timestamp,
      attended: input.attended,
      notes: input.note ?? booking.notes,
      updatedAt: timestamp,
    });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: booking.agencyId,
      action: 'viewing.attendance',
      entityType: 'viewingBooking',
      entityId: booking._id,
      metadata: { outcome, attended: input.attended },
    });

    if (booking.userId) {
      await notify(ctx, {
        userId: booking.userId,
        agencyId: booking.agencyId,
        type: 'viewing',
        title: input.attended ? 'Viewing completed' : 'Viewing marked as missed',
        body: input.attended
          ? 'Your viewing has been marked as completed. We would love to hear what you thought.'
          : 'Your viewing was marked as missed. You can reschedule it from your viewings.',
        href: `/viewings/${booking._id}`,
      });
    }

    const updated = await ctx.db.get(booking._id);

    return presentBooking(updated!);
  },
});

/**
 * Move a booked viewing to another time.
 *
 * The credit never leaves the reserved bucket: the customer still has it, it
 * is still spoken for, and it will be consumed when the viewing happens at
 * the new time. The booking moves to `rescheduled`, which waits for an agent
 * to agree the new slot before the customer is told to set off.
 */
export const moveViewing = mutation({
  args: {
    input: v.any(),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const input = moveViewingSchema.parse(args.input);

    const booking = await loadBookingForActor(
      ctx,
      asId<'viewingBookings'>(input.bookingId),
      user,
      'customer',
    );

    if (booking.creditState === 'consumed') {
      throw new ConvexError({
        code: 'conflict',
        message: 'That viewing has already happened, so it cannot be moved.',
      });
    }

    if (booking.status === 'cancelled') {
      throw new ConvexError({
        code: 'conflict',
        message: 'That viewing has been cancelled.',
      });
    }

    assertStatusTransition(booking, 'rescheduled');

    if (booking.agentId) {
      await assertAgentIsFree(ctx, booking.agentId, input.scheduledFor, input.slotEnd, booking._id);
    }

    const timestamp = now();

    await ctx.db.patch(booking._id, {
      status: 'rescheduled',
      scheduledFor: input.scheduledFor,
      slotStart: input.scheduledFor,
      slotEnd: input.slotEnd,
      slot: input.slot,
      ...(booking.paymentId ? { accessExpiresAt: input.slotEnd } : {}),
      previousScheduledFor: booking.scheduledFor,
      rescheduledAt: timestamp,
      notes: input.notes ?? booking.notes,
      updatedAt: timestamp,
    });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: booking.agencyId,
      action: 'viewing.reschedule',
      entityType: 'viewingBooking',
      entityId: booking._id,
      metadata: {
        from: { scheduledFor: booking.scheduledFor, slot: booking.slot },
        to: { scheduledFor: input.scheduledFor, slot: input.slot },
        reason: input.reason,
      },
    });

    if (booking.agentId) {
      await notify(ctx, {
        userId: booking.agentId,
        agencyId: booking.agencyId,
        type: 'viewing',
        title: 'Viewing needs to be re-agreed',
        body: `${user.fullName} asked to move a viewing to a new time.`,
        href: `/dashboard/viewings/${booking._id}`,
      });
    }

    const updated = await ctx.db.get(booking._id);

    return presentBooking(updated!);
  },
});

/**
 * Cancel a booked viewing.
 *
 * A cancelled booking gives its credit back: the credit was reserved, never
 * spent, and the customer did not get to see the property. The ledger records
 * the release, so the wallet shows the credit as available again.
 */
export const cancelBooking = mutation({
  args: {
    input: v.any(),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const input = cancelBookedViewingSchema.parse(args.input);

    const booking = await loadBookingForActor(
      ctx,
      asId<'viewingBookings'>(input.bookingId),
      user,
      'customer',
    );

    if (booking.status === 'cancelled') {
      throw new ConvexError({
        code: 'conflict',
        message: 'That booking has already been cancelled.',
      });
    }

    if (booking.creditState === 'consumed') {
      throw new ConvexError({
        code: 'conflict',
        message: 'That viewing has already happened, so it cannot be cancelled.',
      });
    }

    assertStatusTransition(booking, 'cancelled');

    const timestamp = now();

    if (booking.creditState === 'reserved' && booking.entitlementId) {
      const entitlement = await ctx.db.get(booking.entitlementId);
      if (entitlement) {
        await releaseCredit(ctx, {
          entitlement,
          amount: 1,
          performedByUserId: user._id,
          bookingId: booking._id,
          reference: input.reason,
        });
      }
    }

    await ctx.db.patch(booking._id, {
      status: 'cancelled',
      creditState: booking.creditState === 'reserved' ? 'released' : booking.creditState,
      cancelledAt: timestamp,
      cancellationReason: input.reason,
      updatedAt: timestamp,
    });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: booking.agencyId,
      action: 'viewing.cancel',
      entityType: 'viewingBooking',
      entityId: booking._id,
      metadata: { reason: input.reason },
    });

    if (booking.agentId) {
      await notify(ctx, {
        userId: booking.agentId,
        agencyId: booking.agencyId,
        type: 'viewing',
        title: 'Viewing cancelled',
        body: `${user.fullName} cancelled a viewing.`,
        href: `/dashboard/viewings/${booking._id}`,
      });
    }

    const updated = await ctx.db.get(booking._id);

    return presentBooking(updated!);
  },
});

/* -------------------------------------------------------------------------- */
/* Feedback and follow-up                                                       */
/* -------------------------------------------------------------------------- */

/**
 * What a customer said after a viewing.
 *
 * Feedback is only accepted for a viewing that actually happened, and only
 * from the customer who booked it — so a rating always has a viewing behind
 * it, and it always belongs to the person who was there.
 */
export const submitViewingFeedback = mutation({
  args: {
    input: v.any(),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const input = viewingFeedbackSchema.parse(args.input);

    const booking = await loadBookingForActor(
      ctx,
      asId<'viewingBookings'>(input.bookingId),
      user,
      'customer',
    );

    if (booking.userId !== user._id) {
      throw new ConvexError({
        code: 'forbidden',
        message: 'Only the customer who booked a viewing may leave feedback on it.',
      });
    }

    if (booking.status !== 'completed') {
      throw new ConvexError({
        code: 'conflict',
        message: 'Feedback can only be left once the viewing has been completed.',
      });
    }

    const existing = await ctx.db
      .query('viewingFeedback')
      .withIndex('by_booking', (q) => q.eq('bookingId', booking._id))
      .first();

    if (existing) {
      throw new ConvexError({
        code: 'conflict',
        message: 'Feedback has already been left for this viewing.',
      });
    }

    const sentiment = input.rating >= 4 ? 'positive' : input.rating <= 2 ? 'negative' : 'neutral';

    const feedbackId = await ctx.db.insert('viewingFeedback', {
      agencyId: booking.agencyId,
      bookingId: booking._id,
      propertyId: booking.propertyId,
      agentId: booking.agentId,
      userId: user._id,
      rating: input.rating,
      sentiment,
      comment: input.comment,
      nextStep: input.nextStep,
      createdAt: now(),
    });

    if (booking.agentId) {
      await notify(ctx, {
        userId: booking.agentId,
        agencyId: booking.agencyId,
        type: 'viewing',
        title: 'New viewing feedback',
        body: `${user.fullName} rated the viewing ${input.rating} out of 5.`,
        href: `/dashboard/viewings/${booking._id}`,
      });
    }

    const feedback = await ctx.db.get(feedbackId);

    return {
      id: feedback!._id as string,
      rating: feedback!.rating,
      sentiment: feedback!.sentiment,
      comment: feedback!.comment ?? null,
      nextStep: feedback!.nextStep ?? null,
      createdAt: feedback!.createdAt,
    };
  },
});

/**
 * A task an agent owns after a viewing.
 */
export const addViewingFollowUp = mutation({
  args: {
    input: v.any(),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const input = addViewingFollowUpSchema.parse(args.input);

    const booking = await loadBookingForActor(
      ctx,
      asId<'viewingBookings'>(input.bookingId),
      user,
      'staff',
    );

    const timestamp = now();

    const followUpId = await ctx.db.insert('viewingFollowUps', {
      agencyId: booking.agencyId,
      bookingId: booking._id,
      agentId: booking.agentId ?? user._id,
      note: input.note,
      status: 'pending',
      dueAt: input.dueAt,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    const followUp = await ctx.db.get(followUpId);

    return {
      id: followUp!._id as string,
      bookingId: followUp!.bookingId as string,
      note: followUp!.note,
      status: followUp!.status,
      dueAt: followUp!.dueAt ?? null,
      createdAt: followUp!.createdAt,
    };
  },
});

/**
 * Close a follow-up task.
 */
export const completeViewingFollowUp = mutation({
  args: {
    input: v.any(),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const input = completeViewingFollowUpSchema.parse(args.input);

    const followUp = await ctx.db.get(asId<'viewingFollowUps'>(input.followUpId));
    if (!followUp) {
      throw new ConvexError({
        code: 'not-found',
        message: 'That follow-up does not exist.',
      });
    }

    await requireAgencyAccess(ctx, user, followUp.agencyId, 'viewing:manage');

    if (followUp.status === 'done') {
      throw new ConvexError({
        code: 'conflict',
        message: 'That follow-up is already closed.',
      });
    }

    const timestamp = now();

    await ctx.db.patch(followUp._id, {
      status: 'done',
      outcome: input.outcome,
      updatedAt: timestamp,
    });

    const updated = await ctx.db.get(followUp._id);

    return {
      id: updated!._id as string,
      bookingId: updated!.bookingId as string,
      note: updated!.note,
      outcome: updated!.outcome ?? null,
      status: updated!.status,
      dueAt: updated!.dueAt ?? null,
      createdAt: updated!.createdAt,
    };
  },
});

/* -------------------------------------------------------------------------- */
/* Agent setup                                                                 */
/* -------------------------------------------------------------------------- */

/**
 * Set the hours an agent offers viewings.
 */
export const setViewingAvailability = mutation({
  args: {
    input: v.any(),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const input = viewingAvailabilitySchema.parse(args.input);

    const access = await requireAgencyAccess(
      ctx,
      user,
      input.agencyId as Id<'agencies'>,
      'viewing:manage',
    );

    // Setting the hours an agent offers viewings is the management side of
    // the viewing function, and the plan says whether the agency has it.
    await requireCapability(
      ctx,
      input.agencyId as Id<'agencies'>,
      'viewing-management',
      'Viewing management',
    );

    const timestamp = now();

    const existing = await ctx.db
      .query('viewingAvailability')
      .withIndex('by_agent_weekday', (q) => q.eq('agentId', user._id).eq('weekday', input.weekday))
      .collect();

    const covered = existing.filter((row) => row.isActive);

    if (covered.length > 0) {
      await ctx.db.patch(covered[0]!._id, {
        startMinute: input.startMinute,
        endMinute: input.endMinute,
        slotMinutes: input.slotMinutes,
        propertyIds: input.propertyIds as Id<'properties'>[] | undefined,
        updatedAt: timestamp,
      });
    } else {
      await ctx.db.insert('viewingAvailability', {
        agencyId: input.agencyId as Id<'agencies'>,
        agentId: user._id,
        weekday: input.weekday,
        startMinute: input.startMinute,
        endMinute: input.endMinute,
        slotMinutes: input.slotMinutes,
        propertyIds: input.propertyIds as Id<'properties'>[] | undefined,
        isActive: true,
        createdAt: timestamp,
        updatedAt: timestamp,
      });
    }

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: input.agencyId as Id<'agencies'>,
      action: 'viewing.availability',
      entityType: 'viewingAvailability',
      entityId: user._id,
      metadata: { weekday: input.weekday, agencyRole: access.membership?.agencyRole ?? null },
    });

    return { ok: true };
  },
});

/**
 * Set where an agent meets customers for a viewing.
 *
 * The meeting point is what a customer is given when they are not cleared for
 * the exact address of the listing.
 */
export const setViewingMeetingPoint = mutation({
  args: {
    input: v.any(),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const input = viewingMeetingPointSchema.parse(args.input);

    const property = await ctx.db.get(input.propertyId as Id<'properties'>);
    if (!property) {
      throw new ConvexError({
        code: 'not-found',
        message: 'That property does not exist.',
      });
    }

    await requireAgencyAccess(ctx, user, property.agencyId, 'viewing:manage');

    // A meeting point is part of running the viewing function, so it needs
    // the same capability the hours do.
    await requireCapability(ctx, property.agencyId, 'viewing-management', 'Viewing management');

    const timestamp = now();

    const existing = await ctx.db
      .query('viewingMeetingPoints')
      .withIndex('by_property', (q) => q.eq('propertyId', property._id))
      .first();

    if (existing) {
      await ctx.db.patch(existing._id, {
        label: input.label,
        instructions: input.instructions,
        latitude: input.latitude,
        longitude: input.longitude,
        agentId: user._id,
        updatedAt: timestamp,
      });
      const updated = await ctx.db.get(existing._id);
      return { id: updated!._id as string, updated: false };
    }

    const meetingPointId = await ctx.db.insert('viewingMeetingPoints', {
      agencyId: property.agencyId,
      propertyId: property._id,
      agentId: user._id,
      label: input.label,
      instructions: input.instructions,
      latitude: input.latitude,
      longitude: input.longitude,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    return { id: meetingPointId as string, updated: false };
  },
});

/* -------------------------------------------------------------------------- */
/* Reminders                                                                    */
/* -------------------------------------------------------------------------- */

/**
 * Fire the reminders that are due.
 *
 * This is the automated half of the booking lifecycle: it looks for the
 * reminders whose time has come and writes a notification for each. It is
 * safe to run as often as one likes — a reminder that has already fired is
 * not fired twice.
 *
 * It writes to the database, so it is closed to the public. The scheduled
 * job is the only caller, and it proves itself with the deployment's
 * `SWEEP_SECRET`.
 */
export const runViewingReminders = mutation({
  args: {
    /** The moment to run the sweep for. Defaults to now. */
    at: v.optional(v.number()),
    /**
     * Must match the `SWEEP_SECRET` environment variable on the deployment.
     */
    cronToken: v.string(),
  },
  handler: async (ctx, args) => {
    if (!isScheduledRun(args.cronToken)) {
      throw new ConvexError({
        code: 'unauthenticated',
        message: 'This sweep is run by the scheduled job, which holds the deployment secret.',
      });
    }

    const timestamp = args.at ?? now();

    const due = await ctx.db
      .query('viewingReminders')
      .withIndex('by_due', (q) => q.eq('sentAt', undefined).lte('scheduledFor', timestamp))
      .collect();

    let sent = 0;

    for (const reminder of due) {
      const booking = await ctx.db.get(reminder.bookingId);
      if (!booking) continue;

      // A viewing that was cancelled or moved does not need reminding.
      if (!isBookingLive(booking.status)) {
        await ctx.db.patch(reminder._id, { sentAt: timestamp });
        continue;
      }

      await notify(ctx, {
        userId: reminder.userId,
        agencyId: reminder.agencyId,
        type: 'viewing',
        title:
          reminder.kind === 'one-hour'
            ? 'Your viewing starts in an hour'
            : 'Your viewing is tomorrow',
        body:
          reminder.kind === 'one-hour'
            ? 'Your viewing starts in an hour. Open the viewing for the address and directions.'
            : 'Your viewing is tomorrow. Open the viewing for the address and directions.',
        href: `/viewings/${reminder.bookingId}`,
      });

      await ctx.db.patch(reminder._id, { sentAt: timestamp });
      sent += 1;
    }

    return { sent, considered: due.length };
  },
});

/**
 * The reminders that are due for a customer, without sending them.
 *
 * Used by the customer's own viewings page to show what is coming.
 *
 * The query is published, so anybody may call it — but the answer belongs to
 * somebody. A reminder names the booking, the account and the moment of the
 * viewing, so a customer is shown their own reminders and no others. The
 * platform's own staff are shown the whole list, because that is the list the
 * reminder sweep works through and they are the people who administer it.
 */
export const listDueReminders = query({
  args: {
    at: v.optional(v.number()),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const timestamp = args.at ?? now();

    const bookings = await ctx.db.query('viewingBookings').collect();
    const sent = await ctx.db.query('viewingReminders').collect();
    const sentKeys = new Set(sent.map((reminder) => `${reminder.bookingId}:${reminder.kind}`));

    const due = remindersDue(
      bookings.map((booking) => ({
        bookingId: booking._id as string,
        userId: booking.userId as string | undefined,
        status: booking.status,
        slotStart: booking.slotStart ?? booking.scheduledFor,
      })),
      timestamp,
      sentKeys,
    );

    if (user.role.startsWith('platform-')) return due;

    return due.filter((reminder) => reminder.userId === user._id);
  },
});

/**
 * The slot a booking occupies, as a plain object.
 *
 * Exposed so that the map and the schedule agree on what a booking occupies.
 */
export const describeSlot = query({
  args: {
    bookingId: v.id('viewingBookings'),
  },
  handler: async (ctx, args) => {
    const booking = await ctx.db.get(args.bookingId);
    if (!booking) {
      throw new ConvexError({ code: 'not-found', message: 'That booking does not exist.' });
    }

    const window = slotWindow(booking);

    return {
      start: window.start,
      end: window.end,
      label: `${slotPeriod(window.start)}`,
      status: booking.status,
      canMove: canTransitionBooking(booking.status, 'rescheduled'),
    };
  },
});

/**
 * Customer decision after visiting a property ("Ready to Pay" vs "View Another Property").
 *
 * When the customer is ready to pay:
 *  1. Both the hosting agent and the property's landlord are notified.
 *  2. A transaction & scheduled final-payment record are prepared if the
 *     customer has a signed-in account, so Step 11 checkout starts right away.
 *
 * When the customer chooses to view another property:
 *  - Remaining active viewing pass credits are returned so they can pick
 *    another listing without paying another viewing fee when covered.
 */
export const submitPostViewingDecision = mutation({
  args: {
    bookingId: v.id('viewingBookings'),
    accessCode: v.optional(v.string()),
    decision: v.union(v.literal('ready-to-pay'), v.literal('view-another')),
    notes: v.optional(v.string()),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const viewer = await getOptionalUser(ctx, args.token);
    const booking = await ctx.db.get(args.bookingId);

    if (!booking) {
      throw new ConvexError({ code: 'not-found', message: 'That viewing booking does not exist.' });
    }

    const ownsByUser = Boolean(viewer && booking.userId === viewer._id);
    const matchesAccessCode = Boolean(
      args.accessCode &&
      booking.accessCode &&
      booking.accessCode.toUpperCase() === args.accessCode.trim().toUpperCase(),
    );

    if (!ownsByUser && !matchesAccessCode) {
      if (!viewer) {
        throw new ConvexError({
          code: 'unauthorized',
          message: 'Sign in or provide your viewing reference code to continue.',
        });
      }
      await requireAgencyAccess(ctx, viewer, booking.agencyId, 'viewing:manage');
    }

    if (
      booking.status !== 'completed' &&
      booking.status !== 'confirmed' &&
      booking.status !== 'in-progress'
    ) {
      throw new ConvexError({
        code: 'conflict',
        message: 'Confirm and complete your viewing before submitting your decision.',
      });
    }

    const property = await ctx.db.get(booking.propertyId);
    if (!property) {
      throw new ConvexError({ code: 'not-found', message: 'That property no longer exists.' });
    }

    const timestamp = now();
    const customerName = viewer?.fullName ?? booking.guestName;
    const customerPhone = viewer?.phone ?? booking.guestPhone;
    const customerEmail = viewer?.email ?? booking.guestEmail;

    // Advance booking to completed cleanly when the customer confirms after visiting.
    if (booking.status === 'confirmed' || booking.status === 'in-progress') {
      await ctx.db.patch(booking._id, {
        status: 'completed',
        attended: true,
        attendanceRecordedAt: booking.attendanceRecordedAt ?? timestamp,
        completedAt: booking.completedAt ?? timestamp,
        updatedAt: timestamp,
      });
    }

    const existingFeedback = await ctx.db
      .query('viewingFeedback')
      .withIndex('by_booking', (q) => q.eq('bookingId', booking._id))
      .first();

    const mappedNextStep = args.decision === 'ready-to-pay' ? 'offer' : 'more-info';

    if (existingFeedback) {
      await ctx.db.patch(existingFeedback._id, {
        nextStep: mappedNextStep,
        ...(args.notes ? { comment: args.notes } : {}),
      });
    } else {
      await ctx.db.insert('viewingFeedback', {
        agencyId: booking.agencyId,
        bookingId: booking._id,
        propertyId: booking.propertyId,
        agentId: booking.agentId,
        userId: viewer?._id ?? booking.userId,
        rating: args.decision === 'ready-to-pay' ? 5 : 4,
        sentiment: 'positive',
        comment: args.notes,
        nextStep: mappedNextStep,
        createdAt: timestamp,
      });
    }

    // Count usable viewing pass credits when checking "View Another Property".
    let creditsRemaining = 0;
    const targetUserId = viewer?._id ?? booking.userId;
    if (targetUserId) {
      const entitlements = await ctx.db
        .query('passEntitlements')
        .withIndex('by_user', (q) => q.eq('userId', targetUserId))
        .collect();

      for (const entitlement of entitlements) {
        const usable = isEntitlementUsable(
          {
            status: entitlement.status,
            expiresAt: entitlement.expiresAt,
            creditsTotal: entitlement.creditsTotal,
            creditsReserved: entitlement.creditsReserved,
            creditsConsumed: entitlement.creditsConsumed,
          },
          timestamp,
        );
        if (usable.allowed) {
          creditsRemaining += availableCredits({
            total: entitlement.creditsTotal,
            reserved: entitlement.creditsReserved,
            consumed: entitlement.creditsConsumed,
          });
        }
      }
    }

    if (args.decision === 'view-another') {
      if (booking.agentId) {
        await notify(ctx, {
          userId: booking.agentId,
          agencyId: booking.agencyId,
          type: 'viewing',
          title: 'Client exploring another property',
          body: `${customerName} viewed ${property.title} and is looking at other available options.`,
          href: `/dashboard/viewings/${booking._id}`,
        });
      }

      return {
        decision: 'view-another' as const,
        notifiedAgent: Boolean(booking.agentId),
        landlordNotified: false,
        landlordName: null as string | null,
        transactionId: null as string | null,
        creditsRemaining,
        noExtraFeeEligible: creditsRemaining > 0,
        browseUrl: `/listings?transactionType=${property.transactionType}`,
      };
    }

    // Decision: Ready to Pay -> notify Agent & Landlord and prepare Deal / Final Payment.
    const agent = booking.agentId ? await ctx.db.get(booking.agentId) : null;
    const agentName = agent?.fullName ?? 'Your agent';

    if (booking.agentId) {
      await notify(ctx, {
        userId: booking.agentId,
        agencyId: booking.agencyId,
        type: 'viewing',
        title: `Client ready to pay for ${property.title}`,
        body:
          `You have a client (${customerName}, ${customerPhone}) ready to pay for ` +
          `${property.title}. Open the deal workspace to finalise agreement & payment.`,
        href: `/dashboard/viewings/${booking._id}`,
      });
    }

    const landlordNotification = await notifyLandlordOfInterest(ctx, {
      propertyId: property._id,
      agencyId: booking.agencyId,
      agentId: booking.agentId ?? property.agentId,
      agentName,
      kind: 'ready-to-pay',
      customerName,
      propertyTitle: property.title,
      href: `/listings/${property.slug ?? property._id}`,
      timestamp,
    });

    let transactionId: Id<'transactions'> | null = null;
    const actorUserId = viewer?._id ?? booking.userId;

    if (actorUserId) {
      const agencyCustomers = await ctx.db
        .query('customers')
        .withIndex('by_agency_user', (q) =>
          q.eq('agencyId', booking.agencyId).eq('userId', actorUserId),
        )
        .collect();

      let customer = agencyCustomers[0];

      if (!customer) {
        const customerId = await ctx.db.insert('customers', {
          agencyId: booking.agencyId,
          userId: actorUserId,
          fullName: customerName,
          email: customerEmail,
          phone: customerPhone,
          type:
            property.transactionType === 'rent' || property.transactionType === 'lease'
              ? 'tenant'
              : 'buyer',
          assignedAgentId: booking.agentId ?? property.agentId,
          stage: 'ready-to-pay',
          kycStatus: 'pending',
          isArchived: false,
          createdAt: timestamp,
          updatedAt: timestamp,
        });
        customer = (await ctx.db.get(customerId))!;
      } else {
        await ctx.db.patch(customer._id, {
          stage: 'ready-to-pay',
          updatedAt: timestamp,
        });
      }

      const existingDeals = await ctx.db
        .query('transactions')
        .withIndex('by_property', (q) => q.eq('propertyId', property._id))
        .collect();

      const activeDeal = existingDeals.find(
        (deal) =>
          deal.customerId === customer._id &&
          deal.stage !== 'completed' &&
          deal.stage !== 'cancelled',
      );

      if (activeDeal) {
        transactionId = activeDeal._id;
      } else {
        const dealValue = property.price ?? property.rentAmount ?? 0;
        const landlord = await landlordOfProperty(ctx, property._id);
        const kind =
          property.transactionType === 'rent' || property.transactionType === 'lease'
            ? 'rental'
            : 'purchase';

        transactionId = await ctx.db.insert('transactions', {
          agencyId: booking.agencyId,
          propertyId: property._id,
          kind,
          title: property.title,
          stage: 'agreed',
          dealValue,
          currency: property.currency ?? 'UGX',
          periodRent: kind === 'rental' ? property.rentAmount : undefined,
          paymentPeriod: property.paymentPeriod,
          leadAgentId: booking.agentId ?? property.agentId,
          customerId: customer._id,
          landlordId: landlord?._id,
          createdByUserId: actorUserId,
          createdAt: timestamp,
          updatedAt: timestamp,
        });

        if (dealValue > 0) {
          await ctx.db.insert('transactionPayments', {
            agencyId: booking.agencyId,
            transactionId,
            kind: 'final-payment',
            amount: dealValue,
            currency: property.currency ?? 'UGX',
            status: 'due',
            amountPaid: 0,
            notes: `Final ${kind} payment for ${property.title}`,
            createdAt: timestamp,
            updatedAt: timestamp,
          });
        }
      }
    }

    return {
      decision: 'ready-to-pay' as const,
      notifiedAgent: Boolean(booking.agentId),
      landlordNotified: landlordNotification.notified,
      landlordName: landlordNotification.landlordName ?? null,
      transactionId: transactionId as string | null,
      creditsRemaining,
      noExtraFeeEligible: creditsRemaining > 0,
      browseUrl: transactionId
        ? `/deals/${transactionId}`
        : `/listings/${property.slug ?? property._id}`,
    };
  },
});
