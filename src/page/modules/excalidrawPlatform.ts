/**
 * The two things the Excalidraw package does that the page's Content Security Policy refuses, made
 * harmless for the time a drawing is built (and only then):
 *
 * - it registers every bundled font as a `FontFace` whose source is a URL of a public CDN
 *   (`https://esm.sh/...`), and the browser checks `font-src` when the object is created, one
 *   violation per font file; the drawer embeds the fonts itself, as `data:` URLs, so these objects
 *   are never used: while a drawing is built the constructor is an object that only holds the
 *   family and the descriptors;
 * - the SVG renderer writes `style="white-space: pre;"` on text with `setAttribute`, which `style-src-attr`
 *   refuses; the same declaration set through the element's style object is allowed and serialises
 *   to the same attribute.
 *
 * The swap is counted, so drawings that overlap restore the page's own functions once the last ends.
 */

// @implements_req SwRS-MDOKFSTUDIO-DIAG-131

/** What the package reads from a `FontFace` it never loads. */
class InertFontFace {
  readonly family: string;
  readonly style: string;
  readonly weight: string;
  readonly unicodeRange: string;

  constructor(family: string, _source: unknown, descriptors: { style?: string; weight?: string; unicodeRange?: string } = {}) {
    this.family = family;
    this.style = descriptors.style ?? "normal";
    this.weight = descriptors.weight ?? "400";
    this.unicodeRange = descriptors.unicodeRange ?? "U+0-10FFFF";
  }
}

interface Saved {
  readonly fontFace: unknown;
  readonly setAttribute: Element["setAttribute"];
}

let saved: Saved | undefined;
let depth = 0;

function styleThroughCssom(this: Element, name: string, value: string): void {
  const original = saved!.setAttribute;
  const style = (this as Element & { style?: CSSStyleDeclaration }).style;
  if (name.toLowerCase() === "style" && style !== undefined) style.cssText = String(value);
  else original.call(this, name, value);
}

function enter(): void {
  depth += 1;
  if (depth > 1) return;
  const scope = globalThis as { FontFace?: unknown };
  saved = { fontFace: scope.FontFace, setAttribute: Element.prototype.setAttribute };
  scope.FontFace = InertFontFace;
  Element.prototype.setAttribute = function setAttribute(this: Element, name: string, value: string): void {
    styleThroughCssom.call(this, name, value);
  };
}

function leave(): void {
  depth -= 1;
  if (depth > 0 || saved === undefined) return;
  (globalThis as { FontFace?: unknown }).FontFace = saved.fontFace;
  Element.prototype.setAttribute = saved.setAttribute;
  saved = undefined;
}

/** Runs `build` with the package's font objects and `style` attributes made harmless for the policy. */
export async function underPagePolicy<T>(build: () => Promise<T>): Promise<T> {
  enter();
  try {
    return await build();
  } finally {
    leave();
  }
}
