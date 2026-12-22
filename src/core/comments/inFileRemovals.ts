/**
 * Offsets across removed ranges. A planner places markers on a document whose old markers are cut
 * out; what it writes is then given back as edits of the document as it is: the old markers removed,
 * the new ones inserted (CR 629 moves, CR 653 repairs). Pure module.
 */

import type { TextEdit } from "../edits/textEdit";

/** The offset of `offset` once the removed ranges (offsets of the same text, in order) are cut out. */
export function afterRemoval(removals: readonly TextEdit[], offset: number): number {
  let cut = 0;
  for (const { start, end } of removals) {
    if (end <= offset) cut += end - start;
    else if (start < offset) cut += offset - start;
  }
  return offset - cut;
}

/**
 * The offset in the text before the removals of `offset` of the text after them; at the place of a
 * removal it is the start of the removal.
 */
export function beforeRemoval(removals: readonly TextEdit[], offset: number): number {
  let cut = 0;
  let added = 0;
  for (const { start, end } of removals) {
    if (start - cut < offset) added += end - start;
    cut += end - start;
  }
  return offset + added;
}

/**
 * The removals and the insertions (offsets of the text without the removed ranges) as edits of the
 * text before the removals, in order; an insertion at the place of a removed range takes its place.
 */
export function insertedAt(removals: readonly TextEdit[], insertions: readonly TextEdit[]): TextEdit[] {
  const edits: Array<{ start: number; end: number; text: string }> = removals.map((edit) => ({ ...edit }));
  for (const insertion of insertions) {
    const at = beforeRemoval(removals, insertion.start);
    const same = edits.find((edit) => edit.start === at && edit.text === "" && edit.end > edit.start);
    if (same) same.text = insertion.text;
    else edits.push({ start: at, end: at, text: insertion.text });
  }
  return edits.sort((left, right) => left.start - right.start || left.end - right.end);
}
