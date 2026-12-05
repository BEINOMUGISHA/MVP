/**
 * `@webinfo-net/payments` — provider-independent payment rules.
 *
 * Everything here is pure: no database, no network, no clock it did not ask
 * for, no randomness it did not accept. That is what makes the rules
 * testable, and it is what keeps the provider-specific code in one place.
 *
 * The package answers five questions:
 *
 *  - **What is a payment?** — the vocabulary in `types.ts`.
 *  - **What is this payment called?** — `reference.ts` and `idempotency.ts`.
 *  - **What may a payment become?** — `state.ts`.
 *  - **Is this callback genuine?** — `signature.ts`.
 *  - **Does the money match?** — `reconciliation.ts` and `receipt.ts`.
 */
export * from './amount.js';
export * from './crypto.js';
export * from './digest.js';
export * from './idempotency.js';
export * from './receipt.js';
export * from './reconciliation.js';
export * from './reference.js';
export * from './signature.js';
export * from './state.js';
export * from './types.js';
