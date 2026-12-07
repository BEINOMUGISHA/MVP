# WEB INFO-NET — Design System

The complete visual language of the product: brand, tokens, typography and
every reusable component.

| Fact               | Detail                                                                            |
| ------------------ | --------------------------------------------------------------------------------- |
| Source of truth    | [`packages/design-tokens/src/tokens.ts`](../packages/design-tokens/src/tokens.ts) |
| Live specification | `/design-system` in the web app                                                   |
| Generated CSS      | `packages/design-tokens/dist/tokens.css` (Tailwind v4 `@theme`)                   |
| Mobile preset      | `packages/design-tokens/dist/tailwind-preset.json` (Tailwind v3)                  |
| Web components     | `apps/web/src/components/ui/*`                                                    |
| Brand assets       | `apps/web/src/components/brand/logo.tsx`, `apps/web/public/brand/`                |
| Previews           | [`screenshots/`](./screenshots)                                                   |
| Scale              | 207 CSS variables · 18 UI primitives · 5 breakpoints (mobile-first)               |

> **Rule.** Never hard-code a colour, radius, spacing value or type size in an
> application. Change it in `tokens.ts` and both platforms follow. If a value
> is not in the token set, it does not belong in the UI.

---

## 1. Brand

### Positioning

A premium, trustworthy, modern Ugandan real estate technology company. The
interface should feel like a back office that happens to be beautiful — calm,
precise, and confident. It is not a consumer marketplace clone and it is not a
generic admin template.

### Personality

Premium · Minimalist · Professional · Trustworthy · Spacious · Mobile-first ·
Visually attractive · Easy to navigate.

### The mark

A gold roofline drawn over a white `W` monogram, set in a deep emerald tile.

- **Roofline** — the property signifier.
- **`W`** — the brand signifier (Web Info-Net).
- **Emerald tile** — the brand spine; it makes the mark recognisable at a
  glance in a list of agency logos.

It is built from three strokes and two fills, so it stays legible down to
16 pixels. The favicon (`apps/web/src/app/icon.svg`) uses a bolder stroke
weight for that size.

### Lockups

| Lockup                | Use                                                   |
| --------------------- | ----------------------------------------------------- |
| `Logo`                | Public header, sign-in, empty states, invoice footers |
| `Logo tone="inverse"` | Emerald and photographic surfaces                     |
| `LogoMark`            | Favicons, app icons, avatar fallbacks                 |
| `Wordmark`            | Wherever the brand is named but the mark is redundant |

Descriptor line: **PROPERTY AGENCY & MANAGEMENT** — set in uppercase with
`0.16em` tracking, `Manrope` Semibold, at 8–10px.

---

## 2. Colour

### Brand anchor colours

| Role           | Hex       | Token            |
| -------------- | --------- | ---------------- |
| Deep emerald   | `#123B31` | `emerald.900`    |
| Action green   | `#16A34A` | `green.600`      |
| Warm gold      | `#D6A84F` | `gold.500`       |
| Background     | `#F4F6F5` | `surface.canvas` |
| White          | `#FFFFFF` | `surface.card`   |
| Primary text   | `#17231F` | `ink.900`        |
| Secondary text | `#64748B` | `ink.500`        |

### Palettes

Four families, 10 shades each.

| Family    | Role                                                                  |
| --------- | --------------------------------------------------------------------- |
| `emerald` | Brand spine — surfaces, headings, navigation, dark backgrounds        |
| `green`   | Action — calls to action, positive momentum, success states           |
| `gold`    | Premium accent — agency tiers, highlights. Never a bulk surface       |
| `ink`     | Neutral ramp — text, borders, muted surfaces. Green-tinted, not slate |

### Surfaces

| Token             | Hex       | Use                                    |
| ----------------- | --------- | -------------------------------------- |
| `surface.canvas`  | `#F4F6F5` | Application background                 |
| `surface.card`    | `#FFFFFF` | Cards, popovers, sheets                |
| `surface.subtle`  | `#F7F9F9` | Secondary regions inside a card        |
| `surface.line`    | `#DEE5E5` | Hairlines and dividers                 |
| `surface.inverse` | `#123B31` | Dark banners and the dashboard sidebar |

### Semantic colour

Semantic colour never replaces emerald for structure — it only reports state.

| Token     | Light     | Default   | Dark      |
| --------- | --------- | --------- | --------- |
| `success` | `#DCFCE7` | `#16A34A` | `#15803D` |
| `warning` | `#FAF0D8` | `#B98F3E` | `#977034` |
| `danger`  | `#FEE2E2` | `#DC2626` | `#991B1B` |
| `info`    | `#DBEAFE` | `#2563EB` | `#1D4ED8` |

