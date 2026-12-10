/**
 * Registers the TypeScript resolver hook for the current Node process.
 *
 * Loaded with `node --import ./tools/register-ts-resolver.mjs`.
 */
import { register } from 'node:module';

register('./ts-resolver.mjs', import.meta.url);
