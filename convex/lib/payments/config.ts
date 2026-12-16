/**
 * Provider configuration.
 *
 * Every provider is described by one definition: which environment variables
 * must be present before it can move real money, which secret verifies its
 * callbacks, and what it is able to do.
 *
 * The mode of a provider is decided here and nowhere else:
 *
 *  - **live** — explicitly requested and every required credential is present,
 *    so the provider talks to its own production API.
 *  - **auto** — a configured provider runs live; a provider without credentials
 *    is refused.
 *  - **sandbox** — an explicitly selected local simulation that never moves
 *    money.
 *  - **disabled** — the deployment asked for live money and the credentials are
 *    not there, so payments through this provider are refused rather than
 *    silently downgraded.
 *
 * The last case is the important one. A customer must never be told a payment
 * succeeded when it did not, so "no credentials" is not allowed to quietly
 * mean "pretend" on a deployment that is taking real money.
 */
import type { PaymentProviderKey, ProviderCapabilities, ProviderMode } from '@webinfo-net/payments';

/** How the deployment as a whole is configured. */
export type GatewayMode = 'auto' | 'live' | 'sandbox' | 'disabled';

/** How a provider is described. */
export interface ProviderDefinition {
  /** The provider's key. */
  key: PaymentProviderKey;
  /** The name shown in the interface. */
  label: string;
  /**
   * The environment variables that must all be present for the provider to
   * move real money.
   */
  requiredEnv: string[];
  /**
   * The environment variable holding the secret that verifies this
   * provider's callbacks.
   */
  callbackSecretEnv: string;
  /**
   * The environment variable to fall back on for the callback secret, when the
   * provider authenticates its callbacks with a credential it already has.
   */
  callbackSecretFallbackEnv?: string;
  /**
   * The environment variables that are safe to show an administrator, because
   * they are not secrets.
   */
  publicEnv: string[];
  /** What the provider can do. */
  capabilities: ProviderCapabilities;
  /** The default base URL, when the provider has one. */
  defaultBaseUrl?: string;
}

/** A provider, resolved against the environment. */
export interface ResolvedProvider {
  /** The provider's key. */
  key: PaymentProviderKey;
  /** The name shown in the interface. */
  label: string;
  /** Whether the provider is live, sandboxed or unavailable. */
  mode: ProviderMode;
  /** What the provider can do. */
  capabilities: ProviderCapabilities;
  /** The secret that verifies this provider's callbacks. */
  callbackSecret: string | undefined;
  /** The credentials that are missing, when the provider is not live. */
  missing: string[];
  /** The settings that are safe to show, with their values. */
  publicSettings: Record<string, string>;
  /** The base URL the provider's API is on. */
  baseUrl: string | undefined;
  /** The secret the provider authenticates its API calls with. */
  apiSecret: string | undefined;
  /** The key the provider authenticates its API calls with. */
  apiKey: string | undefined;
}

