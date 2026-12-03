# Troubleshooting

---

## Install

### `ERR_PNPM_IGNORED_BUILDS`

pnpm 12 blocks dependency build scripts until they are explicitly approved.
This project approves exactly one:

```yaml
# pnpm-workspace.yaml
allowBuilds:
  esbuild: true
```

If a new dependency needs a build script, review it, then add it to
`allowBuilds` — either as `true` to allow it or `false` to deny it.

### `ERR_PNPM_MINIMUM_RELEASE_AGE_VIOLATION`

pnpm 12 refuses packages published within its minimum release age, to reduce
the risk of installing a compromised release.

```yaml
minimumReleaseAgeExclude:
  - expo-server@58.1.1
```

Each entry pins one exact version that is already in the lockfile. When a
dependency resolves to a newer version, pnpm reports it and the entry is
updated. This is expected behaviour, not a failure to work around — review the
version before adding it.

The policy check takes a couple of minutes on a large lockfile, so
`pnpm install` is noticeably slower than it would be without it.

### `ERR_PNPM_OUTDATED_LOCKFILE`

The lockfile does not match `package.json`.

```bash
pnpm install --no-frozen-lockfile
```

If the lockfile is meant to be current, resolve the mismatch in a dedicated
commit rather than silently regenerating it.

### Peer dependency warnings

Two are expected and documented:

- **Tailwind CSS v4 and v3 both present** — the web app uses v4, the mobile
  app uses v3 because NativeWind 4 requires it. See
  [ADR-003](../architecture/decisions.md).
- **React version differences** — the web app uses React 19.3.1 and the mobile
  app React 19.3.0, matching each platform's SDK pin.

Anything else deserves a look.

---

## Build

### `Module not found: Can't resolve '@webinfo-net/shared'`

The shared package has not been built yet.

```bash
pnpm --filter @webinfo-net/shared build
```

Or build everything:

```bash
pnpm build
```

If it persists, check that the app's `package.json` lists the package under
`dependencies` with `workspace:*`, and that the import path matches the
package's `exports` map.

### `Type error: Property 'x' does not exist on type ...` in a shared package

The package's `.d.ts` files are stale. Rebuild it:

```bash
pnpm --filter @webinfo-net/shared build
```

### Metro cannot resolve a workspace package

pnpm links workspace packages with symlinks, and Metro needs to be told to
follow them. `apps/mobile/metro.config.js` must contain:

```js
config.resolver.unstable_enableSymlinks = true;
config.watchFolders = [workspaceRoot];
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(workspaceRoot, 'node_modules'),
];
```

### Tailwind classes are not applied on mobile

NativeWind needs three things in place:

1. `babel-preset-expo` configured with `jsxImportSource: 'nativewind'`.
2. The `nativewind/babel` preset registered.
3. `global.css` imported in `app/_layout.tsx`.

And `react-native-worklets/plugin` must be **last** in the Babel plugin list —
Reanimated 4 will fail at runtime otherwise.

### `react-native-worklets/plugin` not found

`react-native-worklets` is not installed. It is a dependency of the mobile app
and is pinned to the version Expo SDK 58 expects.

```bash
pnpm install --filter @webinfo-net/mobile
```

---

## Convex

### `convex dev` asks for a login every time

Your Convex session expired. Run `npx convex logout` and sign in again.

### `Cannot find module '../_generated/api'`

Codegen has not run for this deployment. `convex dev` generates it. The
repository's functions deliberately do **not** import from `_generated`, so
`pnpm typecheck` works without it.

### A query returns nothing after adding a table

A new table is only visible after the schema is pushed:

```bash
pnpm --filter @webinfo-net/web convex dev
```

### `ConvexError: You do not have permission to perform this action`

The signed-in user is not a member of the agency, or the membership is
inactive, or the role does not carry that permission. Check
`agentProfiles` for the user, and the matrix in
[../../SECURITY.md](../../SECURITY.md).

---

## TypeScript

### `Cannot find module '@webinfo-net/shared'` in an editor

The editor's TypeScript server has not picked up the built output. Run the
build once, then restart the TypeScript server.

### Types are correct in one app but not the other

The mobile app resolves `@/*` to the app root; the web app resolves `@/*` to
`src/*`. Check the `paths` entry in each `tsconfig.json`.

---

## Network

### Registry requests take ten seconds or more

The network's DNS resolver is timing out, or it is handing back a mix of fast
and dead CDN addresses.

```bash
nslookup registry.npmjs.org
```

Use the failover proxy:

```bash
node tools/doh-proxy.cjs --port 8888
export HTTPS_PROXY=http://127.0.0.1:8888 HTTP_PROXY=http://127.0.0.1:8888
pnpm install
```

It resolves over DNS-over-HTTPS and fails over between the returned addresses,
preferring the one that responds fastest.

The permanent fix for a workstation is to point the network adapter at
`8.8.8.8` and `1.1.1.1` instead of the router's resolver. That needs
administrator rights:

```bash
netsh interface ipv4 set dnsservers name="Wi-Fi" static 8.8.8.8 primary
netsh interface ipv4 add dnsservers name="Wi-Fi" 1.1.1.1 index=2
```

### `ECONNRESET` or `ETIMEDOUT` during a large install

Usually the same address-pool problem: the client picked a dead endpoint.
Run the install through the failover proxy above.

### `ENOTFOUND registry.npmjs.org`

DNS cannot resolve the registry at all. Check the network connection, then
try the proxy above.

---

## Reporting a problem

Include:

1. The command you ran and its full output.
2. `node --version`, `pnpm --version` and `git rev-parse --short HEAD`.
3. The workspace it failed in.
4. Whether it reproduces on a clean `pnpm install`.

Never include a `.env` file, an access token or a deployment key in a bug
report.
