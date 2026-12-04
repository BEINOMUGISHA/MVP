/**
 * Tailwind CSS v3 preset for the Expo / React Native app.
 *
 * NativeWind 4 is built against Tailwind CSS v3, while the web app uses
 * Tailwind CSS v4. Both read the same token objects, so a brand colour
 * changed in `tokens.ts` lands on every platform.
 *
 * The build also emits `dist/tailwind-preset.json` from this object, which is
 * what `tailwind.config.js` consumes — JSON requires identically from every
 * module system and avoids ESM/CJS interop problems in Metro.
 */
import {
  breakpoints,
  layout,
  motion,
  palette,
  radii,
  semanticColors,
  shadows,
  spacing,
  surface,
  typography,
  zIndex,
} from './tokens.js';

/**
 * Semantic role colours. These mirror the `--primary`, `--muted`, … CSS
 * variables the web app declares, so `bg-primary` means the same thing on
 * both platforms.
 */
const roleColors = {
  primary: palette.emerald[900],
  'primary-foreground': '#ffffff',
  secondary: palette.ink[100],
  'secondary-foreground': palette.ink[900],
  muted: palette.ink[100],
  'muted-foreground': palette.ink[500],
  accent: palette.emerald[50],
  'accent-foreground': palette.emerald[800],
  destructive: semanticColors.danger.DEFAULT,
  'destructive-foreground': '#ffffff',
  success: semanticColors.success.DEFAULT,
  'success-foreground': '#ffffff',
  warning: semanticColors.warning.DEFAULT,
  'warning-foreground': palette.ink[950],
  border: surface.line,
  input: surface.line,
  ring: palette.green[600],
  background: surface.canvas,
  foreground: palette.ink[900],
  card: surface.card,
  'card-foreground': palette.ink[900],
  popover: surface.card,
  'popover-foreground': palette.ink[900],
} as const;

/**
 * The type scale as Tailwind v3 font sizes — each entry carries its own
 * leading, weight and tracking so `text-h1` is a complete style.
 */
const typeScale = Object.fromEntries(
  Object.entries(typography.typeScale).map(([key, style]) => [
    key,
    {
      fontSize: style.size,
      lineHeight: style.lineHeight,
      fontWeight: style.fontWeight,
      letterSpacing: style.letterSpacing,
    },
  ]),
);

export const tailwindPreset = {
  content: [],
  theme: {
    extend: {
      colors: {
        emerald: palette.emerald,
        green: palette.green,
        gold: palette.gold,
        ink: palette.ink,
        surface: {
          canvas: surface.canvas,
          card: surface.card,
          subtle: surface.subtle,
          line: surface.line,
          inverse: surface.inverse,
        },
        ...roleColors,
      },
      borderRadius: {
        none: radii.none,
        xs: radii.xs,
        sm: radii.sm,
        md: radii.md,
        lg: radii.lg,
        xl: radii.xl,
        '2xl': radii['2xl'],
        '3xl': radii['3xl'],
        '4xl': radii['4xl'],
        full: radii.full,
      },
      spacing: {
        ...spacing,
        gutter: layout.gutter.base,
        'header-height': layout.headerHeight,
        'sidebar-width': layout.sidebarWidth,
        'touch-target': layout.touchTarget,
      },
      boxShadow: shadows,
      fontFamily: typography.fontFamily,
      fontSize: {
        ...typography.fontSize,
        ...typeScale,
      },
      fontWeight: typography.fontWeight,
      lineHeight: typography.lineHeight,
      letterSpacing: typography.letterSpacing,
      transitionDuration: motion.duration,
      transitionTimingFunction: motion.easing,
      zIndex: zIndex,
      screens: breakpoints,
    },
  },
} as const;

export default tailwindPreset;
