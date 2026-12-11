/**
 * Base64 on `btoa` and `atob`, which every host has (Node, a browser, a web worker): bytes to text
 * and back. The padded text and the bytes are those `Buffer` gives.
 */

/** A multiple of 3, so each chunk encodes without padding; small enough to pass as arguments. */
const CHUNK_BYTES = 0x6000;

/** The base64 text of `bytes`, in chunks so a large input does not overflow the call stack. */
export function encodeBase64(bytes: Uint8Array): string {
  let text = "";
  for (let start = 0; start < bytes.length; start += CHUNK_BYTES) {
    text += btoa(String.fromCharCode(...bytes.subarray(start, start + CHUNK_BYTES)));
  }
  return text;
}

/** The bytes of well-formed base64 `text` (see `isBase64`); throws on text `atob` refuses. */
export function decodeBase64(text: string): Uint8Array {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}
