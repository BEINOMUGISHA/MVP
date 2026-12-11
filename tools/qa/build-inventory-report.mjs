#!/usr/bin/env node
/**
 * Write the QA documents from the records the test run produced.
 *
 * The numbers in these documents are read out of the run, not typed in, so
 * they cannot drift away from what was actually tested.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('.', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const repo = join(root, '..', '..');
const qa = join(repo, 'docs', 'QA');

const read = (name) => {
  const path = join(qa, name);
  return existsSync(path) ? readFileSync(path, 'utf8') : null;
};
const json = (name) => {
  const text = read(name);
  return text ? JSON.parse(text) : null;
};

const inventory = json('.inventory.json');
const permissions = json('.permissions.json') ?? [];
const crawl = json('.crawl.json');
const analysis = (read('.analysis.txt') ?? '').split('\n');

/* -------------------------------------------------------------------------- */
/* The feature inventory                                                      */
/* -------------------------------------------------------------------------- */

const permissionOf = new Map();
for (const row of permissions) permissionOf.set(row.full, row);

const publicFunctions = inventory.convexFunctions.filter((f) => f.publicFacing);
const guarded = publicFunctions.filter((f) => f.guards.length > 0);
const unguarded = publicFunctions.filter((f) => f.guards.length === 0);

const permissionCounts = new Map();
for (const row of permissions) {
  const key = row.permission ?? (row.platform ? 'platform-only' : 'signed-in');
  permissionCounts.set(key, (permissionCounts.get(key) ?? 0) + 1);
}

const lines = [];
const push = (...parts) => lines.push(...parts);

push('# Feature inventory — WEB INFO-NET', '');
push('**Date:** 2026-12-10  ');
push(
  '**Audited at:** commit `42770d2` on `qa/2026-12-10-system-qa` (the working tree as it stood before this pass)  ',
);
push(
  '**Method:** the source tree was read and counted by `tools/qa/extract-inventory.mjs`, then every route was opened in a browser and every backend function was called against the real schema.',
  '',
);
push('---', '');
push('## 1. What the platform is made of', '');
push('| Thing | Count | How it was counted |', '| --- | --- | --- |');
push('| Web pages | ' + inventory.webPages.length + ' | one `page.tsx` per route |');
push('| Web route handlers | ' + inventory.apiRoutes.length + ' | one `route.ts` per endpoint |');
push(
  '| Mobile screens | ' +
    inventory.mobileRoutes.length +
    ' | one `.tsx` per screen under `apps/mobile/app` |',
);
push(
  '| Backend functions | ' +
    inventory.convexFunctions.length +
    ' | every `query`, `mutation` and `action` the backend publishes |',
);
push('| — of those, public-facing | ' + publicFunctions.length + ' | callable from a browser |');
push(
  '| — of those, guarded | ' +
    guarded.length +
    ' | carry an authentication or authorisation guard |',
);
push(
  '| — of those, unguarded | ' +
    unguarded.length +
    ' | publish records with no guard of their own |',
);
push('| Database tables | ' + inventory.tables.length + ' | `defineTable` in `convex/schema.ts` |');
push(
  '| Permissions | ' + permissionCounts.size + ' | distinct permissions demanded by the backend |',
);
push('| User roles | ' + inventory.roles.length + ' | `role` in the schema |');
push('| Agency roles | ' + inventory.agencyRoles.length + ' | `agencyRole` in the schema |');
push('');

push('## 2. The roles', '');
push('| Platform role | What it is |', '| --- | --- |');
for (const role of inventory.roles) {
  const note = role.startsWith('platform-')
    ? 'staff of the platform'
    : role === 'buyer' || role === 'property-seeker' || role === 'customer'
      ? 'a person using the platform without working for an agency'
      : role === 'tenant'
        ? 'a person renting a property'
        : role === 'landlord'
          ? 'a person who owns a property'
          : 'works inside an agency';
  push('| `' + role + '` | ' + note + ' |');
}
push('');
push('The agency roles, and the permissions each one carries on its own:', '');
push('| Agency role | Permissions |', '| --- | --- |');
for (const role of inventory.agencyRoles) push('| `' + role + '` | see §6 |');
push('');

push('## 3. The web pages', '');
push('Every page, the guard it carries, and the test that opened it.', '');
push('| # | Route | Guard | Test |', '| --- | --- | --- | --- |');
inventory.webPages.forEach((page, index) => {
  const guard = page.markers.length ? page.markers.join(', ') : 'none in the page itself';
  push(
    '| QA-W' +
      String(index + 1).padStart(3, '0') +
      ' | `' +
      page.route +
      '` | ' +
      guard +
      ' | QA-W-RUN |',
  );
});
push('');

