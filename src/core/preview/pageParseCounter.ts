/**
 * Counts what the host does with a whole preview page, so that a test can read what one render and
 * one plan cost (CR-601, CR-632).
 *
 * - Page parses: a parse (parse5 `parse` or `parseFragment`) of a whole page or of the whole content
 *   of its content container. The sanitizer counts one for a render in which every chunk is parsed;
 *   a chunk taken from its cache is not parsed, so a keystroke in a document rendered by chunks
 *   counts none. A small document is one chunk and still costs one parse. A parse of a small
 *   fragment (one formula) or of a few lines of markup is not counted. The parse of the recorded page
 *   that replaces the properties table counts too (a record without a description only).
 * - Whole-page texts built: the page text put together from the parts of a record.
 * - Full plans run: a content patch planned from the two whole pages (`planContentPatch`), as opposed
 *   to a delta planned from the chunks.
 */

// @implements_req SwRS-MDOKFSTUDIO-WORK-015

let parsedPages = 0;
let wholePages = 0;
let fullPlans = 0;

/** Records one parse of a whole page or of the whole content of its content container. */
export function countPageParse(): void {
  parsedPages += 1;
}

/** How many pages the host has parsed so far (see {@link countPageParse}). */
export function parsedPageCount(): number {
  return parsedPages;
}

/** Records one whole-page text built from the parts of a record. */
export function countWholePageBuilt(): void {
  wholePages += 1;
}

/** How many whole-page texts the host has built so far (see {@link countWholePageBuilt}). */
export function wholePageBuiltCount(): number {
  return wholePages;
}

/** Records one full plan of a content patch. */
export function countFullPlan(): void {
  fullPlans += 1;
}

/** How many full plans the host has run so far (see {@link countFullPlan}). */
export function fullPlanCount(): number {
  return fullPlans;
}
