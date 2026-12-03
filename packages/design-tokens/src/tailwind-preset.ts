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
import { breakpoints, palette, radii, shadows, spacing, typography } from './tokens.js';

export const tailwindPreset = {
  content: [],
  theme: {
    extend: {
      colors: {
        brand: palette.brand,
        gold: palette.gold,
        ink: palette.ink,
      },
      borderRadius: {
        none: radii.none,
        sm: radii.sm,
        md: radii.md,
        lg: radii.lg,
        xl: radii.xl,
        '2xl': radii['2xl'],
        '3xl': radii['3xl'],
        full: radii.full,
      },
      spacing,
      boxShadow: shadows,
      fontFamily: typography.fontFamily,
      fontSize: typography.fontSize,
      fontWeight: typography.fontWeight,
      lineHeight: typography.lineHeight,
      screens: breakpoints,
    },
  },
} as const;

export default tailwindPreset;
