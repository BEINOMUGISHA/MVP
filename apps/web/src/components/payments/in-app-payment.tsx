'use client';

import { Check, Copy, CreditCard, Landmark, Loader2, ShieldCheck, Smartphone } from 'lucide-react';
import * as React from 'react';

import {
  detectUgandanMobileMoneyProvider,
  IN_APP_PAYMENT_METHOD_LABELS,
  IN_APP_PAYMENT_METHOD_OPTIONS,
  isUgandanMobile,
  normalizeUgandanPhone,
  type InAppPaymentMethod,
} from '@webinfo-net/shared';

import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { SystemReceipt, type SystemReceiptData } from '@/components/payments/system-receipt';

/**
 * Paying for something, inside the app.
 *
 * This is the whole of it: choose how to pay, follow the instruction, and the
 * platform says so itself when the money has arrived. There is no step in
 * which an agent, an administrator or anybody else decides that a payment
 * happened — the provider decides, and the app believes the provider.
 *
 * The component is deliberately one thing rather than a family of them. A
 * viewing pass, a rent bill and an agency's subscription all look the same to
 * the payer — money leaves, a reference appears, the platform confirms — so
 * they should look the same on the screen too.
 *
 * What the *server* prices is never shown as the client's number: the amount
 * that comes back from the gateway is the one on the screen, because the
 * gateway is the only party that knows what it costs.
 */

/** What the gateway returns when a payment is started. */
export interface StartedPayment {
  id: string;
  reference: string;
  purpose: string;
  provider: string;
  providerLabel: string;
  mode: 'live' | 'sandbox';
  method: InAppPaymentMethod;
  status: string;
  amount: number;
  currency: string;
  payerName?: string;
  payerPhone?: string;
  instruction?: {
    kind: string;
    message?: string;
    dial?: string;
    ussd?: string;
    url?: string;
    instructions?: string[];
    accountReference?: string;
  } | null;
  failureReason?: string | null;
}

/** A provider the payer may choose. */
export interface PaymentProviderOption {
  key: string;
  label: string;
}

/**
 * The providers the platform can take money through.
 *
 * Flutterwave is listed first because it is the one that reaches both mobile
 * money and a card behind a single checkout, and on a deployment without a
 * direct MTN or Airtel subscription it is the only one that takes real money.
 */
/**
 * The providers that can take a given method.
 *
 * Mobile money is reached by the two networks and by the aggregator; a bank
 * transfer is a bank; a card is a card or the aggregator. Offering a provider
 * that cannot take the chosen method would be offering a payment that cannot
 * be made.
 */
const PROVIDERS_FOR_METHOD: Record<InAppPaymentMethod, readonly string[]> = {
  'mobile-money': ['flutterwave', 'mtn-momo', 'airtel-money'],
  'bank-transfer': ['bank'],
  card: ['flutterwave', 'card'],
};

/** The icon that stands for a method. */
const METHOD_ICONS: Record<InAppPaymentMethod, typeof Smartphone> = {
  'mobile-money': Smartphone,
  'bank-transfer': Landmark,
  card: CreditCard,
};

export interface InAppPaymentProps {
  /** What the money is for. */
  purpose: string;
  /** The thing being paid for — the package, the bill or the subscription. */
  relatedId?: string;
  /** The agency the money is for, when the agency is taking it. */
  agencyId?: string;
  /**
   * The amount, in the smallest unit of the currency.
   *
   * Only needed for an authorised transaction, which the platform cannot
   * price for itself. Everything else is priced by the server.
   */
  amount?: number;
  /** The currency the amount is in. */
  currency?: string;
  /** The payer's name, for the receipt. */
  payerName?: string;
  /** The payer's phone number, for mobile money. */
  payerPhone?: string;
  /** The line that appears on the payer's statement. */
  narration?: string;
  /** The label on the button that starts the payment. */
  label?: string;
  /** The providers to offer. Defaults to the platform's own list. */
  providers?: readonly PaymentProviderOption[];
  /** Limit the payment methods for a purpose-specific checkout. */
  allowedMethods?: readonly InAppPaymentMethod[];
  /**
   * Called once the provider has confirmed the payment.
   *
   * This is the moment the money is real, so it is the moment anything that
   * depends on the money — a credit, a bill, a booking — may be recorded.
   */
  onSettled?: (payment: StartedPayment) => void;
}

