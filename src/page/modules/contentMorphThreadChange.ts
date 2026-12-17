/**
 * What the page's record of the host's blocks follows when a thread-only change renumbers the lines
 * in place (CR-632): the source positions a record keeps and the key of a block that holds an
 * identifier made from a line. Pure functions, no DOM; `contentMorph.ts` applies them to its records.
 */

import { renumberHtml, renumberLine } from "../../core/comments/threadChangeLines";
import type { LineShift } from "../../core/comments/threadChangeUpdate";

const POSITION_LINE = /( (data-(?:line|end-line|sphinx-source-line|sphinx-source-end-line|okf-line|okf-end-line|okf-marker-line|okf-marker-end-line|okf-label-line|okf-definition-line|okf-footnote-line|okf-picture-line|okf-picture-end-line|okf-frontmatter-end-line|myst-checkbox-line|myst-radio-line)))="(\d+)"/gu;

// @implements_req SwRS-MDOKFSTUDIO-WORK-015
/** A recorded position signature (see `positionSignature`) with its line numbers as the new text numbers them. */
export function renumberedPosition(position: string, lineMap: readonly LineShift[]): string {
  if (position === "") return position;
  return position.replace(POSITION_LINE, (whole: string, head: string, name: string, value: string) => {
    const moved = renumberLine(value, lineMap, name);
    return moved === undefined ? whole : `${head}="${moved}"`;
  });
}

// @implements_req SwRS-MDOKFSTUDIO-WORK-015
/** The text a key was made from, with its identifiers renumbered; `undefined` when it holds a line the table does not know. */
export function renumberedSource(source: string, lineMap: readonly LineShift[]): string | undefined {
  return renumberHtml(source, lineMap);
}
