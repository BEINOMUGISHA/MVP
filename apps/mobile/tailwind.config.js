/**
 * Tailwind CSS v3 configuration for the Expo app.
 *
 * The preset is generated from `packages/design-tokens`, so the mobile app and
 * the web app share one set of brand colours, radii, spacing and typography.
 */
const preset = require('@webinfo-net/design-tokens/tailwind-preset.json');

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./app/**/*.{js,jsx,ts,tsx}', './components/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset'), preset],
  darkMode: 'class',
  theme: {
    extend: {
      /*
       * React Native has no font stacks. A `fontFamily` is one family name
       * and nothing else, so the CSS fallback lists the web preset carries
       * are restated here as the two variable fonts bundled with the app.
       *
       * They are loaded in `app/_layout.tsx` before the first screen
       * renders.
       */
      fontFamily: {
        display: ['Manrope'],
        sans: ['Inter'],
        mono: ['monospace'],
      },
    },
  },
  plugins: [],
};
