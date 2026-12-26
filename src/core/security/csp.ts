// @implements_req SwRS-MDOKFSTUDIO-TRUST-007
export function createNonce(): string {
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(18));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/gu, "-").replace(/\//gu, "_");
}

// @implements_req SwRS-MDOKFSTUDIO-TRUST-018
/**
 * The policy of a standalone page (see `src/core/preview/standalonePage.ts`): everything it runs and
 * styles itself with is inline text with the nonce, so no source of the host is allowed. `sources`
 * are the origins of the document's own images and media.
 */
export function createStandaloneContentSecurityPolicy(nonce: string, sources = ""): string {
  const media = sources === "" ? "data:" : `data: ${sources}`;
  return [
    "default-src 'none'",
    `img-src ${media}`,
    `style-src 'nonce-${nonce}'`,
    "font-src data:",
    `media-src ${media}`,
    `script-src 'nonce-${nonce}'`,
    "connect-src 'none'",
    "frame-src 'none'",
    "object-src 'none'",
    "worker-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join("; ");
}

// @implements_req SwRS-MDOKFSTUDIO-PREVIEW-067
/**
 * The policy an exported HTML file carries: nothing is loaded but what the file holds, inline styles
 * and `data:` images and fonts.
 */
export function createExportContentSecurityPolicy(): string {
  return [
    "default-src 'none'",
    "img-src data:",
    "style-src 'unsafe-inline'",
    "font-src data:",
    "base-uri 'none'",
    "form-action 'none'",
  ].join("; ");
}

// @implements_req SwRS-MDOKFSTUDIO-TRUST-006
export function createContentSecurityPolicy(cspSource: string, nonce: string): string {
  return [
    "default-src 'none'",
    // Inline SVG icons (admonition badges, preview styles) are embedded as data:
    // URIs and loaded as CSS masks/images, which are governed by img-src.
    `img-src ${cspSource} data:`,
    `style-src ${cspSource} 'nonce-${nonce}'`,
    `font-src ${cspSource}`,
    `media-src ${cspSource}`,
    `script-src 'nonce-${nonce}'`,
    "connect-src 'none'",
    "frame-src 'none'",
    "object-src 'none'",
    "worker-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join("; ");
}