/** The providers, in the order the interface shows them. */
export const PROVIDER_DEFINITIONS: readonly ProviderDefinition[] = [
  {
    key: 'mtn-momo',
    label: 'MTN Mobile Money',
    requiredEnv: [
      'MTN_MOMO_API_KEY',
      'MTN_MOMO_API_SECRET',
      'MTN_MOMO_SUBSCRIPTION_ID',
      'MTN_MOMO_CALLBACK_SECRET',
      'MTN_MOMO_BASE_URL',
      'MTN_MOMO_TARGET_ENVIRONMENT',
    ],
    callbackSecretEnv: 'MTN_MOMO_CALLBACK_SECRET',
    publicEnv: ['MTN_MOMO_BASE_URL', 'MTN_MOMO_TARGET_ENVIRONMENT'],
    capabilities: {
      refunds: false,
      reversals: true,
      callbacks: true,
      statusChecks: true,
      methods: ['mobile-money'],
    },
    defaultBaseUrl: 'https://sandbox.momodeveloper.mtn.com',
  },
  {
    key: 'airtel-money',
    label: 'Airtel Money',
    requiredEnv: ['AIRTEL_MONEY_CLIENT_ID', 'AIRTEL_MONEY_CLIENT_SECRET'],
    callbackSecretEnv: 'AIRTEL_MONEY_CALLBACK_SECRET',
    callbackSecretFallbackEnv: 'AIRTEL_MONEY_CLIENT_SECRET',
    publicEnv: ['AIRTEL_MONEY_BASE_URL', 'AIRTEL_MONEY_ENVIRONMENT'],
    capabilities: {
      refunds: false,
      reversals: true,
      callbacks: true,
      statusChecks: true,
      methods: ['mobile-money'],
    },
    defaultBaseUrl: 'https://openapi.airtel.africa',
  },
  {
    key: 'bank',
    label: 'Bank transfer',
    requiredEnv: [
      'BANK_PAYMENT_CALLBACK_SECRET',
      'BANK_PAYMENT_BANK_NAME',
      'BANK_PAYMENT_ACCOUNT_NAME',
      'BANK_PAYMENT_ACCOUNT_NUMBER',
    ],
    callbackSecretEnv: 'BANK_PAYMENT_CALLBACK_SECRET',
    publicEnv: [
      'BANK_PAYMENT_BANK_NAME',
      'BANK_PAYMENT_ACCOUNT_NAME',
      'BANK_PAYMENT_ACCOUNT_NUMBER',
      'BANK_PAYMENT_SWIFT',
    ],
    capabilities: {
      refunds: true,
      reversals: false,
      callbacks: true,
      statusChecks: false,
      methods: ['bank-transfer'],
    },
  },
  {
    key: 'card',
    label: 'Debit or credit card',
    requiredEnv: [
      'CARD_GATEWAY_SECRET_KEY',
      'CARD_GATEWAY_CALLBACK_SECRET',
      'CARD_GATEWAY_BASE_URL',
    ],
    callbackSecretEnv: 'CARD_GATEWAY_CALLBACK_SECRET',
    publicEnv: ['CARD_GATEWAY_BASE_URL'],
    capabilities: {
      refunds: true,
      reversals: true,
      callbacks: true,
      statusChecks: true,
      methods: ['card'],
    },
  },
  {
    key: 'flutterwave',
    label: 'Flutterwave',
    requiredEnv: ['FLUTTERWAVE_SECRET_KEY', 'FLUTTERWAVE_WEBHOOK_SECRET'],
    callbackSecretEnv: 'FLUTTERWAVE_WEBHOOK_SECRET',
    publicEnv: ['FLUTTERWAVE_PUBLIC_KEY', 'FLUTTERWAVE_BASE_URL', 'FLUTTERWAVE_REDIRECT_URL'],
    capabilities: {
      refunds: true,
      reversals: false,
      callbacks: true,
      statusChecks: true,
      methods: ['card', 'mobile-money'],
    },
    defaultBaseUrl: 'https://api.flutterwave.com/v3',
  },
];

/**
 * The mode the deployment is in.
 *
 * `auto` is the default: a provider with credentials runs live, and a provider
 * without them is REFUSED. It is not quietly downgraded to a simulation,
 * because a deployment that thinks it is taking money must never be answering
 * from a mock — and because a sandbox callback marks a real payment as paid.
 *
 * A developer who wants the sandbox asks for it by name with
 * `PAYMENT_GATEWAY_MODE=sandbox`, and supplies `PAYMENT_SANDBOX_SECRET` so
 * that its callbacks are signed with something only that deployment knows.
 * `live` behaves like `auto` for the providers that have credentials and
 * refuses the rest, and `disabled` refuses everything.
 */
export function gatewayMode(): GatewayMode {
  const configured = readEnv('PAYMENT_GATEWAY_MODE')?.trim().toLowerCase();

  switch (configured) {
    case 'live':
    case 'sandbox':
    case 'disabled':
    case 'auto':
      return configured;
    default:
      return 'auto';
  }
}

/**
 * The secret the sandbox signs its callbacks with.
 *
 * There is deliberately no default. A sandbox payment never moves money, but
 * its callback still marks a payment as paid in the real database, so the
 * secret that signs it has to be a secret. A constant written in the source is
 * not a secret — it is published — and a published secret lets anybody forge
 * a "payment succeeded" callback for every provider running in the sandbox.
 *
 * So the deployment supplies its own with `PAYMENT_SANDBOX_SECRET`, and a
 * sandbox without one is refused rather than run on a guess.
 *
 * `undefined` when the deployment has not set one, which is the signal that
 * the sandbox cannot be trusted to accept callbacks at all.
 */
