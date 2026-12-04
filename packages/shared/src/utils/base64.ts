/**
 * Base64 encoding and decoding.
 *
 * The shared package runs in three places — the browser, Node and the Convex
 * runtime — and one of them, React Native's Hermes engine, does not always
 * provide `btoa`/`atob`. Rather than depend on a Web API that is not
 * universally available, the codec is implemented here over the characters it
 * actually handles.
 *
 * The payload the platform encodes is always short and ASCII — a cursor, a
 * comparison key — so the implementation works on UTF-16 code units directly
 * and needs no text encoder.
 */

const BASE64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** The reverse lookup table, built once. */
const BASE64_LOOKUP = (() => {
  const table = new Uint8Array(256).fill(255);
  for (let index = 0; index < BASE64_ALPHABET.length; index += 1) {
    table[BASE64_ALPHABET.charCodeAt(index)] = index;
  }
  return table;
})();

/**
 * Encode a string as standard base64.
 *
 * The result carries `=` padding, exactly as `btoa` would produce.
 */
export function encodeBase64(input: string): string {
  let output = '';

  for (let index = 0; index < input.length; index += 3) {
    const byte1 = input.charCodeAt(index) & 0xff;
    const byte2 = index + 1 < input.length ? input.charCodeAt(index + 1) & 0xff : NaN;
    const byte3 = index + 2 < input.length ? input.charCodeAt(index + 2) & 0xff : NaN;

    output += BASE64_ALPHABET[byte1 >> 2];
    output += BASE64_ALPHABET[((byte1 & 0x03) << 4) | (Number.isNaN(byte2) ? 0 : byte2 >> 4)];
    output += Number.isNaN(byte2)
      ? '='
      : BASE64_ALPHABET[((byte2 & 0x0f) << 2) | (Number.isNaN(byte3) ? 0 : byte3 >> 6)];
    output += Number.isNaN(byte3) ? '=' : BASE64_ALPHABET[byte3 & 0x3f];
  }

  return output;
}

/**
 * Decode a standard base64 string.
 *
 * Throws when the input is not valid base64, so the caller can decide what an
 * unreadable value means.
 */
export function decodeBase64(input: string): string {
  const cleaned = input.replace(/=+$/, '');
  if (cleaned.length % 4 === 1) {
    throw new Error('Invalid base64 input');
  }

  let output = '';

  for (let index = 0; index < cleaned.length; index += 4) {
    const chunk = cleaned.slice(index, index + 4);
    const codes = [...chunk].map((character) => {
      const code = BASE64_LOOKUP[character.charCodeAt(0)];
      if (code === 255) throw new Error('Invalid base64 input');
      return code;
    });

    const b0 = codes[0] ?? 0;
    const b1 = codes[1] ?? 0;
    const b2 = codes[2] ?? 0;
    const b3 = codes[3] ?? 0;

    output += String.fromCharCode((b0 << 2) | (b1 >> 4));
    if (codes.length > 2) output += String.fromCharCode(((b1 & 0x0f) << 4) | (b2 >> 2));
    if (codes.length > 3) output += String.fromCharCode(((b2 & 0x03) << 6) | b3);
  }

  return output;
}
