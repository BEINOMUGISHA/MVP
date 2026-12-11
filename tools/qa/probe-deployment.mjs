#!/usr/bin/env node
/**
 * Probe the deployed backend, read-only.
 *
 * Nothing here writes: the deployment belongs to the platform, and a test
 * that creates accounts, bookings or payments on it would be a change to
 * somebody's production data. Every call below is a query with no arguments
 * that any visitor may make.
 */
const DEPLOYMENT = process.env.QA_DEPLOYMENT ?? 'https://necessary-panther-721.convex.cloud';

const PROBES = [
  { name: 'the payment providers the platform offers', path: 'payments:listPaymentProviders' },
  { name: 'the public headline numbers', path: 'properties:getPublicStats' },
  { name: 'the published agencies', path: 'agencies:listAgencies' },
  { name: 'the platform security posture', path: 'platform/oversight:securityPosture' },
  { name: 'the reminders that are due', path: 'viewings:listDueReminders' },
  { name: 'the viewing pass catalogue', path: 'viewingPackages:listCatalogue' },
];

const results = [];

for (const probe of PROBES) {
  try {
    const response = await fetch(DEPLOYMENT + '/api/query', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ path: probe.path, args: {} }),
    });

    const body = await response.json();
    const status = body.status ?? 'unknown';
    const message = String(body.errorMessage ?? '').slice(0, 160);

    let shape = '';
    if (status === 'success') {
      const value = body.value;
      shape = Array.isArray(value)
        ? 'array of ' + value.length
        : typeof value === 'object' && value !== null
          ? 'object with ' + Object.keys(value).length + ' keys'
          : typeof value;
      if (probe.path === 'payments:listPaymentProviders' && Array.isArray(value)) {
        shape = value.map((entry) => entry.id + '=' + entry.mode).join(', ');
      }
      if (probe.path === 'viewings:listDueReminders' && Array.isArray(value)) {
        shape = 'array of ' + value.length + ' reminders';
        if (value.length) {
          shape += ' with fields ' + Object.keys(value[0]).join(',');
        }
      }
    }

    results.push({ probe: probe.name, path: probe.path, status, message, shape });
  } catch (error) {
    results.push({
      probe: probe.name,
      path: probe.path,
      status: 'unreachable',
      message: String(error.message),
    });
  }
}

const lines = ['deployment: ' + DEPLOYMENT];
for (const result of results) {
  lines.push('--- ' + result.probe + ' (' + result.path + ')');
  lines.push('    status: ' + result.status);
  if (result.shape) lines.push('    shape:  ' + result.shape);
  if (result.message) lines.push('    said:   ' + result.message);
}
console.log(lines.join('\n'));
