/**
 * Patch helpers.
 *
 * Convex removes a field when it is patched with `undefined`. That is a
 * useful behaviour for clearing a field deliberately, and a trap everywhere
 * else: a patch built from optional arguments will quietly delete the fields
 * the caller did not mention.
 *
 * `definedPatch` is the safe way to build a patch from optional input.
 */

/**
 * Drop the keys whose value is `undefined`.
 *
 * The result is a patch that changes only what it says it changes.
 */
export function definedPatch<T extends Record<string, unknown>>(patch: T): Partial<T> {
  const result: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(patch)) {
    if (value !== undefined) result[key] = value;
  }

  return result as Partial<T>;
}
