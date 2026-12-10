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
