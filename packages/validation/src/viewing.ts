/**
 * Schemas for the property viewing module.
 *
 * These describe every input the booking flow, the agent schedule, the
 * customer feedback and the map accept. They run in two places: in the web
 * and mobile apps, to give the customer and the agent immediate feedback, and
 * in the Convex backend, as the authoritative check before anything is
 * written.
 *
 * Because both use the same schema, the two can never disagree about what a
 * valid booking looks like — and, more importantly, the backend can never be
 * talked into accepting a booking with no slot, a booking with a slot that
 * ends before it starts, or a feedback rating of nine stars.
 */
import { z } from 'zod';

import { idSchema, longTextSchema, shortTextSchema, timestampSchema } from './common.js';

/* -------------------------------------------------------------------------- */
/* Slots                                                                       */
/* -------------------------------------------------------------------------- */

/** A local calendar date, as `YYYY-MM-DD`. */
export const localDateSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter the date as YYYY-MM-DD');

/**
 * The window a viewing occupies.
 *
 * The end is carried alongside the start because a slot is a period, not a
 * point: two viewings that start at the same minute but run for different
 * lengths still clash.
 */
export const viewingWindowSchema = z
  .object({
    /** When the slot opens. */
    start: timestampSchema,
    /** When the slot closes. */
    end: timestampSchema,
  })
  .refine((value) => value.end > value.start, {
    path: ['end'],
    message: 'The slot must end after it starts',
  });

export type ViewingWindow = z.infer<typeof viewingWindowSchema>;

/* -------------------------------------------------------------------------- */
/* Booking                                                                     */
/* -------------------------------------------------------------------------- */

/**
 * How many properties one booking request may carry.
 *
 * The ceiling keeps a single request from turning into an unbounded tour that
 * no agent could host in one slot.
 */
export const MAX_VIEWING_PROPERTIES = 10;

/**
 * Book a viewing for one or more properties in one appointment.
 *
 * A customer may pick several listings and see them in one trip, so the
 * request carries a list of properties and a single slot that the agent
 * holds for all of them.
 */
export const bookViewingsSchema = z
  .object({
    /** The listings to view, in the order the customer wants to see them. */
    propertyIds: z
      .array(idSchema)
      .min(1, 'Choose at least one property')
      .max(MAX_VIEWING_PROPERTIES, 'You may not book more than 10 properties at once'),
    /** The pass the viewing credits come from. */
    entitlementId: idSchema,
    /** The slot the appointment occupies. */
    scheduledFor: timestampSchema,
    /** When the slot closes. */
    slotEnd: timestampSchema,
    /** The part of the day the slot falls in. */
    slot: z.enum(['morning', 'afternoon', 'evening']),
    /** The agent to host the viewing. */
    agentId: idSchema.optional(),
    notes: longTextSchema.optional(),
    /** The idempotency key for this request. */
    requestId: z
      .string()
      .trim()
      .min(8, 'The request key is too short')
      .max(120, 'The request key is too long'),
  })
  .refine((value) => value.slotEnd > value.scheduledFor, {
    path: ['slotEnd'],
    message: 'The slot must end after it starts',
  });

export type BookViewingsInput = z.infer<typeof bookViewingsSchema>;

/**
 * Move a booked viewing to another time.
 *
 * The credit stays with the booking: the customer still holds it, and it will
 * be spent when the viewing happens at the new time.
 */
export const moveViewingSchema = z
  .object({
    bookingId: idSchema,
    /** The new start of the slot. */
    scheduledFor: timestampSchema,
    /** The new end of the slot. */
    slotEnd: timestampSchema,
    slot: z.enum(['morning', 'afternoon', 'evening']),
    notes: longTextSchema.optional(),
    /** Why the viewing is being moved. */
    reason: shortTextSchema.optional(),
  })
  .refine((value) => value.slotEnd > value.scheduledFor, {
    path: ['slotEnd'],
    message: 'The slot must end after it starts',
  });

export type MoveViewingInput = z.infer<typeof moveViewingSchema>;

/**
 * Cancel a booked viewing.
 */
export const cancelBookedViewingSchema = z.object({
  bookingId: idSchema,
  /** Why the viewing is being cancelled. */
  reason: longTextSchema.optional(),
});

export type CancelBookedViewingInput = z.infer<typeof cancelBookedViewingSchema>;

/**
 * Record whether the customer turned up.
 */
export const viewingAttendanceSchema = z.object({
  bookingId: idSchema,
  /** Whether the customer attended the viewing. */
  attended: z.boolean(),
  /** What the agent saw. */
  note: longTextSchema.optional(),
});