### Usage rules

1. **Emerald is structure.** Headers, navigation, primary surfaces.
2. **Green is momentum.** One action-green button per screen, maximum. If
   everything is urgent, nothing is.
3. **Gold is a highlight.** Badges, premium tiers, the favicon tick. Never a
   large fill — it vibrates against emerald.
4. **Ink is content.** All body copy sits on `ink.900` or `ink.500`; nothing
   else.
5. Contrast: body text on canvas is at least 7:1, secondary text at least
   4.5:1.

---

## 3. Typography

| Family  | Role                                               |
| ------- | -------------------------------------------------- |
| Manrope | Headings, numerals in hero moments, brand wordmark |
| Inter   | Body copy, labels, forms, data tables              |

Both are variable (Manrope 200–800, Inter 100–900).

### Provisioning

`apps/web/src/app/globals.css` declares `@font-face` rules that list `local()`
first and then a self-hosted `url()` fallback:

```css
src:
  local('Manrope'),
  local('Manrope-Regular'),
  url('/fonts/Manrope-Variable.woff2') format('woff2');
```

To activate the webfonts, drop these two files into `apps/web/public/fonts/`:

- `Manrope-Variable.woff2`
- `Inter-Variable.woff2`

If the files are absent the request 404s and the browser falls through to the
next family in the stack, so the interface never breaks and the build never
fails. This is deliberate — the design must render correctly in an offline
environment.

### The scale

Sizes are fluid (`clamp()`) between mobile and desktop, so headings scale with
the viewport instead of jumping at a breakpoint. The Tailwind utility
`text-<name>` carries size, leading, tracking and weight together.

| Token        | Size (mobile → desktop) | Leading | Weight | Tracking | Family  |
| ------------ | ----------------------- | ------- | ------ | -------- | ------- |
| `display`    | 34px → 56px             | 1.04    | 800    | -0.032em | Manrope |
| `display-sm` | 28px → 40px             | 1.08    | 800    | -0.028em | Manrope |
| `h1`         | 30px → 40px             | 1.12    | 800    | -0.024em | Manrope |
| `h2`         | 24px → 30px             | 1.18    | 700    | -0.020em | Manrope |
| `h3`         | 19px → 22px             | 1.25    | 700    | -0.014em | Manrope |
| `h4`         | 18px                    | 1.30    | 700    | -0.012em | Manrope |
| `h5`         | 16px                    | 1.35    | 600    | -0.008em | Manrope |
| `h6`         | 14px                    | 1.40    | 700    | 0.010em  | Manrope |
| `body-lg`    | 16px → 17px             | 1.65    | 400    | -0.006em | Inter   |
| `body`       | 15px                    | 1.65    | 400    | -0.005em | Inter   |
| `body-sm`    | 14px                    | 1.60    | 400    | -0.003em | Inter   |
| `label`      | 13px                    | 1.45    | 500    | -0.002em | Inter   |
| `caption`    | 12px                    | 1.45    | 500    | 0.002em  | Inter   |
| `overline`   | 11px                    | 1.35    | 700    | 0.100em  | Inter   |

---

## 4. Spacing & sizing

A **4px base unit** (`--spacing: 0.25rem`) keeps every gap on the same rhythm.
Tailwind v4 derives the whole scale from it, so `p-4` is 16px.

### Layout tokens

| Token                  | Value           | Use                         |
| ---------------------- | --------------- | --------------------------- |
| `layout.container`     | 80rem           | Page content width          |
| `layout.prose`         | 44rem           | Readable text column        |
| `layout.gutter`        | 1.25/2/2.5/3rem | Page gutter per breakpoint  |
| `layout.section`       | 3.5/4.5/6rem    | Vertical section rhythm     |
| `layout.card-padding`  | 1/1.25/1.5rem   | Card interior               |
| `layout.header-height` | 4.5rem          | Sticky header               |
| `layout.sidebar-width` | 17rem           | Dashboard sidebar           |
| `layout.touch-target`  | 2.75rem         | Minimum mobile touch target |

### Breakpoints

| Name | Width  | Layout                                          |
| ---- | ------ | ----------------------------------------------- |
| sm   | 640px  | Two-column grids, sidebar collapses             |
| md   | 768px  | Navigation switches from drawer to inline       |
| lg   | 1024px | Fixed dashboard sidebar, top-bar search appears |
| xl   | 1280px | Maximum container width                         |
| 2xl  | 1536px | Same as `xl` — the container caps at 80rem      |

