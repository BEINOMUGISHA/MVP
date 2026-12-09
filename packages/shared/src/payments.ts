/**
 * How money moves on WEB INFO-NET.
 *
 * The platform takes one kind of payment, and it is a digital one: the payer
 * starts the payment inside the app, on a rail the app can see, and the app
 * records what the provider confirmed. There is no other kind.
 *
 * That is a deliberate rule rather than a preference. The moment a payment can
 * be handed over in person, the platform has to take somebody's word for it —
 * and a platform that takes somebody's word for money is a platform whose
 * ledger is a guess. Money that moves in the app is money the app watched
 * arrive, which is the only kind whose receipt means anything.
 *
 * So the vocabulary below is the whole of it: three rails, all digital, all
 * started and finished inside the app.
 *
 *  - `mobile-money` — MTN MoMo, Airtel Money, or Flutterwave reaching either.
 *    This is how most Ugandans pay, and it needs no card and no account.
 *  - `bank-transfer` — the payer is given the account details inside the app
 *    and pays from their own banking app.
 *  - `card` — a debit or credit card, paid through the gateway.
 *
 * What is deliberately absent is any way of paying that involves handing money
 * over: no cash, no cheque, no "the agent confirmed it". Those are not
 * different payment methods; they are different trust models, and this platform
 * has only one.
 *
 * Every layer reads this list rather than spelling it out again — the schemas,
 * the Convex tables, the interfaces and the dropdowns — so that adding a rail
 * is one change here and nowhere else.
 */

/**
 * The ways a payer can pay, all of them inside the app.
 *
 * The order is the order the interface shows them in: mobile money first,
 * because it is the most common way to pay in Uganda and the one that needs
 * the least from the payer.
 */
export const IN_APP_PAYMENT_METHODS = ['mobile-money', 'bank-transfer', 'card'] as const;

/** A way of paying that the app itself takes. */
export type InAppPaymentMethod = (typeof IN_APP_PAYMENT_METHODS)[number];

/** The label the interface shows for a method. */
export const IN_APP_PAYMENT_METHOD_LABELS: Record<InAppPaymentMethod, string> = {
  'mobile-money': 'Mobile money',
  'bank-transfer': 'Bank transfer',
  card: 'Card',
};

/**
 * The methods as a dropdown reads them.
 *
 * This is the shape every select on the platform uses, so a payer is offered
 * the same three choices wherever they pay — a viewing fee, a rent bill or an
 * agency's subscription.
 */
export const IN_APP_PAYMENT_METHOD_OPTIONS: readonly {
  value: InAppPaymentMethod;
  label: string;
}[] = IN_APP_PAYMENT_METHODS.map((method) => ({
  value: method,
  label: IN_APP_PAYMENT_METHOD_LABELS[method],
}));

/**
 * Whether a value names one of the app's payment methods.
 *
 * A value read out of the database may have been written before the rule
 * existed, so this is the check that keeps a stale record from being shown as
 * though it were a method the app still takes.
 */
export function isInAppPaymentMethod(value: unknown): value is InAppPaymentMethod {
  return typeof value === 'string' && (IN_APP_PAYMENT_METHODS as readonly string[]).includes(value);
}

/**
 * The label for a method, whatever it is.
 *
 * A method the app no longer takes — a record written before the rule
 * existed — is labelled from a small map of the old vocabulary rather than
 * being shown raw, so the ledger still reads as English.
 */
export function presentInAppPaymentMethod(method: string): string {
  if (isInAppPaymentMethod(method)) return IN_APP_PAYMENT_METHOD_LABELS[method];

  const retired: Record<string, string> = {
    cash: 'Cash (no longer accepted)',
    cheque: 'Cheque (no longer accepted)',
    manual: 'Recorded manually (no longer accepted)',
  };

  return retired[method] ?? method;
}
