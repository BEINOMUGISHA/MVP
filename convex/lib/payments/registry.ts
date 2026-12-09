/**
 * The provider registry.
 *
 * One place decides which adapter answers for a provider key, and one place
 * decides what the administrator's dashboard is told about each provider.
 *
 * Nothing here ever returns a credential. The descriptors carry a label, a
 * mode, a list of capabilities and — when something is missing — the *names*
 * of the environment variables that are missing. The values stay in the
 * environment.
 */
import type {
  PaymentProviderAdapter,
  PaymentProviderKey,
  ProviderDescriptor,
} from '@webinfo-net/payments';

import { createAirtelAdapter } from './airtel.js';
import { createBankAdapter } from './bank.js';
import { createCardAdapter } from './card.js';
import { createFlutterwaveAdapter } from './flutterwave.js';
import {
  PROVIDER_DEFINITIONS,
  providerNote,
  resolveProvider,
  type ProviderDefinition,
  type ResolvedProvider,
} from './config.js';
import { createMtnAdapter } from './mtn.js';

/**
 * The adapter for a provider key.
 *
 * @throws when the key names no provider this platform knows about.
 */
export function resolveAdapter(key: string): PaymentProviderAdapter {
  const definition = PROVIDER_DEFINITIONS.find((candidate) => candidate.key === key);

  if (!definition) {
    throw new Error(`"${key}" is not a payment provider this platform supports.`);
  }

  return buildAdapter(definition);
}

/**
 * The adapter for a provider key, or `undefined` when there is none.
 */
export function findAdapter(key: string): PaymentProviderAdapter | undefined {
  const definition = PROVIDER_DEFINITIONS.find((candidate) => candidate.key === key);
  return definition ? buildAdapter(definition) : undefined;
}

/**
 * Every adapter, in the order the interface shows the providers.
 */
export function listAdapters(): PaymentProviderAdapter[] {
  return PROVIDER_DEFINITIONS.map((definition) => buildAdapter(definition));
}

/**
 * Every provider as the interface and the dashboard see it.
 *
 * This is safe to send to a browser: it carries no credentials, only names.
 */
export function listProviderDescriptors(): ProviderDescriptor[] {
  return PROVIDER_DEFINITIONS.map((definition) => {
    const resolved = resolveProvider(definition);

    return {
      key: resolved.key,
      label: resolved.label,
      mode: resolved.mode,
      capabilities: resolved.capabilities,
      available: resolved.mode !== 'disabled',
      note: providerNote(resolved),
    };
  });
}

/**
 * The resolved configuration of one provider.
 */
export function resolvedProvider(key: PaymentProviderKey): ResolvedProvider | undefined {
  const definition = PROVIDER_DEFINITIONS.find((candidate) => candidate.key === key);
  return definition ? resolveProvider(definition) : undefined;
}

/**
 * Build the adapter for a definition.
 */
function buildAdapter(definition: ProviderDefinition): PaymentProviderAdapter {
  const resolved = resolveProvider(definition);

  switch (definition.key) {
    case 'mtn-momo':
      return createMtnAdapter(resolved);
    case 'airtel-money':
      return createAirtelAdapter(resolved);
    case 'bank':
      return createBankAdapter(resolved);
    case 'card':
      return createCardAdapter(resolved);
    case 'flutterwave':
      return createFlutterwaveAdapter(resolved);
  }
}