The system is mobile-first: every layout starts at the phone size and adds
structure as the viewport grows.

---

## 5. Border radius

12px is the default control radius — soft enough to feel premium, tight
enough to avoid the bubbly consumer-app look.

| Token         | Value    | Use                               |
| ------------- | -------- | --------------------------------- |
| `radius-none` | 0px      | Square edges, table dividers      |
| `radius-xs`   | 0.25rem  | 4px — inline code                 |
| `radius-sm`   | 0.375rem | 6px — small chips                 |
| `radius-md`   | 0.5rem   | 8px — small buttons               |
| `radius-lg`   | 0.75rem  | 12px — **default control radius** |
| `radius-xl`   | 1rem     | 16px — large cards, dialogs       |
| `radius-2xl`  | 1.25rem  | 20px — property cards             |
| `radius-3xl`  | 1.5rem   | 24px — mobile bottom sheet        |
| `radius-4xl`  | 2rem     | 32px — decorative panels          |
| `radius-full` | 9999px   | Avatars, badges, pills            |

---

## 6. Shadows

Shadows are tinted with the brand emerald (`rgb(10 35 28 / …)`) rather than
neutral black, so lifted surfaces stay part of the same world as the canvas.

| Token                  | Use                                          |
| ---------------------- | -------------------------------------------- |
| `shadow-xs`            | Hairline lift — outline buttons, small cards |
| `shadow-sm`            | Resting cards                                |
| `shadow-md`            | Hovered cards                                |
| `shadow-lg`            | Dropdowns, toasts, lifted property cards     |
| `shadow-xl`            | Dialogs                                      |
| `shadow-2xl`           | Reserved for the highest layers              |
| `shadow-focus`         | Focus halo — action green                    |
| `shadow-focus-inverse` | Focus halo on emerald surfaces               |

---

## 7. Motion

| Token              | Value                          | Use                      |
| ------------------ | ------------------------------ | ------------------------ |
| `duration.instant` | 80ms                           | Press feedback           |
| `duration.fast`    | 140ms                          | Hover, small transitions |
| `duration.base`    | 200ms                          | Panels, dropdowns        |
| `duration.slow`    | 320ms                          | Dialogs, drawers         |
| `duration.slower`  | 520ms                          | Page-level reveals       |
| `ease.standard`    | cubic-bezier(0.2,0,0,1)        | Default                  |
| `ease.entrance`    | cubic-bezier(0,0,0.2,1)        | Elements arriving        |
| `ease.exit`        | cubic-bezier(0.4,0,1,1)        | Elements leaving         |
| `ease.spring`      | cubic-bezier(0.34,1.56,0.64,1) | Playful accents          |

Movement explains a change; it never decorates.

---

## 8. Components

All primitives live in `apps/web/src/components/ui/`.

### Button — `ui/button.tsx`

Variants map to **intent**, not colour.

| Variant     | Intent                                           | Colour              |
| ----------- | ------------------------------------------------ | ------------------- |
| `primary`   | The brand default — sign in, publish, save       | `emerald.900`       |
| `action`    | Conversion moments — get started, book a viewing | `green.600`         |
| `gold`      | Premium tiers and highlights                     | `gold.500`          |
| `outline`   | Quiet secondary actions on light surfaces        | White + border      |
| `secondary` | Neutral fill                                     | `ink.100`           |
| `ghost`     | Tertiary actions inside dense layouts            | Transparent         |
| `link`      | Inline navigation                                | Emerald, underlined |
| `danger`    | Destructive confirmation                         | `danger`            |

Sizes: `xs` (32px), `sm` (36px), `md` (44px), `lg` (48px), `xl` (56px),
`icon` / `icon-sm` / `icon-lg`.

States: `loading` shows a spinner and holds the label width; `disabled` drops
to 55% opacity and removes its shadow.

**Constraint:** a screen shows at most one `action` button.

### Form fields — `ui/input.tsx`, `ui/field.tsx`, `ui/toggle.tsx`

- Every control is 44px tall so stacked forms align.
- `Field` wires label, hint and error to the control through `aria-describedby`
  and `aria-invalid`.
- `Input` supports `prefix`/`suffix` adornments — e.g. a `UGX` prefix on rent.
- Error state switches the border to `danger` and adds a soft ring.
- `Checkbox` and `Switch` are real form controls that submit and expose state
  through `aria-checked`.

