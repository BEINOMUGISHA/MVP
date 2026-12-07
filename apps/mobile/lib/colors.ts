import { palette, semanticColors, surface } from '@webinfo-net/design-tokens';

/**
 * The colours the phone draws with, taken from the design tokens.
 *
 * Tailwind handles the classes, but an icon's colour is a prop rather than a
 * class, so the values have to come from somewhere. They come from here,
 * which is the same place the web app reads them from — so a brand colour
 * changed in the tokens lands on the phone as well.
 */
export const colors = {
  /** The brand colour, used for prices and for the app's own marks. */
  brand: surface.inverse,
  /** The colour the screens sit on. */
  background: surface.canvas,
  /** The colour of a raised surface. */
  card: surface.card,
  /** The green that says a listing has been verified. */
  success: semanticColors.success.DEFAULT,
  /** The red that says something has gone wrong. */
  danger: semanticColors.danger.DEFAULT,
  /** The amber that says something needs attention. */
  warning: semanticColors.warning.DEFAULT,
  /** The grey of a placeholder. */
  muted: palette.ink[400],
  /** The grey of the text that supports a headline. */
  mutedForeground: palette.ink[500],
  /** The line between two things. */
  line: surface.line,
  /** The colour of the text itself. */
  foreground: palette.ink[900],
} as const;
