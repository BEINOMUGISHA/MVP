/**
 * WEB INFO-NET design tokens — single source of truth.
 *
 * These tokens drive every surface of the product:
 *   • Web (Tailwind CSS v4) consumes the generated `dist/tokens.css` (@theme).
 *   • Mobile (Tailwind CSS v3 via NativeWind) consumes `dist/tailwind-preset.js`.
 *   • Runtime code imports the typed objects below.
 *
 * Rule: never hard-code a colour, radius or spacing value in an app.
 * Change it here and both platforms follow.
 *
 * Brand anchor colours (see docs/design-system.md):
 *   Deep emerald  #123B31   — brand spine, headers, primary surfaces
 *   Action green  #16A34A   — calls to action, positive momentum
 *   Warm gold     #D6A84F   — premium accent, highlights, agency tier
 *   Canvas        #F4F6F5   — application background
 *   Ink           #17231F   — primary text
 *   Slate         #64748B   — secondary text
 */

/* -------------------------------------------------------------------------- */
/* Palette                                                                    */
/* -------------------------------------------------------------------------- */

/**
 * Deep emerald — the brand spine.
 *
 * `900` is the canonical brand emerald (#123B31); the scale is tuned so that
 * `50`–`300` read as calm mint-tinted neutrals and `700`–`950` read as rich
 * forest tones rather than a generic green.
 */
export const palette = {
  emerald: {
    50: '#f1f7f4',
    100: '#dcece4',
    200: '#bcd9cb',
    300: '#8dbda6',
    400: '#5a9a7c',
    500: '#347c5d',
    600: '#226a4b',
    700: '#1a563e',
    800: '#164634',
    900: '#123b31',
    950: '#08221c',
  },
  /** Action green — reserved for confirmation, momentum and CTA. */
  green: {
    50: '#f0fdf4',
    100: '#dcfce7',
    200: '#bbf7d0',
    300: '#86efac',
    400: '#4ade80',
    500: '#22c55e',
    600: '#16a34a',
    700: '#15803d',
    800: '#166534',
    900: '#14532d',
    950: '#052e16',
  },
  /** Warm gold — premium accent, never used for bulk surface. */
  gold: {
    50: '#fdf9ef',
    100: '#faf0d8',
    200: '#f3dfab',
    300: '#ebc97a',
    400: '#e0b65e',
    500: '#d6a84f',
    600: '#b98f3e',
    700: '#977034',
    800: '#7a5a2c',
    900: '#674d28',
    950: '#3d2d15',
  },
  /** Ink — neutral ramp with a green undertone so greys feel branded. */
  ink: {
    50: '#f7f9f9',
    100: '#eef2f2',
    200: '#dee5e5',
    300: '#c4d0ce',
    400: '#9ba9a7',
    500: '#64748b',
    600: '#4b5a68',
    700: '#3a4753',
    800: '#27313a',
    900: '#17231f',
    950: '#0d1512',
  },
} as const;

/** Application chrome that is not part of a scale. */
export const surface = {
  /** Page background behind all content. */
  canvas: '#f4f6f5',
  /** Raised surface — cards, popovers, sheets. */
  card: '#ffffff',
  /** Subtle wash used for secondary regions inside a card. */
  subtle: '#f7f9f9',
  /** Hairlines and dividers. */
  line: '#dee5e5',
  /** Inverse surface for dark banners. */
  inverse: '#123b31',
} as const;

export const semanticColors = {
  success: { light: '#dcfce7', DEFAULT: '#16a34a', dark: '#15803d' },
  warning: { light: '#faf0d8', DEFAULT: '#b98f3e', dark: '#977034' },
  danger: { light: '#fee2e2', DEFAULT: '#dc2626', dark: '#991b1b' },
  info: { light: '#dbeafe', DEFAULT: '#2563eb', dark: '#1d4ed8' },
} as const;

/* -------------------------------------------------------------------------- */
/* Typography                                                                 */
/* -------------------------------------------------------------------------- */

/**
 * Manrope carries headings; Inter carries body copy.
 *
 * Both are declared with generous fallback stacks so the interface still
 * renders correctly on machines where the webfont has not been installed.
 * `docs/design-system.md` documents how to self-host the files.
 */