### Dropdowns — `ui/select.tsx`, `ui/dropdown-menu.tsx`

- **Select** is a native `<select>`: on mobile it opens the OS picker, which is
  what Android users expect, and it works in forms without JavaScript.
- **DropdownMenu** is a custom menu handling outside pointer, `Escape`, arrow
  keys, `Home`/`End`, and focus restoration to the trigger.

### Cards — `ui/card.tsx`, `property/property-card.tsx`, `dashboard/stat-card.tsx`

- **Card** — hairline border, soft emerald shadow, 20px radius.
- **PropertyCard** — the price is the loudest element; exactly one badge sits
  on the image (the verification state); the agency is always named, because
  trust travels with the listing. Variants: `grid` and `row`.
- **StatCard** — one headline number with a calm trend signal beneath it. The
  card itself is never tinted.
- **DashboardCard** — a titled panel with an optional header action; `flush`
  lets tables bleed to the edge.

### Navigation — `layout/site-header.tsx`, `layout/app-shell.tsx`

- One nav model (`layout/nav-config.ts`) drives the public header, the
  dashboard sidebar and the mobile tab bar, so a route never appears in one
  surface and not the other.
- The public header is light and translucent; the dashboard sidebar is deep
  emerald, because a signed-in workspace should feel like a back office.
- On phones the public navigation collapses into a right-hand slide-over, and
  the workspace gets a bottom tab bar.

### Dialogs — `ui/dialog.tsx`

Built on the native `<dialog>` element, so focus trapping, `Escape` handling
and inert background content come from the platform. On phones the dialog is
a bottom sheet; from `sm` up it is a centred panel.

### Notifications — `ui/toast.tsx`

Toasts carry confirmations and background events. Successes fade after 5s;
errors stay until dismissed. The region is an `aria-live="polite"` container,
with `role="alert"` for danger.

### Loading — `ui/skeleton.tsx`

Skeletons mirror the shape of the content they replace — `SkeletonPropertyCard`,
`SkeletonStatCard`, `SkeletonTableRow`, `SkeletonText` — so the page does not
jump when the data lands.

### Empty & error states — `ui/states.tsx`

- **EmptyState** — says what belongs here, why it is missing, and offers one
  obvious next step. It is a design opportunity, not an apology.
- **ErrorState** — tinted with the danger colour, states plainly that the
  request did not succeed, always offers a retry, and can reveal technical
  detail behind a disclosure.

### Other primitives

`Badge`, `Avatar` (deterministic initials tint, optional verification tick),
`Tabs`, `Progress`, `Table`, `Separator`, `Tooltip`, `Skeleton`.

---

## 9. Accessibility

- One focus ring across the whole product: emerald border plus a 3px action
  green halo. Never removed, only restyled.
- Every interactive element is reachable and operable by keyboard.
- Icon-only controls carry an `aria-label`.
- Colour is never the only signal — badges carry text, trends carry an arrow
  and a percentage, progress bars carry a numeric value.
- Dialogs use the native element, so background content is inert while open.

---

## 10. Working with the system

```bash
# Rebuild the token CSS after editing tokens.ts
pnpm --filter @webinfo-net/design-tokens build

# Type-check and lint
pnpm --filter @webinfo-net/web typecheck
pnpm --filter @webinfo-net/web lint
```

Adding a component means adding it to `apps/web/src/components/ui/`, giving it
a doc comment that states its behaviour contract, and showing it on
`/design-system`.

### Reviewing the system

The gallery supports two query parameters:

| Parameter                        | Behaviour                                                |
| -------------------------------- | -------------------------------------------------------- |
| `/design-system?section=buttons` | Deep-links to a section and scrolls to it.               |
| `/design-system?only=buttons`    | Renders that section alone, with the page chrome hidden. |

`?only=` is what the screenshot pipeline uses: it makes every capture
deterministic, because the section starts at the top of the page and no
scrolling is involved.

```bash
# Regenerate every preview (needs the dev server running)
bash tools/capture-design-system.sh
```

The captures land in [`screenshots/`](./screenshots) — one viewport-sized image
per section, at desktop (1440), tablet (834) and mobile (390) widths.

### Responsive check

`apps/web/public/__qa/responsive-check.html` loads every route in a
same-origin iframe at nine viewport widths and reports horizontal overflow —
the most common responsive defect. Open it with the dev server running:

```
http://localhost:3000/__qa/responsive-check.html
```

It is an internal QA harness; remove the folder before the public launch.