export function sandboxSecret(): string | undefined {
  return readEnv('PAYMENT_SANDBOX_SECRET');
}

/**
 * Resolve one provider against the environment.
 */
export function resolveProvider(definition: ProviderDefinition): ResolvedProvider {
  const mode = gatewayMode();
  const missing = definition.requiredEnv.filter((name) => !readEnv(name));

  const credentialsPresent = missing.length === 0;

  let providerMode: ProviderMode;
  if (mode === 'disabled') {
    providerMode = 'disabled';
  } else if (mode === 'sandbox') {
    providerMode = 'sandbox';
  } else if (mode === 'live') {
    // A deployment that is taking real money refuses to fall back to a
    // simulation. Refusing is the only safe answer when the money is real.
    providerMode = credentialsPresent ? 'live' : 'disabled';
  } else {
    // `auto` refuses a provider it cannot trust rather than pretending to
    // take the money. The sandbox is available, but only when a deployment
    // asks for it by name.
    providerMode = credentialsPresent ? 'live' : 'disabled';
  }

  const callbackSecret =
    readEnv(definition.callbackSecretEnv) ??
    (definition.callbackSecretFallbackEnv
      ? readEnv(definition.callbackSecretFallbackEnv)
      : undefined) ??
    (providerMode === 'sandbox' ? sandboxSecret() : undefined);

  // A provider that cannot verify a callback must not be offered as one that
  // can. In the sandbox the callback secret is the only thing that separates a
  // genuine notification from a forged one, and there is no default to fall
  // back on, so a sandbox without its own secret is refused outright.
  if (providerMode === 'sandbox' && !callbackSecret) {
    providerMode = 'disabled';
    missing.push('PAYMENT_SANDBOX_SECRET');
  }

  const publicSettings: Record<string, string> = {};

  for (const name of definition.publicEnv) {
    const value = readEnv(name);
    if (value) publicSettings[name] = value;
  }

  const baseUrl = readEnv(`${envPrefixFor(definition.key)}_BASE_URL`) ?? definition.defaultBaseUrl;
  const environment = definition.publicEnv
    .map((name) => readEnv(name))
    .find((value) => value && /sandbox|test/i.test(value));
  if (providerMode === 'live' && (environment || /sandbox|test/i.test(baseUrl ?? ''))) {
    providerMode = 'disabled';
    missing.push(environment ? 'live provider environment' : 'live provider base URL');
  }

  return {
    key: definition.key,
    label: definition.label,
    mode: providerMode,
    capabilities: definition.capabilities,
    callbackSecret,
    missing,
    publicSettings,
    baseUrl,
    apiKey:
      readEnv(`${envPrefixFor(definition.key)}_API_KEY`) ??
      readEnv(`${envPrefixFor(definition.key)}_CLIENT_ID`),
    apiSecret:
      readEnv(`${envPrefixFor(definition.key)}_API_SECRET`) ??
      readEnv(`${envPrefixFor(definition.key)}_CLIENT_SECRET`),
  };
}

/**
 * The note an administrator sees when a provider is not running live.
 */
export function providerNote(resolved: ResolvedProvider): string | undefined {
  if (resolved.mode === 'live') return undefined;

  if (resolved.mode === 'disabled') {
    if (resolved.missing.length > 0) {
      return (
        `Disabled: ${resolved.missing.join(', ')} ` +
        `${resolved.missing.length === 1 ? 'is' : 'are'} not set, so this provider is refused ` +
        'rather than simulated.'
      );
    }

    return 'Disabled by the deployment configuration.';
  }

  if (resolved.missing.length > 0) {
    return `Sandbox: ${resolved.missing.join(', ')} ${resolved.missing.length === 1 ? 'is' : 'are'} not set. No real money moves.`;
  }

  return 'Sandbox: this deployment is configured for simulated payments only.';
}

/**
 * Read an environment variable.
 *
 * The backend runs where the deployment's environment is set; the test runner
 * runs in a plain Node process. Both answer this the same way.
 */
export function readEnv(name: string): string | undefined {
  const value = process.env[name];
  return value && value.trim() ? value.trim() : undefined;
}

/** The environment variable prefix for a provider, e.g. `mtn-momo` → `MTN_MOMO`. */
function envPrefixFor(key: PaymentProviderKey): string {
  return key.replace(/-/g, '_').toUpperCase();
}
