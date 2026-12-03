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
  presets: [preset],
  plugins: [],
};
