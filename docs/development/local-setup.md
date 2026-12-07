# Local setup

---

## 1. Prerequisites

| Tool    | Version                     | Install                                                       |
| ------- | --------------------------- | ------------------------------------------------------------- |
| Node.js | ≥ 20.19, 22 LTS recommended | [nodejs.org](https://nodejs.org)                              |
| pnpm    | 12.25.1                     | `corepack enable && corepack prepare pnpm@12.25.1 --activate` |
| Git     | ≥ 2.30                      | [git-scm.com](https://git-scm.com)                            |

Verify:

```bash
node --version   # v20.19.0 or newer
pnpm --version   # 12.25.1
git --version
```

> If `corepack enable` fails with a permission error on Windows, install pnpm
> through npm instead: `npm install -g pnpm@12.25.1`.

---

## 2. Install

```bash
git clone <repository-url>
cd web-info-net
pnpm install
```

pnpm links the workspace packages automatically. There is no second install
step for the apps.

---

## 3. Configure the environment

```bash
cp .env.example .env.local              # reference for every variable
cp apps/web/.env.local.example apps/web/.env.local
cp apps/mobile/.env.example apps/mobile/.env
```

Fill in the Convex deployment URL once you have run `convex dev` in step 4.

---

## 4. Start the backend

```bash
pnpm --filter @webinfo-net/web convex dev
```

The first run asks you to sign in to Convex and creates a project. It then:

- Writes `convex/.env.local` with the deployment name and admin key.
- Writes `NEXT_PUBLIC_CONVEX_URL` into `apps/web/.env.local`.
- Starts a local development server that pushes your functions and schema.

Keep it running in its own terminal.

---

## 5. Run the apps

```bash
pnpm dev:web       # http://localhost:3000
pnpm dev:mobile    # Expo dev server — scan the QR code with Expo Go
```

---

## 6. Verify the setup

```bash
pnpm typecheck     # TypeScript across every workspace
pnpm lint          # ESLint across every workspace
pnpm format:check  # Prettier
pnpm test          # The backend test suite
pnpm build         # Production builds of the web and mobile apps
```

All five should pass on a clean checkout.

---

## 7. The browser tests

The browser suite drives a real Chromium against a production build of the
site. The browser has to be downloaded once:

```bash
pnpm --filter @webinfo-net/web exec playwright install chromium
```

```bash
pnpm test:e2e            # The whole suite, on a desktop and on a phone
pnpm test:performance    # Just the page budgets
```

The suite builds the site, starts it, and drives it. It does not need the
backend: the site falls back to its own fixtures when no Convex deployment
is configured, and the tests run against those, which makes them
deterministic and offline.

**If the browser cannot be downloaded** — a blocked CDN, a restricted
network — and a Chromium is already on the machine, point the tests at it:

```bash
PLAYWRIGHT_CHROMIUM_PATH=/path/to/chrome pnpm test:e2e
```

---

## Native builds

The JavaScript workflow does not need Android Studio or Xcode. They are
required only to produce native binaries:

```bash
pnpm --filter @webinfo-net/mobile android   # requires Android Studio + JDK 17
pnpm --filter @webinfo-net/mobile ios       # requires macOS + Xcode 16+
```

---

## Editor setup

The repository includes `.vscode/` recommendations. The important ones:

- **TypeScript**: use the workspace TypeScript (`5.9.3`), not a globally
  installed one.
- **ESLint**: enable `eslint.flatConfig` in the ESLint extension — ESLint 9
  uses flat config.
- **Tailwind CSS IntelliSense**: point it at `apps/web/src/app/globals.css`
  for the web app and `apps/mobile/tailwind.config.js` for the mobile app.

---

## A slow registry

Some networks route DNS through a resolver that times out, or hand out a mix
of fast and dead CDN addresses. Either one makes `pnpm install` crawl.

```bash
nslookup registry.npmjs.org
```

`tools/doh-proxy.cjs` resolves over DNS-over-HTTPS and fails over between the
returned addresses:

```bash
node tools/doh-proxy.cjs --port 8888

export HTTPS_PROXY=http://127.0.0.1:8888 HTTP_PROXY=http://127.0.0.1:8888
pnpm install
```

It is a local convenience only — no part of the application depends on it.
The permanent fix for a workstation is to point the network adapter at
`8.8.8.8` and `1.1.1.1` instead of the router's resolver.