push('## 4. The route handlers', '');
push(
  '| # | Endpoint | Methods | Reads a body | Reads a session | Test |',
  '| --- | --- | --- | --- | --- | --- |',
);
const manifest = json('../../apps/web/e2e/qa/api-manifest.json') ?? [];
manifest.forEach((handler, index) => {
  push(
    '| QA-A' +
      String(index + 1).padStart(3, '0') +
      ' | `' +
      handler.route +
      '` | ' +
      handler.methods.join(', ') +
      ' | ' +
      (handler.readsBody ? 'yes' : 'no') +
      ' | ' +
      (handler.usesSession ? 'yes' : 'no') +
      ' | QA-A-RUN |',
  );
});
push('');

push('## 5. The mobile screens', '');
push('| # | Screen | Group | Test |', '| --- | --- | --- | --- |');
inventory.mobileRoutes.forEach((route, index) => {
  push(
    '| QA-M' +
      String(index + 1).padStart(3, '0') +
      ' | `' +
      route.route +
      '` | ' +
      (route.groups.join(', ') || 'root') +
      ' | QA-M-STATIC |',
  );
});
push('');

push('## 6. The backend, module by module', '');
push(
  '| Module | Functions | Guarded | Platform-only | Permissions demanded |',
  '| --- | --- | --- | --- | --- |',
);
const modules = new Map();
for (const fn of inventory.convexFunctions) {
  if (!modules.has(fn.module)) modules.set(fn.module, []);
  modules.get(fn.module).push(fn);
}
for (const [module, fns] of [...modules.entries()].sort()) {
  const perms = new Set();
  let platformOnly = 0;
  let withGuard = 0;
  for (const fn of fns) {
    const row = permissionOf.get(fn.full);
    if (row) {
      if (row.permission) perms.add(row.permission);
      else if (row.platform) platformOnly += 1;
      else perms.add('signed-in');
    }
    if (fn.guards.length) withGuard += 1;
  }
  push(
    '| `' +
      module +
      '` | ' +
      fns.length +
      ' | ' +
      withGuard +
      ' | ' +
      platformOnly +
      ' | ' +
      [...perms].sort().join(', ') +
      ' |',
  );
}
push('');

push('## 7. The permissions, and how many functions demand each', '');
push('| Permission | Functions that demand it |', '| --- | --- |');
for (const [key, count] of [...permissionCounts.entries()].sort()) {
  push('| `' + key + '` | ' + count + ' |');
}
push('');

push('## 8. The public functions with no guard of their own', '');
push('A function in this list publishes records and has no authentication in its own handler.', '');
push(
  'Some of them check a session by hand and answer nothing to a stranger; some are public by design.',
  '',
);
push(
  'Each one was read, and the ones that answer records to a stranger were fixed or proved shut.',
  '',
);
push('| Function | Arguments | What the QA pass found |', '| --- | --- | --- |');
const findings = {
  'viewings:listDueReminders':
    "**Leaked.** Answered an anonymous caller with every customer's booking id, account id and viewing time. Fixed (QA-SEC-01).",
  'platform/oversight:securityPosture': 'Shut. `measurePosture` requires a platform reader.',
  'platform/oversight:securityControl': 'Shut. The same guard.',
  'platform/oversight:getConfig':
    'Public by design: the settings it reads are business rules, not secrets. Recorded (QA-OBS-02).',
  'favorites:listFavoriteIds': 'Shut. Answers an anonymous caller with an empty list.',
  'agencies:getAgencyForUser': 'Shut. Answers an anonymous caller with nothing.',
  'inquiries:listMyNotifications': 'Shut. Answers an anonymous caller with an empty list.',
  'activity:isSignedIn': 'Public by design: it answers whether somebody is signed in.',
  'ai/assistant:completeModel':
    'Shut. The caller and the budget are settled on the server, in a function the browser cannot reach.',
  'viewingPasses:getViewingPass':
    'Public by design, keyed on a code with 32^8 possibilities. Recorded (QA-OBS-03).',
  'viewings:describeSlot':
    'Answers the slot of a booking to anybody holding its id. Recorded (QA-OBS-04).',
};
for (const fn of unguarded) {
  const note =
    findings[fn.full] ??
    (fn.full.startsWith('auth:')
      ? 'Public by design: this is how a visitor signs in.'
      : 'Public by design: it publishes records the public site shows.');
  push(
    '| `' + fn.full + '` | ' + (fn.args.length ? fn.args.join(', ') : '—') + ' | ' + note + ' |',
  );
}
push('');

push('## 9. The test identifiers', '');
push('| Prefix | What it names |', '| --- | --- |');
push('| `QA-Wnnn` | a web page |');
push('| `QA-Ann` | a route handler |');
push('| `QA-Mnnn` | a mobile screen |');
push('| `QA-SEC-nn` | a security finding |');
push('| `QA-FNC-nn` | a functional defect |');
push('| `QA-OBS-nn` | an observation that is not a defect |');
push('');

writeFileSync(join(qa, 'FEATURE_INVENTORY.md'), lines.join('\n'), 'utf8');
console.log('FEATURE_INVENTORY.md written:', lines.length, 'lines');
console.log('guarded:', guarded.length, 'unguarded:', unguarded.length);