export const typography = {
  fontFamily: {
    /** Manrope — headings, numerals in hero moments, brand wordmark. */
    display: [
      'Manrope',
      'ui-sans-serif',
      'system-ui',
      '-apple-system',
      'Segoe UI',
      'Helvetica Neue',
      'Arial',
      'sans-serif',
    ],
    /** Inter — body copy, labels, forms, data tables. */
    sans: [
      'Inter',
      'ui-sans-serif',
      'system-ui',
      '-apple-system',
      'Segoe UI',
      'Roboto',
      'Helvetica Neue',
      'Arial',
      'sans-serif',
    ],
    mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'Consolas', 'monospace'],
  },
  /**
   * The type scale. `fluid` sizes use `clamp()` so headings scale with the
   * viewport instead of jumping at a breakpoint.
   *
   * mobile → desktop:
   *   display  34px → 56px      h3     19px → 22px
   *   h1       30px → 40px      body   15px → 16px
   *   h2       24px → 30px      label  13px → 14px
   */
  typeScale: {
    display: {
      size: 'clamp(2.125rem, 1.35rem + 3.4vw, 3.5rem)',
      lineHeight: '1.04',
      fontWeight: '800',
      letterSpacing: '-0.032em',
      fontFamily: 'display' as const,
    },
    'display-sm': {
      size: 'clamp(1.75rem, 1.25rem + 2.2vw, 2.5rem)',
      lineHeight: '1.08',
      fontWeight: '800',
      letterSpacing: '-0.028em',
      fontFamily: 'display' as const,
    },
    h1: {
      size: 'clamp(1.875rem, 1.45rem + 1.9vw, 2.5rem)',
      lineHeight: '1.12',
      fontWeight: '800',
      letterSpacing: '-0.024em',
      fontFamily: 'display' as const,
    },
    h2: {
      size: 'clamp(1.5rem, 1.28rem + 1vw, 1.875rem)',
      lineHeight: '1.18',
      fontWeight: '700',
      letterSpacing: '-0.02em',
      fontFamily: 'display' as const,
    },
    h3: {
      size: 'clamp(1.1875rem, 1.12rem + 0.36vw, 1.375rem)',
      lineHeight: '1.25',
      fontWeight: '700',
      letterSpacing: '-0.014em',
      fontFamily: 'display' as const,
    },
    h4: {
      size: '1.125rem',
      lineHeight: '1.3',
      fontWeight: '700',
      letterSpacing: '-0.012em',
      fontFamily: 'display' as const,
    },
    h5: {
      size: '1rem',
      lineHeight: '1.35',
      fontWeight: '600',
      letterSpacing: '-0.008em',
      fontFamily: 'display' as const,
    },
    h6: {
      size: '0.875rem',
      lineHeight: '1.4',
      fontWeight: '700',
      letterSpacing: '0.01em',
      fontFamily: 'display' as const,
    },
    'body-lg': {
      size: 'clamp(1rem, 0.97rem + 0.16vw, 1.0625rem)',
      lineHeight: '1.65',
      fontWeight: '400',
      letterSpacing: '-0.006em',
      fontFamily: 'sans' as const,
    },
    body: {
      size: '0.9375rem',
      lineHeight: '1.65',
      fontWeight: '400',
      letterSpacing: '-0.005em',
      fontFamily: 'sans' as const,
    },
    'body-sm': {
      size: '0.875rem',
      lineHeight: '1.6',
      fontWeight: '400',
      letterSpacing: '-0.003em',
      fontFamily: 'sans' as const,
    },
    label: {
      size: '0.8125rem',
      lineHeight: '1.45',
      fontWeight: '500',
      letterSpacing: '-0.002em',
      fontFamily: 'sans' as const,
    },
    caption: {
      size: '0.75rem',
      lineHeight: '1.45',
      fontWeight: '500',
      letterSpacing: '0.002em',
      fontFamily: 'sans' as const,
    },
    overline: {
      size: '0.6875rem',
      lineHeight: '1.35',
      fontWeight: '700',
      letterSpacing: '0.1em',
      fontFamily: 'sans' as const,
    },
  },
  /** Legacy flat scale — kept for the Tailwind v3 (mobile) preset. */
  fontSize: {
    xs: '0.75rem',
    sm: '0.875rem',
    base: '0.9375rem',
    lg: '1.0625rem',
    xl: '1.125rem',
    '2xl': '1.375rem',
    '3xl': '1.875rem',
    '4xl': '2.5rem',
    '5xl': '3rem',
    '6xl': '3.5rem',
  },
  fontWeight: {
    normal: '400',
    medium: '500',
    semibold: '600',
    bold: '700',
    extrabold: '800',
  },
  lineHeight: {
    none: '1',
    tight: '1.2',
    snug: '1.35',
    normal: '1.5',
    relaxed: '1.65',
    loose: '1.75',
  },
  letterSpacing: {
    tighter: '-0.032em',
    tight: '-0.02em',
    snug: '-0.012em',
    normal: '0',
    wide: '0.02em',
    wider: '0.06em',
    widest: '0.1em',
  },
} as const;

/* -------------------------------------------------------------------------- */
/* Spacing & layout                                                           */
/* -------------------------------------------------------------------------- */