export type ViewingAttendanceInput = z.infer<typeof viewingAttendanceSchema>;

/* -------------------------------------------------------------------------- */
/* Agent availability                                                          */
/* -------------------------------------------------------------------------- */

/**
 * The hours an agent works on a given weekday.
 *
 * The window is local — minutes after local midnight — and the slots are cut
 * to `slotMinutes` each.
 */
export const viewingAvailabilitySchema = z
  .object({
    /** The agency the agent works for. */
    agencyId: idSchema,
    /** 0 is Sunday and 6 is Saturday. */
    weekday: z.number().int().min(0).max(6),
    /** Minutes after local midnight the agent starts working. */
    startMinute: z
      .number()
      .int()
      .min(0)
      .max(24 * 60),
    /** Minutes after local midnight the agent stops working. */
    endMinute: z
      .number()
      .int()
      .min(0)
      .max(24 * 60),
    /** How long one slot runs, in minutes. */
    slotMinutes: z.number().int().min(15).max(240),
    /** The listings this availability covers. */
    propertyIds: z.array(idSchema).max(200).optional(),
  })
  .refine((value) => value.endMinute > value.startMinute, {
    path: ['endMinute'],
    message: 'The working day must end after it starts',
  })
  .refine((value) => value.endMinute - value.startMinute >= value.slotMinutes, {
    path: ['slotMinutes'],
    message: 'The working day must be long enough for one slot',
  });

export type ViewingAvailabilityInput = z.infer<typeof viewingAvailabilitySchema>;

/* -------------------------------------------------------------------------- */
/* Meeting points                                                              */
/* -------------------------------------------------------------------------- */

/**
 * Where an agent meets a customer for a viewing.
 */
export const viewingMeetingPointSchema = z.object({
  propertyId: idSchema,
  /** A short name, e.g. "Kampala Road gate". */
  label: shortTextSchema,
  /** What to do on arrival. */
  instructions: longTextSchema.optional(),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});

export type ViewingMeetingPointInput = z.infer<typeof viewingMeetingPointSchema>;

/* -------------------------------------------------------------------------- */
/* Feedback and follow-up                                                      */
/* -------------------------------------------------------------------------- */

/**
 * What the customer said after a viewing.
 */
export const viewingFeedbackSchema = z.object({
  bookingId: idSchema,
  /** One to five stars. */
  rating: z
    .number({ error: 'Give the viewing a rating' })
    .int('The rating must be a whole number')
    .min(1, 'Give the viewing at least one star')
    .max(5, 'Give the viewing at most five stars'),
  comment: longTextSchema.optional(),
  /** What the customer wants to happen next. */
  nextStep: z.enum(['interested', 'more-info', 'offer', 'declined']).optional(),
});

export type ViewingFeedbackInput = z.infer<typeof viewingFeedbackSchema>;

/**
 * A task an agent owns after a viewing.
 */
export const addViewingFollowUpSchema = z.object({
  bookingId: idSchema,
  /** What needs doing. */
  note: shortTextSchema,
  /** When the task is due. */
  dueAt: timestampSchema.optional(),
});

export type ViewingFollowUpInput = z.infer<typeof addViewingFollowUpSchema>;

/**
 * Close a follow-up task.
 */
export const completeViewingFollowUpSchema = z.object({
  followUpId: idSchema,
  /** What came of the task. */
  outcome: longTextSchema.optional(),
});

export type CompleteViewingFollowUpInput = z.infer<typeof completeViewingFollowUpSchema>;

/* -------------------------------------------------------------------------- */
/* Maps                                                                        */
/* -------------------------------------------------------------------------- */

/** How a customer wants to travel to a viewing. */
export const routeModeSchema = z.enum(['driving', 'walking']);

export type RouteModeInput = z.infer<typeof routeModeSchema>;

/** A point on a map. */
export const mapCoordinateSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});

export type MapCoordinateInput = z.infer<typeof mapCoordinateSchema>;

/**
 * A request for the route between two points.
 */
export const directionsRequestSchema = z.object({
  /** Where the customer starts from. */
  origin: mapCoordinateSchema,
  /** Where the customer is going. */
  destination: mapCoordinateSchema,
  /** How they want to travel. */
  mode: routeModeSchema.default('driving'),
});

export type DirectionsRequestInput = z.infer<typeof directionsRequestSchema>;

/**
 * The listing to put on a map.
 */
export const mapLocationRequestSchema = z.object({
  propertyId: idSchema,
  /** The booking the viewer holds, when they are asking about one. */
  bookingId: idSchema.optional(),
});

export type MapLocationRequestInput = z.infer<typeof mapLocationRequestSchema>;
