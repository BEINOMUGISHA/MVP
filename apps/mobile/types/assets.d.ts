/**
 * The bundled font files.
 *
 * Metro turns a `require` of a font into an asset handle, so the module
 * type is a number rather than a path.
 */
declare module '*.ttf' {
  const asset: number;
  export default asset;
}

/** Expo bundles local images as static asset handles. */
declare module '*.webp' {
  const asset: number;
  export default asset;
}

/** Expo bundles local JPEG images as static asset handles. */
declare module '*.jpg' {
  const asset: number;
  export default asset;
}
