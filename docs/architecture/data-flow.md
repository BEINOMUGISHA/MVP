# Data flow

How data moves through WEB INFO-NET.

---

## 1. Search

```
User adjusts a filter
   │
   ├─► Client                        ── immediate feedback
   │     searchPropertiesSchema.parse(filters)
   │     → invalid values are rejected before a request is sent
   │
   └─► Convex                        ── authoritative result
         listProperties.query({ filters, cursor })
           │
           ├─ getOptionalUser(ctx)
           │    anonymous → published listings only
           │    agency member → own unpublished listings too
           │
           ├─ index scan: by_status = 'published'
           │    .paginate({ numItems: limit, cursor })
           │
           ├─ filters applied server-side
           │
           └─ { items, continueCursor, hasMore }
```

**Why the client validates at all** if the server does it too: instant feedback
without a round trip. **Why the server validates anyway**: the client can be
bypassed, so the server never trusts it.

---

## 2. Publishing a listing

```
Agent fills in the form
   │
   ├─► Client
   │     createPropertySchema.parse(input)
   │     → field-level errors rendered inline
   │
   └─► Convex: createProperty.mutation({ agencyId, input })
         │
         ├─ requireUser(ctx)
         │    anonymous → ConvexError { code: 'unauthenticated' }
         │    suspended → ConvexError { code: 'forbidden' }
         │
         ├─ createPropertySchema.parse({ ...input, agencyId })
         │    the agency id comes from the argument, never the payload
         │
         ├─ requireAgencyAccess(ctx, user, agencyId, 'property:create')
         │    not a member → ConvexError { code: 'forbidden' }
         │
         └─ ctx.db.insert('properties', { status: 'draft', ... })
```

A listing is always a **draft** when created. Publishing is a separate,
separately-permissioned step — that is where moderation happens.

---

## 3. Enquiry

```
Customer submits the enquiry form
   │
   └─► Convex: createInquiry.mutation({ propertyId, input })
         │
         ├─ requireUser(ctx)
         ├─ createInquirySchema.parse(input)
         ├─ load the property → agencyId and agentId
         │    (both derived from the document, never from the client)
         ├─ reject if the listing is not published
         │
         ├─ insert('inquiries', { isRead: false, isResolved: false })
         ├─ patch('properties', { inquiryCount: +1 })
         └─ insert('notifications', { userId: agentId, type: 'inquiry' })
```

The agent sees the enquiry in the dashboard and a notification immediately.

---

## 4. Rent collection

```
Agent records a payment
   │
   └─► Convex: recordPayment.mutation({ leaseId, amount, periodStart, ... })
         │
         ├─ requireUser(ctx)
         ├─ requireAgencyAccess(ctx, user, lease.agencyId, 'payment:record')
         ├─ reject a duplicate payment for the same period
         ├─ insert('payments', { status: 'completed' })
         └─ notify the tenant
```

Arrears are derived, never stored:

```
billing periods   = generateBillingPeriods(lease.startDate, lease.endDate,
                                            lease.rentAmount, lease.paymentPeriod)
settled periods    = payments.filter(status === 'completed')
arrears            = calculateArrears(billing periods, settled periods)
```

Storing the balance would mean it can disagree with the payments that
produced it. Deriving it means the two can never diverge.

---

## 5. Reads and caching

Convex queries are reactive: a client subscribed to `listProperties` receives
an update when the underlying data changes. That removes the need for
client-side cache invalidation, and it is why the clients do not implement
their own cache layer.

For expensive repeated reads, the pattern is:

1. Narrow the index so the scan is bounded.
2. Paginate with a small page size.
3. Add a denormalised counter for sort keys, rather than reading a whole
   related table to rank results.
