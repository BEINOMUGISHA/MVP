# Free trial policy

## Defaults and activation

The default trial is 30 consecutive days. Starter and Professional plan defaults are 30 days; Enterprise was already 30 days. Platform billing administrators can configure each plan's trial duration from 1 to 365 days. The backend starts the trial at agency creation or first valid subscription registration and records the server timestamp in `currentPeriodStart`, `trialEndsAt` and the subscription event history. Timestamps are stored in UTC.

The trial is attached to the agency subscription, not a device or installation. Authentication resets, device changes and ordinary membership changes do not reset it. Registering twice for an agency is refused by the existing subscription record. The backend ignores the legacy client `startTrial` boolean when starting the first eligible subscription.

The plan's configured capabilities and limits apply during the trial. No subscription payment is due before trial expiry. Users can review plan pricing and bill the agency. Existing subscriptions are not silently restarted. A default-plan migration only changes untouched built-in 14-day catalogue rows; administrator-edited rows and already recorded subscription dates are retained.

## Reminder schedule

The backend sweep writes in-app notifications at 7, 3 and 1 days remaining, on expiry, and 3 days after expiry. Reminder offsets are stored on the subscription and each offset is delivered at most once. The owner or another billing administrator receives the payment action. Active employees receive expiry notices that direct them to the agency billing administrator. Email, SMS and mobile push delivery are not currently connected.

## Abuse and exceptional cases

Device switching and reinstall do not restart a trial because the record is agency scoped. Duplicate agency creation and ownership transfer abuse are not fully prevented: there is no verified commercial-account identity registry, trial extension workflow or audited exemption workflow yet. The app does not use device fingerprinting. Do not silently extend existing trials during migration.

## Display and expiry

Web and native clients show remaining days and the server trial end date. The backend decides whether access is valid; local device time is only used to format display. After expiry, subscription-controlled writes are rejected and selected commercial routes show a billing gate. Existing records remain readable and essential tenant, payment, maintenance and customer commitments continue.