export const spacing = {
  px: '1px',
  0.5: '0.125rem',
  1: '0.25rem',
  1.5: '0.375rem',
  2: '0.5rem',
  2.5: '0.625rem',
  3: '0.75rem',
  3.5: '0.875rem',
  4: '1rem',
  5: '1.25rem',
  6: '1.5rem',
  7: '1.75rem',
  8: '2rem',
  9: '2.25rem',
  10: '2.5rem',
  11: '2.75rem',
  12: '3rem',
  14: '3.5rem',
  16: '4rem',
  20: '5rem',
  24: '6rem',
  28: '7rem',
  32: '8rem',
} as const;

/**
 * Layout rhythm. The interface is deliberately spacious — these values keep
 * every surface on a shared vertical cadence rather than ad-hoc padding.
 */
export const layout = {
  /** Horizontal page gutter, per breakpoint. */
  gutter: {
    base: '1.25rem',
    sm: '2rem',
    lg: '2.5rem',
    xl: '3rem',
  },
  /** Maximum content width of a page section. */
  container: '80rem',
  /** Maximum width of a readable text column. */
  prose: '44rem',
  /** Header height (desktop). */
  headerHeight: '4.5rem',
  /** Sidebar width (desktop). */
  sidebarWidth: '17rem',
  /** Minimum touch target on mobile. */
  touchTarget: '2.75rem',
  /** Vertical rhythm between major page sections. */
  section: {
    base: '3.5rem',
    sm: '4.5rem',
    lg: '6rem',
  },
  /** Card interior padding. */
  cardPadding: {
    sm: '1rem',
    md: '1.25rem',
    lg: '1.5rem',
  },
} as const;

/* -------------------------------------------------------------------------- */
/* Radii                                                                      */
/* -------------------------------------------------------------------------- */

/**
 * Radii stay soft but not bubbly — 12px is the default control radius, which
 * reads as premium without tipping into consumer-app territory.
 */
export const radii = {
  none: '0px',
  xs: '0.25rem',
  sm: '0.375rem',
  md: '0.5rem',
  lg: '0.75rem',
  xl: '1rem',
  '2xl': '1.25rem',
  '3xl': '1.5rem',
  '4xl': '2rem',
  full: '9999px',
} as const;

/* -------------------------------------------------------------------------- */
/* Shadows                                                                    */
/* -------------------------------------------------------------------------- */

/**
 * Shadows are tinted with the brand emerald rather than neutral black, which
 * keeps lifted surfaces feeling part of the same world as the canvas.
 */
export const shadows = {
  none: 'none',
  xs: '0 1px 2px 0 rgb(10 35 28 / 0.04)',
  sm: '0 1px 3px 0 rgb(10 35 28 / 0.06), 0 1px 2px -1px rgb(10 35 28 / 0.05)',
  md: '0 4px 8px -2px rgb(10 35 28 / 0.07), 0 2px 4px -2px rgb(10 35 28 / 0.04)',
  lg: '0 12px 20px -6px rgb(10 35 28 / 0.10), 0 4px 8px -4px rgb(10 35 28 / 0.05)',
  xl: '0 24px 40px -12px rgb(10 35 28 / 0.14), 0 8px 16px -8px rgb(10 35 28 / 0.06)',
  '2xl': '0 32px 64px -20px rgb(10 35 28 / 0.22)',
  /** Focus halo — action green, matches the CTA colour. */
  focus: '0 0 0 3px rgb(22 163 74 / 0.28)',
  /** Focus halo for inverse (emerald) surfaces. */
  'focus-inverse': '0 0 0 3px rgb(214 168 79 / 0.35)',
} as const;

/* -------------------------------------------------------------------------- */
/* Motion                                                                     */
/* -------------------------------------------------------------------------- */

export const motion = {
  duration: {
    instant: '80ms',
    fast: '140ms',
    base: '200ms',
    slow: '320ms',
    slower: '520ms',
  },
  easing: {
    standard: 'cubic-bezier(0.2, 0, 0, 1)',
    entrance: 'cubic-bezier(0, 0, 0.2, 1)',
    exit: 'cubic-bezier(0.4, 0, 1, 1)',
    spring: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
  },
} as const;

/* -------------------------------------------------------------------------- */
/* Layers & breakpoints                                                       */
/* -------------------------------------------------------------------------- */

export const zIndex = {
  base: '0',
  raised: '10',
  sticky: '20',
  header: '30',
  overlay: '40',
  popover: '50',
  modal: '60',
  toast: '70',
  tooltip: '80',
} as const;

export const breakpoints = {
  sm: '640px',
  md: '768px',
  lg: '1024px',
  xl: '1280px',
  '2xl': '1536px',
} as const;

/* -------------------------------------------------------------------------- */
/* Composite                                                                  */
/* -------------------------------------------------------------------------- */

export const designTokens = {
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
} as const;

export type DesignTokens = typeof designTokens;
export type PaletteScale = keyof typeof palette;
export type PaletteShade = keyof (typeof palette)['emerald'];
export type TypeScaleKey = keyof typeof typography.typeScale;
export type SemanticColorName = keyof typeof semanticColors;