export function InAppPayment({
  purpose,
  relatedId,
  agencyId,
  amount,
  currency = 'UGX',
  payerName,
  payerPhone,
  narration,
  label = 'Pay now',
  providers: suppliedProviders,
  allowedMethods = IN_APP_PAYMENT_METHOD_OPTIONS.map((option) => option.value),
  onSettled,
}: InAppPaymentProps) {
  const [method, setMethod] = React.useState<InAppPaymentMethod>(
    allowedMethods[0] ?? 'mobile-money',
  );
  const [provider, setProvider] = React.useState('flutterwave');
  const [deploymentProviders, setDeploymentProviders] = React.useState<
    readonly PaymentProviderOption[] | null
  >(null);
  const [providersLoading, setProvidersLoading] = React.useState(!suppliedProviders);
  const [providerSelected, setProviderSelected] = React.useState(false);
  const [phone, setPhone] = React.useState(payerPhone ?? '');
  const [payment, setPayment] = React.useState<StartedPayment | null>(null);
  const [receipt, setReceipt] = React.useState<SystemReceiptData | null>(null);
  const [receiptError, setReceiptError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [checking, setChecking] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [copied, setCopied] = React.useState(false);

  React.useEffect(() => {
    if (suppliedProviders) {
      setProvidersLoading(false);
      return;
    }
    let active = true;

    void fetch('/api/payments/providers', { cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) return null;
        return (await response.json()) as {
          providers?: Array<{ key: string; label: string }>;
        };
      })
      .then((result) => {
        if (active) setDeploymentProviders(result?.providers ?? []);
      })
      .catch(() => {
        if (active) setDeploymentProviders([]);
      })
      .finally(() => {
        if (active) setProvidersLoading(false);
      });

    return () => {
      active = false;
    };
  }, [suppliedProviders]);

  const providers = suppliedProviders ?? deploymentProviders ?? [];

  /**
   * The providers that can take the method that is chosen.
   *
   * The provider is *derived* rather than stored: when the method changes, the
   * provider that goes with it changes too, and a payer must never be left
   * holding a provider that cannot take what they chose.
   */
  const available = providers.filter((candidate) =>
    PROVIDERS_FOR_METHOD[method].includes(candidate.key),
  );

  const detectedProvider =
    method === 'mobile-money' ? detectUgandanMobileMoneyProvider(phone) : null;
  const suggestedProvider =
    !providerSelected &&
    detectedProvider &&
    available.some((candidate) => candidate.key === detectedProvider)
      ? detectedProvider
      : null;
  const activeProvider =
    suggestedProvider ??
    (available.some((candidate) => candidate.key === provider)
      ? provider
      : (available[0]?.key ?? ''));
  const phoneHint = detectedProvider
    ? `This number prefix suggests ${detectedProvider === 'mtn-momo' ? 'MTN MoMo' : 'Airtel Money'}. ${
        available.some((candidate) => candidate.key === detectedProvider)
          ? 'Confirm the SIM network; you can change it above.'
          : 'Confirm the network on the secure checkout.'
      }`
    : 'Used for this payment request and receipt. Enter 07XX XXX XXX or +256 7XX XXX XXX.';

  const selectMethod = (next: InAppPaymentMethod) => {
    setMethod(next);
    setProviderSelected(false);
    setProvider(next === 'bank-transfer' ? 'bank' : 'flutterwave');
  };

  const loadReceipt = async (reference: string) => {
    setReceiptError(null);
    try {
      const response = await fetch(
        `/api/payments/receipt?reference=${encodeURIComponent(reference)}`,
      );
      const payload = (await response.json()) as {
        receipt?: SystemReceiptData;
        error?: string;
      };

      if (!response.ok || !payload.receipt) {
        setReceiptError(payload.error ?? 'Payment confirmed. Your receipt is still being prepared.');
        return;
      }

      setReceipt(payload.receipt);
    } catch {
      setReceiptError('Payment confirmed. Retry to load your system receipt.');
    }
  };

  /** Start the payment. */
  const start = async () => {
    if (available.length === 0) {
      setError('No payment provider is available for this method right now. Choose another method or try again later.');
      return;
    }

    if (method === 'mobile-money') {
      const normalizedPhone = normalizeUgandanPhone(phone);
      if (!normalizedPhone || !isUgandanMobile(normalizedPhone)) {
        setError('Enter a valid Ugandan mobile number for the mobile-money prompt.');
        return;
      }
    }

    setBusy(true);
    setError(null);

    try {
      const response = await fetch('/api/payments/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          purpose,
          provider: activeProvider,
          method,
          relatedId,
          agencyId,
          amount,
          currency,
          payerName,
          payerPhone: phone.trim() || payerPhone,
          narration,
        }),
      });

      const payload = (await response.json()) as { payment?: StartedPayment; error?: string };

      if (!response.ok || !payload.payment) {
        setError(payload.error ?? 'The payment could not be started. Please try again.');
        return;
      }

      setPayment(payload.payment);
    } catch {
      setError('The payment could not be started. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  /**
   * Ask the platform whether the money has arrived.
   *
   * The provider tells the platform, not the payer, so this is only ever a
   * question — the answer is the provider's.
   */
  const check = async () => {
    if (!payment) return;

    setChecking(true);
    setError(null);

    try {
      const response = await fetch(
        `/api/payments/status?reference=${encodeURIComponent(payment.reference)}`,
      );

      const payload = (await response.json()) as { status?: { status?: string }; error?: string };

      if (!response.ok) {
        setError(payload.error ?? 'The payment could not be checked.');
        return;
      }

      const status = payload.status?.status;

      if (status === 'succeeded') {
        const settled = { ...payment, status };
        setPayment(settled);
        onSettled?.(settled);
        void loadReceipt(settled.reference);
        return;
      }

      if (status === 'failed' || status === 'cancelled') {
        setPayment({ ...payment, status });
        setError('That payment did not go through. Please try again.');
        return;
      }

      setError('We are still waiting for the payment to clear. It usually takes a minute.');
    } catch {
      setError('The payment could not be checked. Check your connection and try again.');
    } finally {
      setChecking(false);
    }
  };

  const completeSandboxPass = async () => {
    if (!payment) return;
    setChecking(true);
    setError(null);
    try {
      const response = await fetch('/api/payments/sandbox-pass', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reference: payment.reference }),
      });
      const payload = (await response.json()) as { status?: string; error?: string };
      if (!response.ok || payload.status !== 'succeeded') {
        setError(payload.error ?? 'The test payment could not be completed.');
        return;
      }
      const settled = { ...payment, status: 'succeeded' };
      setPayment(settled);
      onSettled?.(settled);
      void loadReceipt(settled.reference);
    } catch {
      setError('The test payment could not be completed. Check your connection and try again.');
    } finally {
      setChecking(false);
    }
  };

  /** Copy the reference, so the payer can quote it. */
  const copyReference = async () => {
    if (!payment) return;

    try {
      await navigator.clipboard.writeText(payment.reference);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('The reference could not be copied. Write it down instead.');
    }
  };

  if (payment) {
    return (
      <div className="flex flex-col gap-4">
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
          {payment.mode === 'sandbox' ? (
            <p className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-[12px] font-medium text-amber-900">
              Test mode — no real money will be charged. This confirms only the simulated payment flow.
            </p>
          ) : null}
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-[13px] font-semibold text-ink-800">Amount</span>
            <span className="font-display text-xl font-bold text-ink-900">
              {payment.amount.toLocaleString('en-UG')} {payment.currency}
            </span>
          </div>

          <p className="mt-2 text-[12px] text-ink-600">
            {payment.providerLabel} · {IN_APP_PAYMENT_METHOD_LABELS[payment.method]} ·{' '}
            Status: {payment.status.replaceAll('-', ' ')}
          </p>

          {payment.instruction ? (
            <p className="mt-3 flex items-start gap-2 text-[13px] leading-relaxed text-ink-700">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-emerald-700" aria-hidden />
              <span>
                {payment.instruction.message}
                {payment.instruction.dial ? (
                  <span className="mt-1 block font-semibold text-ink-900">
                    Dial {payment.instruction.dial} on your {payment.providerLabel} phone.
                  </span>
                ) : null}
                {payment.instruction.ussd ? (
                  <span className="mt-1 block font-semibold text-ink-900">
                    Dial {payment.instruction.ussd} on your {payment.providerLabel} phone.
                  </span>
                ) : null}
                {payment.instruction.instructions?.length ? (
                  <span className="mt-1 block list-inside list-disc">
                    {payment.instruction.instructions.map((step) => (
                      <span key={step} className="block">
                        {step}
                      </span>
                    ))}
                  </span>
                ) : null}
                {payment.instruction.accountReference ? (
                  <span className="mt-1 block font-semibold text-ink-900">
                    Use the reference {payment.instruction.accountReference}.
                  </span>
                ) : null}
              </span>
            </p>
          ) : null}

          {receipt ? (
            <SystemReceipt
              receipt={receipt}
              itemLabel={payment.purpose.replaceAll('-', ' ')}
              sandbox={payment.mode === 'sandbox'}
            />
          ) : payment.status === 'succeeded' ? (
            <div role="status" className="rounded-lg border border-emerald-200 bg-white p-3 text-[12px] text-ink-600">
              <p>{receiptError ?? 'Payment confirmed. Preparing your system receipt…'}</p>
              <Button
                className="mt-2"
                variant="outline"
                size="sm"
                onClick={() => void loadReceipt(payment.reference)}
              >
                Load receipt
              </Button>
            </div>
          ) : null}
        </div>

        <div className="flex flex-col gap-3">
          {payment.status === 'succeeded' ? (
            <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-[13px] font-semibold text-emerald-900">
              Payment confirmed by {payment.providerLabel}. Your receipt and paid item are updating.
            </p>
          ) : null}

          {payment.instruction?.kind === 'redirect' &&
          payment.instruction.url &&
          payment.mode !== 'sandbox' && payment.status !== 'succeeded' ? (
            <Button
              variant="action"
              size="lg"
              onClick={() =>
                window.open(payment.instruction!.url!, '_blank', 'noopener,noreferrer')
              }
            >
              <ShieldCheck aria-hidden />
              Pay securely with {payment.providerLabel}
            </Button>
          ) : null}

          {payment.status === 'failed' || payment.status === 'cancelled' ? (
            <Button variant="action" size="lg" onClick={() => setPayment(null)}>
              Try another payment
            </Button>
          ) : payment.mode === 'sandbox' && payment.purpose === 'viewing-pass' ? (
            <Button variant="action" size="lg" loading={checking} onClick={completeSandboxPass}>
              {checking ? 'Completing test payment…' : 'Complete test payment'}
            </Button>
          ) : payment.status !== 'succeeded' ? (
            <Button variant="action" size="lg" loading={checking} onClick={check}>
              {checking ? 'Checking…' : 'I have paid'}
            </Button>
          ) : null}

          <div className="flex items-center justify-between gap-3 rounded-xl border border-ink-200 bg-white px-4 py-3">
            <div className="min-w-0">
              <p className="text-[12px] text-ink-500">Your payment reference</p>
              <p className="truncate font-mono text-[13px] font-semibold text-ink-900">
                {payment.reference}
              </p>
            </div>
            <Button variant="outline" size="sm" onClick={copyReference}>
              {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
              {copied ? 'Copied' : 'Copy'}
            </Button>
          </div>

          <p className="text-center text-[12px] text-ink-500">
            {payment.mode === 'sandbox' && payment.purpose === 'viewing-pass'
              ? 'This test confirms the checkout, credits and receipt flow. No real money moves.'
              : 'We confirm every payment with the provider, so there is nothing to send us.'}
          </p>
        </div>
      </div>
    );
  }

  const MethodIcon = METHOD_ICONS[method];

  return (
    <div className="flex flex-col gap-4">
      {error && !error.startsWith('Enter a valid Ugandan mobile number') ? (
        <p
          role="alert"
          className="rounded-xl border border-danger/30 bg-danger/5 p-3 text-[13px] text-danger"
        >
          {error}
        </p>
      ) : null}

      {allowedMethods.length > 1 ? (
        <Field
          htmlFor="payment-method"
          label="How would you like to pay?"
          hint="Every payment is made here in the app, and the provider confirms it for us."
        >
          <Select
            id="payment-method"
            value={method}
            onChange={(event) => selectMethod(event.target.value as InAppPaymentMethod)}
            options={IN_APP_PAYMENT_METHOD_OPTIONS.filter((option) =>
              allowedMethods.includes(option.value),
            ).map((option) => ({ value: option.value, label: option.label }))}
          />
        </Field>
      ) : (
        <p className="rounded-lg bg-emerald-50 px-3 py-2 text-[13px] font-semibold text-emerald-900">
          Pay securely with mobile money in the app.
        </p>
      )}

      {providersLoading ? (
        <p role="status" className="text-[12px] text-ink-500">
          Checking available payment providers…
        </p>
      ) : available.length > 1 ? (
        <Field htmlFor="payment-provider" label="Pay with">
          <Select
            id="payment-provider"
            value={activeProvider}
            onChange={(event) => {
              setProvider(event.target.value);
              setProviderSelected(true);
            }}
            options={available.map((option) => ({ value: option.key, label: option.label }))}
          />
        </Field>
      ) : available.length === 1 ? (
        <p className="text-[12px] text-ink-500">
          Provider: <span className="font-semibold text-ink-700">{available[0]?.label}</span>
        </p>
      ) : null}

      {!providersLoading && available.length === 0 ? (
        <p role="status" className="rounded-lg bg-amber-50 px-3 py-2 text-[12px] text-amber-900">
          No provider is currently configured for this payment method.
        </p>
      ) : null}

      {method === 'mobile-money' ? (
        <Field
          htmlFor="payment-phone"
          label="Mobile-money phone number"
          required
          hint={phoneHint}
          error={
            error?.startsWith('Enter a valid Ugandan mobile number') ? error : undefined
          }
        >
          <Input
            id="payment-phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="0772 000 000"
            value={phone}
            onChange={(event) => {
              const next = event.target.value;
              setPhone(next);
              if (!providerSelected) {
                const detected = detectUgandanMobileMoneyProvider(next);
                setProvider(detected ?? 'flutterwave');
              }
              setError(null);
            }}
          />
        </Field>
      ) : null}

      {method === 'card' ? (
        <p className="rounded-lg border border-ink-200 bg-ink-50 px-3 py-2 text-[12px] leading-relaxed text-ink-600">
          Enter your card only on the secure provider checkout. It identifies Visa or Mastercard;
          this app never receives or stores your card number.
        </p>
      ) : null}

      <Button
        variant="action"
        size="lg"
        loading={busy}
        disabled={providersLoading || available.length === 0}
        onClick={start}
      >
        <MethodIcon aria-hidden />
        {label}
      </Button>

      <p className="text-center text-[12px] text-ink-500">
        You will be given a reference and a way to pay on your own phone.{' '}
        {IN_APP_PAYMENT_METHOD_LABELS[method]} is the fastest way to pay.
      </p>
    </div>
  );
}

/**
 * A spinner, for the moments where the platform is deciding something.
 *
 * It is here rather than imported so that a screen waiting on the backend has
 * something to show that does not look like a broken page.
 */
export function PaymentSpinner() {
  return (
    <span className="inline-flex items-center gap-2 text-[13px] text-ink-500">
      <Loader2 className="size-4 animate-spin" aria-hidden />
      One moment…
    </span>
  );
}
