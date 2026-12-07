/**
 * Shared ESLint flat configuration for every workspace in the monorepo.
 *
 * Apps and packages extend this file so lint rules never drift apart:
 *   apps/web/eslint.config.mjs
 *   apps/mobile/eslint.config.mjs
 *   packages/&#42;&#47;eslint.config.mjs
 *   convex/eslint.config.mjs
 */
import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import globals from 'globals';
import tseslint from 'typescript-eslint';

/** @type {import('eslint').Linter.Config[]} */
export const baseConfig = [
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/build/**',
      '**/.next/**',
      '**/.turbo/**',
      '**/.expo/**',
      '**/coverage/**',
      // The Expo web export writes its bundle here. It is generated output,
      // and it is gitignored — linting it reports thousands of errors about
      // code nobody wrote.
      '**/dist-web/**',
      // The Convex CLI writes the generated API surface here. It is gitignored
      // and rewritten on every `convex dev`, so linting it reports problems
      // with code nobody wrote.
      '**/_generated/**',
      '**/*.config.js',
      '**/*.config.cjs',
      '**/postcss.config.mjs',
      '**/metro.config.js',
      '**/babel.config.js',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: {
        ...globals.browser,
        ...globals.es2021,
      },
      parserOptions: {
        ecmaFeatures: { jsx: true },
      },
    },
    rules: {
      '@typescript-eslint/consistent-type-imports': [
        'error',
        { prefer: 'type-imports', fixStyle: 'inline-type-imports' },
      ],
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/consistent-type-definitions': ['error', 'interface'],
      'no-console': ['warn', { allow: ['warn', 'error'] }],
      eqeqeq: ['error', 'smart'],
      'prefer-const': 'error',
    },
  },
  {
    files: ['**/*.config.{js,cjs,mjs,ts}', '**/scripts/**/*.{js,cjs,mjs,ts}'],
    languageOptions: {
      globals: {
        ...globals.node,
      },
    },
    rules: {
      'no-console': 'off',
    },
  },
  {
    files: ['**/*.test.ts', '**/*.test.tsx', '**/__tests__/**/*.{ts,tsx}'],
    languageOptions: {
      globals: {
        ...globals.jest,
      },
    },
  },
  prettier,
];

export default baseConfig;
