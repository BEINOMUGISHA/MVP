import { CircleCheck, CircleX, Clock, TicketCheck } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Payment',
  description: 'Where your payment got to.',
  robots: { index: false, follow: false },
};

/**
 * Where a customer lands after paying.
 *
 * The provider sends them here once they have paid, failed, or cancelled at
 * the checkout. It says plainly which of those happened and what to do next,
 * because the alternative — dropping them on the home page — leaves a customer
 * who has just paid money unsure whether it worked.
 *
 * The page does not decide whether the payment succeeded. It repeats what the
 * provider reported. The truth is the provider's own record of the
 * transaction, which the platform reads when the customer asks whether the
 * money has arrived.
 */
export default async function PaymentReturnPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const params = await searchParams;

  const outcome = outcomeFor(params);

  return (
    <div className="container-page py-10 lg:py-16">
      <div className="mx-auto max-w-2xl">
        <div className="flex items-start gap-4">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-emerald-900 text-white">
            {outcome.icon}
          </span>

          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink-400">
              Payment
            </p>
            <h1 className="mt-2 font-display text-h1 font-extrabold tracking-[-0.024em] text-ink-900">
              {outcome.title}
            </h1>
            <p className="mt-3 text-body text-ink-500">{outcome.body}</p>
          </div>
        </div>

        {outcome.reference || outcome.transactionId ? (
          <dl className="mt-8 flex flex-col gap-3 rounded-xl border border-ink-200 bg-white p-5 text-[13px]">
            {outcome.reference ? (
              <div className="flex flex-wrap items-baseline justify-between gap-3">
                <dt className="text-ink-500">Your reference</dt>
                <dd className="font-display text-lg font-bold tracking-[0.08em] text-ink-900">
                  {outcome.reference}
                </dd>
              </div>
            ) : null}

            {outcome.transactionId ? (
              <div className="flex flex-wrap items-baseline justify-between gap-3">
                <dt className="text-ink-500">Transaction</dt>
                <dd className="font-semibold text-ink-800">{outcome.transactionId}</dd>
              </div>
            ) : null}
          </dl>
        ) : null}

        <div className="mt-8 flex flex-wrap items-center gap-3">
          <Link
            href="/viewings/access"
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-900 px-4 py-2.5 text-[13px] font-semibold text-white transition-colors hover:bg-emerald-800"
          >
            <TicketCheck className="size-4" aria-hidden />
            Look up a viewing pass
          </Link>

          <Link
            href="/support"
            className="inline-flex items-center gap-2 rounded-lg border border-ink-200 px-4 py-2.5 text-[13px] font-semibold text-ink-800 transition-colors hover:border-ink-300"
          >
            Get help
          </Link>
        </div>

        <p className="mt-8 text-[12px] leading-relaxed text-ink-500">
          Your booking is held while the payment clears. If the amount has left your account but
          your viewing has not been confirmed yet, give it a minute and then check again — or send
          us the reference above and we will look at it.
        </p>
      </div>
    </div>
  );
}

/** The first value of a query parameter, when it is a single string. */
function first(value: string | string[] | undefined): string | undefined {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value[0];
  return undefined;
}

/**
 * What the provider told us, read out of the query string.
 *
 * Flutterwave sends the outcome two different ways, and the page has to
 * understand both:
 *
 *  - **A successful payment** comes back as `?resp=<json>`, where the JSON is
 *    the transaction itself — its status, its id and our own reference.
 *  - **A cancelled payment** comes back as flat parameters:
 *    `?status=cancelled&tx_ref=...`.
 *
 * So the JSON is read first, and the flat parameters are the fallback for
 * everything the JSON does not carry.
 */
function outcomeFor(params: { [key: string]: string | string[] | undefined }): {
  title: string;
  body: string;
  icon: React.ReactNode;
  reference?: string;
  transactionId?: string;
} {
  const response = parseResponse(first(params.resp));

  const status = response?.data?.status ?? first(params.status);
  const reference = response?.data?.txRef ?? response?.data?.tx_ref ?? first(params.tx_ref);
  const transactionId =
    response?.data?.id === undefined ? first(params.transaction_id) : String(response.data.id);

  const outcome = describeOutcome(status);

  return { ...outcome, reference, transactionId };
}

/** The transaction Flutterwave sends back with a successful payment. */
interface FlutterwaveResponse {
  status?: string;
  message?: string;
  data?: {
    id?: number | string;
    txRef?: string;
    tx_ref?: string;
    status?: string;
    amount?: number | string;
    currency?: string;
  };
}

/**
 * Read the transaction Flutterwave sends back.
 *
 * A body that is not JSON is not a failure — it just means there is nothing
 * to read, and the flat parameters are used instead.
 */
function parseResponse(raw: string | undefined): FlutterwaveResponse | undefined {
  if (!raw) return undefined;

  try {
    return JSON.parse(raw) as FlutterwaveResponse;
  } catch {
    return undefined;
  }
}

/** What the page says, for each way the checkout can end. */
function describeOutcome(status: string | undefined): {
  title: string;
  body: string;
  icon: React.ReactNode;
} {
  switch ((status ?? '').toLowerCase()) {
    case 'successful':
    case 'success':
    case 'completed':
      return {
        title: 'Payment received',
        body:
          'Thank you. We have your payment, and the viewing is being confirmed. A confirmation ' +
          'message is on its way to the phone number you gave us.',
        icon: <CircleCheck className="size-5" aria-hidden />,
      };
    case 'cancelled':
    case 'canceled':
      return {
        title: 'Payment cancelled',
        body:
          'The checkout was closed before the payment went through. Nothing was taken. You can ' +
          'start the payment again from your viewing.',
        icon: <CircleX className="size-5" aria-hidden />,
      };
    case 'failed':
      return {
        title: 'Payment did not go through',
        body:
          'The payment was declined, so nothing was taken. You can try again with another method ' +
          'from your viewing.',
        icon: <CircleX className="size-5" aria-hidden />,
      };
    case 'pending':
      return {
        title: 'Payment is still processing',
        body:
          'We are waiting for the payment to clear. Nothing more is needed from you — the viewing ' +
          'is held while we wait.',
        icon: <Clock className="size-5" aria-hidden />,
      };
    default:
      return {
        title: 'We are checking your payment',
        body:
          'Your payment has been submitted. The booking is held while we confirm it, and you will ' +
          'get a message as soon as it has cleared.',
        icon: <Clock className="size-5" aria-hidden />,
      };
  }
}
