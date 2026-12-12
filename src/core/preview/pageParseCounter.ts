/**
 * Counts the parses the host makes of a whole preview page or of the whole content of its content
 * container (parse5 `parse` or `parseFragment` on it). A test reads the count to check what one render
 * and one plan cost: a keystroke on a large document pays one parse, in the sanitizer, and its plan
 * none (CR-601). A parse of a small fragment (one formula) or of a few lines of markup is not counted.
 */

// @implements_req SwRS-MDOKFSTUDIO-LIFE-069

let parsedPages = 0;

/** Records one parse of a whole page or of the whole content of its content container. */
export function countPageParse(): void {
  parsedPages += 1;
}

/** How many pages the host has parsed so far (see {@link countPageParse}). */
export function parsedPageCount(): number {
  return parsedPages;
}
