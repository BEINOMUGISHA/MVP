#!/usr/bin/env node
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const root = new URL('.', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const repo = join(root, '..', '..');

function walk(dir, filter, out = []) {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    if (['node_modules', '.git', '_generated'].includes(entry.name)) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walk(full, filter, out);
    else if (filter(full)) out.push(full);
  }
  return out;
}

const GUARDS = [
  'requireUser',
  'requirePlatformReader',
  'requirePlatformPermission',
  'requireAgencyAccess',
  'requireMembership',
  'requirePermission',
  'requireSignedIn',
  'requireStaff',
  'requireMember',
  'requireOwner',
  'requireRole',
  'requirePlatformDecider',
  'requireLandlord',
  'requireTenant',
  'requireCustomer',
  'requireAgent',
  'requireManager',
  'requireAgencyRole',
  'requireSubscription',
  'requireEntitlement',
];

function readArgs(slice) {
  const names = [];
  const required = [];
  const argsAt = slice.indexOf('args:');
  if (argsAt === -1) return { names, required };
  const open = slice.indexOf('{', argsAt);
  if (open === -1) return { names, required };
  let depth = 0;
  let current = '';
  const entries = [];
  for (let i = open + 1; i < slice.length; i += 1) {
    const ch = slice[i];
    if ('{(['.includes(ch)) depth += 1;
    if ('})]'.includes(ch)) {
      depth -= 1;
      if (depth < 0) {
        entries.push(current);
        break;
      }
    }
    if (ch === ',' && depth === 0) {
      entries.push(current);
      current = '';
      continue;
    }
    current += ch;
  }
  for (const entry of entries) {
    const cleaned = entry
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/[^\n]*/g, '')
      .trim();
    if (!cleaned) continue;
    const named = cleaned.match(/^([A-Za-z_$][\w$]*)\s*:([\s\S]*)$/);
    if (named) {
      names.push(named[1]);
      if (!/optional\(/.test(named[2])) required.push(named[1]);
      continue;
    }
    const shorthand = cleaned.match(/^([A-Za-z_$][\w$]*)$/);
    if (shorthand) {
      names.push(shorthand[1]);
      required.push(shorthand[1]);
    }
  }
  return { names, required };
}

const convexDir = join(repo, 'convex');
const convexFiles = walk(convexDir, (f) => f.endsWith('.ts') && !f.endsWith('.d.ts'));
const functions = [];

