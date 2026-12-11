#!/usr/bin/env node
/**
 * Read the payment providers the deployed platform offers.
 *
 * The provider list is public by design - a visitor is told which ways to
 * pay - so it is read here rather than guessed at. What matters is the mode
 * beside each provider: a provider in live mode takes real money.
 */
const DEPLOYMENT = process.env.QA_DEPLOYMENT ?? 'https://necessary-panther-721.convex.cloud';

const response = await fetch(DEPLOYMENT + '/api/query', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ path: 'payments:listPaymentProviders', args: {} }),
});

const body = await response.json();
console.log('status:', body.status);
console.log('value:', JSON.stringify(body.value, null, 2));

const version = await fetch(DEPLOYMENT + '/api/version', { method: 'POST' });
console.log('version:', await version.text());
