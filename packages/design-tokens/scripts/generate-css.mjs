/**
 * Generates `dist/tokens.css` — a Tailwind CSS v4 `@theme` block — from the
 * typed token objects in `src/tokens.ts`.
 *
 * The output uses Tailwind's own namespaces (`--color-*`, `--radius-*`,
 * `--breakpoint-*`, …). Tailwind emits those custom properties into `:root`,
 * so they are also readable at runtime — for example from an inline style.
 *
 * Values are written literally rather than as `var()` references on purpose:
 * Tailwind turns breakpoint variables into `@media (width >= …)` rules, and
 * a media query cannot contain a `var()`.
 *
 * Run with: node scripts/generate-css.mjs   (invoked by `pnpm build`)
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const distDir = resolve(here, '..', 'dist');

// On Windows an absolute path is not a valid ESM specifier — it has to be a
// `file://` URL.
const importDist = (file) => import(pathToFileURL(resolve(distDir, file)).href);

const { designTokens } = await importDist('tokens.js');

const {
  palette,
  surface,
  semanticColors,
  typography,
  spacing,
  layout,
  radii,
  shadows,
  motion,
  zIndex,
  breakpoints,
} = designTokens;

/** Tailwind v4 theme variables, emitted into `@theme`. */
const lines = [];

const push = (name, value) => {
  lines.push(`  ${name}: ${value};`);
};

/**
 * Tailwind v4 namespaced variables cannot contain a literal dot, so
 * `1.5` has to be escaped as `1\.5`.
 */
const escapeKey = (key) => key.replace(/\./g, '\\.');

// --- Colours ---------------------------------------------------------------

for (const [family, shades] of Object.entries(palette)) {
  for (const [shade, value] of Object.entries(shades)) {
    push(`--color-${family}-${shade}`, value);
  }
}

// Flat application chrome (canvas, card, hairline…).
for (const [name, value] of Object.entries(surface)) {
  push(`--color-surface-${name}`, value);
}

for (const [name, value] of Object.entries(semanticColors)) {
  push(`--color-${name}-light`, value.light);
  push(`--color-${name}`, value.DEFAULT);
  push(`--color-${name}-dark`, value.dark);
}

// --- Spacing ---------------------------------------------------------------
//
// Tailwind CSS v4 derives the whole spacing scale from a single `--spacing`
// base unit, so `p-4` is `4 × 0.25rem`. Only values that are not a multiple of
// the base need their own variable (`px`; the half steps are covered by v4's
// fractional multipliers).

const SPACING_BASE = '0.25rem';

push('--spacing', SPACING_BASE);
push('--spacing-px', spacing.px);

// --- Layout rhythm ---------------------------------------------------------
//
// Named layout tokens keep the page rhythm on a shared cadence instead of
// every component inventing its own gutters and section padding.

const flattenLayout = (value, prefix) => {
  if (typeof value === 'string') {
    push(`--${prefix}`, value);
    return;
  }
  for (const [key, nested] of Object.entries(value)) {
    flattenLayout(nested, `${prefix}-${escapeKey(key)}`);
  }
};

flattenLayout(layout.container, 'layout-container');
flattenLayout(layout.gutter, 'layout-gutter');
flattenLayout(layout.prose, 'layout-prose');
flattenLayout(layout.headerHeight, 'layout-header-height');
flattenLayout(layout.sidebarWidth, 'layout-sidebar-width');
flattenLayout(layout.touchTarget, 'layout-touch-target');
flattenLayout(layout.section, 'layout-section');
flattenLayout(layout.cardPadding, 'layout-card-padding');

// --- Radii -----------------------------------------------------------------

for (const [key, value] of Object.entries(radii)) {
  push(`--radius-${escapeKey(key)}`, value);
}

// --- Typography ------------------------------------------------------------

for (const [key, stack] of Object.entries(typography.fontFamily)) {
  push(`--font-${key}`, stack.join(', '));
}

/**
 * The type scale. Tailwind v4 supports per-size modifiers, so a single
 * `text-h1` utility carries the right size, leading, tracking and weight.
 */
for (const [key, style] of Object.entries(typography.typeScale)) {
  push(`--text-${escapeKey(key)}`, style.size);
  push(`--text-${escapeKey(key)}--line-height`, style.lineHeight);
  push(`--text-${escapeKey(key)}--letter-spacing`, style.letterSpacing);
  push(`--text-${escapeKey(key)}--font-weight`, style.fontWeight);
}

// Legacy flat scale — kept for the Tailwind v3 (mobile) preset and for any
// utility that still wants a bare size.
for (const [key, size] of Object.entries(typography.fontSize)) {
  push(`--text-size-${escapeKey(key)}`, size);
}

for (const [key, weight] of Object.entries(typography.fontWeight)) {
  push(`--font-weight-${key}`, weight);
}

for (const [key, height] of Object.entries(typography.lineHeight)) {
  push(`--leading-${key}`, height);
}

for (const [key, spacingValue] of Object.entries(typography.letterSpacing)) {
  push(`--tracking-${key}`, spacingValue);
}

// --- Shadows ---------------------------------------------------------------

for (const [key, value] of Object.entries(shadows)) {
  push(`--shadow-${escapeKey(key)}`, value);
}

// --- Motion ----------------------------------------------------------------

for (const [key, value] of Object.entries(motion.duration)) {
  push(`--duration-${key}`, value);
}

for (const [key, value] of Object.entries(motion.easing)) {
  push(`--ease-${key}`, value);
}

// --- Layers ----------------------------------------------------------------

for (const [key, value] of Object.entries(zIndex)) {
  push(`--z-${key}`, value);
}

// --- Breakpoints -----------------------------------------------------------
//
// These must stay literal: Tailwind turns them into `@media (width >= …)`
// rules, and media queries cannot contain a `var()`.

for (const [key, value] of Object.entries(breakpoints)) {
  push(`--breakpoint-${key}`, value);
}

const css = `/**
 * WEB INFO-NET design tokens — Tailwind CSS v4 theme.
 *
 * GENERATED FILE — do not edit by hand.
 * Source of truth: packages/design-tokens/src/tokens.ts
 * Regenerate with: pnpm --filter @webinfo-net/design-tokens build
 */
@theme {
${lines.join('\n')}
}
`;

await mkdir(distDir, { recursive: true });
await writeFile(resolve(distDir, 'tokens.css'), css, 'utf8');

// The Tailwind CSS v3 preset used by the mobile app, emitted as JSON so
// `tailwind.config.js` can `require()` it from any module system.
const { tailwindPreset } = await importDist('tailwind-preset.js');
await writeFile(
  resolve(distDir, 'tailwind-preset.json'),
  `${JSON.stringify(tailwindPreset, null, 2)}\n`,
  'utf8',
);

process.stdout.write(
  `[design-tokens] wrote dist/tokens.css (${lines.length} variables) and dist/tailwind-preset.json\n`,
);