for (const file of convexFiles) {
  const module = relative(convexDir, file).split(sep).join('/').replace(/\.ts$/, '');
  if (module.startsWith('test')) continue;
  const source = readFileSync(file, 'utf8');
  const decl =
    /export const (\w+) = (internalQuery|internalMutation|internalAction|query|mutation|action)\s*(\(|\{)/g;
  const marks = [];
  let m;
  while ((m = decl.exec(source)) !== null) {
    marks.push({
      name: m[1],
      kind: m[2],
      declEnd: m.index + m[0].length,
      objectForm: m[3] === '{',
    });
  }
  for (let i = 0; i < marks.length; i += 1) {
    const mark = marks[i];
    const next = marks[i + 1] ? marks[i + 1].index : source.length;
    const slice = source.slice(mark.declEnd, next);
    const handlerAt = mark.objectForm ? slice.indexOf('handler:') : 0;
    const body = handlerAt === -1 ? '' : slice.slice(handlerAt);
    const guards = GUARDS.filter((g) => new RegExp('\\b' + g + '\\s*\\(').test(body));
    const argsBlock = mark.objectForm ? readArgs(slice) : { names: [], required: [] };
    functions.push({
      module,
      name: mark.name,
      full: module + ':' + mark.name,
      kind: mark.kind,
      publicFacing: ['query', 'mutation', 'action'].includes(mark.kind),
      args: argsBlock.names,
      required: argsBlock.required,
      guards,
      guard: guards[0] ?? null,
      hasHandler: body.length > 0,
      bodyLength: body.length,
    });
  }
}

function routeOf(appDir, file) {
  const rel = relative(appDir, file).split(sep).join('/');
  let route = rel
    .replace(/\/page\.tsx$/, '')
    .replace(/\/route\.ts$/, '')
    .replace(/\/layout\.tsx$/, '')
    .replace(/\.(tsx|ts)$/, '');
  if (route === 'page' || route === 'route' || route === 'layout') route = '';
  const groups = [];
  route = route
    .split('/')
    .filter((segment) => {
      if (segment.startsWith('(') && segment.endsWith(')')) {
        groups.push(segment);
        return false;
      }
      return true;
    })
    .join('/');
  route = route.replace(/\/\[\.\.\.(\w+)\]/g, ':$1').replace(/\/\[(\w+)\]/g, ':$1');
  return { route: '/' + route, groups, file: rel };
}

const webAppDir = join(repo, 'apps', 'web', 'src', 'app');
const webPages = walk(webAppDir, (f) => f.endsWith('page.tsx')).map((f) => routeOf(webAppDir, f));
const webLayouts = walk(webAppDir, (f) => f.endsWith('layout.tsx')).map((f) =>
  routeOf(webAppDir, f),
);
const apiRoutes = walk(webAppDir, (f) => f.endsWith('route.ts')).map((f) => routeOf(webAppDir, f));

const AUTH_MARKERS = [
  { re: /redirect\(['"`]\/login/, tag: 'redirect-login' },
  { re: /redirect\(['"`]\/register/, tag: 'redirect-register' },
  { re: /getServerSession|readSession|getSession|cookies\(\)/, tag: 'session-read' },
  { re: /requireSession|requireUser|requireStaff/, tag: 'require-session' },
  { re: /hasPermission|canAccess|requirePermission|permission/i, tag: 'permission-check' },
  { re: /convex\(/, tag: 'convex-client' },
];

const webDetail = webPages.map((page) => {
  let source = '';
  try {
    source = readFileSync(join(webAppDir, page.file), 'utf8');
  } catch {}
  const markers = AUTH_MARKERS.filter((m) => m.re.test(source)).map((m) => m.tag);
  const isPublic = !/^\/(dashboard|admin)\b/.test(page.route);
  return { ...page, markers, isPublic };
});

const mobileAppDir = join(repo, 'apps', 'mobile', 'app');
const mobileRoutes = walk(mobileAppDir, (f) => f.endsWith('.tsx')).map((f) => {
  const rel = relative(mobileAppDir, f).split(sep).join('/');
  let route = rel
    .replace(/\.tsx$/, '')
    .replace(/\/(index|_layout)\.tsx$/, '')
    .replace(/\.native\.tsx$/, '');
  const groups = [];
  route = route
    .split('/')
    .filter((segment) => {
      if (segment.startsWith('(') && segment.endsWith(')')) {
        groups.push(segment);
        return false;
      }
      return true;
    })
    .join('/');
  route = route.replace(/\/\[\.\.\.(\w+)\]/g, ':$1').replace(/\/\[(\w+)\]/g, ':$1');
  return { route: '/' + route, groups, file: rel };
});

const schemaSource = readFileSync(join(convexDir, 'schema.ts'), 'utf8');
const literals = (block) =>
  [...block.matchAll(/v\.literal\(['"`]([^'"`]+)['"`]\)/g)].map((x) => x[1]);
const roleBlock = schemaSource.match(/const role = v\.union\(([\s\S]*?)\);/);
const roles = roleBlock ? literals(roleBlock[1]) : [];
const agencyRoleBlock = schemaSource.match(/const agencyRole = v\.union\(([\s\S]*?)\);/);
const agencyRoles = agencyRoleBlock ? literals(agencyRoleBlock[1]) : [];
const tables = [...schemaSource.matchAll(/^  (\w+): defineTable/gm)].map((x) => x[1]);

const out = {
  generatedAt: new Date().toISOString(),
  webPages: webDetail,
  webLayouts,
  apiRoutes,
  mobileRoutes,
  convexFunctions: functions,
  roles,
  agencyRoles,
  tables,
};
writeFileSync(join(repo, 'docs', 'QA', '.inventory.json'), JSON.stringify(out, null, 2), 'utf8');

console.log('web pages     :', webDetail.length);
console.log('api routes    :', apiRoutes.length);
console.log('mobile routes :', mobileRoutes.length);
console.log(
  'convex funcs  :',
  functions.length,
  'public:',
  functions.filter((f) => f.publicFacing).length,
);
console.log('unguarded pub :', functions.filter((f) => f.publicFacing && !f.guards.length).length);
