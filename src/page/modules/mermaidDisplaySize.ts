/**
 * The size the page shows a drawn Mermaid diagram at (SwRS DIAG-045 S1): the drawing is made with
 * a label size larger than the reader sees (`MERMAID_FONT_SIZE`) and shown scaled down by one
 * constant (`MERMAID_DISPLAY_SCALE`), so the text reads at the effective size and the picture is
 * smaller. Pure: no Mermaid, no DOM.
 */

/** The width and height (px) of a drawing, from the `viewBox` of its SVG, in a `data:` image URL (encoded as the page encodes it). */
export function drawnSize(src: string): { readonly width: number; readonly height: number } | undefined {
  const match = /viewBox%3D%22-?[\d.]+%20-?[\d.]+%20([\d.]+)%20([\d.]+)%22/u.exec(src);
  if (!match) return undefined;
  const width = Number.parseFloat(match[1]!);
  const height = Number.parseFloat(match[2]!);
  return width > 0 && height > 0 ? { width, height } : undefined;
}

// @implements_req SwRS-MDOKFSTUDIO-DIAG-001
// @implements_req SwRS-MDOKFSTUDIO-DIAG-045
/**
 * The size to show a drawing at: its own size times the scale, in whole pixels, or undefined when
 * it is shown as drawn (its size is unknown). The page's `max-width: 100%` still caps it to the
 * column, and a scale under 1 never enlarges it.
 */
export function displaySize(src: string, scale: number): { readonly width: number; readonly height: number } | undefined {
  const size = drawnSize(src);
  return size ? { width: Math.round(size.width * scale), height: Math.round(size.height * scale) } : undefined;
}
