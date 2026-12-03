/**
 * Root ESLint flat configuration.
 *
 * Running `eslint .` from the repository root lints the backend and the
 * shared packages. The apps own dedicated configs (see the `apps` folder for
 * `eslint.config.mjs`) because their rules — and the globs of
 * `eslint-config-next` — are relative to the app directory.
 */
import baseConfig from './eslint.base.mjs';

export default [
  ...baseConfig,
  {
    ignores: ['apps/**', 'packages/**', 'convex/**'],
  },
];
