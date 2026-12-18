/**
 * The edits that move the two markers of a thread written on text (CR 629). The thread block stays
 * where it is. The new passage is placed as a new comment would be, on the document without the
 * markers of the thread, and checked by the same renders; the result is then written as edits of the
 * document as it is: the old markers removed, the new ones inserted. A place that would take in text
 * the passage does not hold (a placement that widens to the whole block) is refused: a move never
 * widens the passage by more than its own block lead.
 */

import { applyTextEdits, type TextEdit } from "../edits/textEdit";
import { regionAt } from "../mapping/rawCopyBalance";
import { scanSource } from "../mapping/rawCopyScan";
import { CANNOT_PLACE_COMMENT, offsetOutsideConstruct, planNewThread, renderedPage, selectionOffsets, type PlacedRender } from "./inFilePlacement";
import type { CommentSelection } from "./inFileFormat";
import { textBetween } from "./inFileSource";
import { planDelete, type DocumentThread } from "./inFileThreads";
import type { MystRenderContext } from "../render/mystRenderer";

/** What a move comes to: edits (none when the passage is the one it holds), and the pages checked. */
export type PlannedTextMove =
  | { edits: TextEdit[]; rendered?: PlacedRender }
  | { refused: string };

/** The block lead a start marker may sit before without taking in text: indentation, quote, list and heading marks. */
const START_LEAD = /^[\s>#*+\-\d.)|:\\]*$/u;

/** The offset of `offset` once the removed ranges (offsets of the same text, in order) are cut out. */
function afterRemoval(removals: readonly TextEdit[], offset: number): number {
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
function beforeRemoval(removals: readonly TextEdit[], offset: number): number {
  let cut = 0;
  let added = 0;
  for (const { start, end } of removals) {
    if (start - cut < offset) added += end - start;
    cut += end - start;
  }
  return offset + added;
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-083
/**
 * The move of the markers of `thread` to `selection` (a range of the page shown, of the text
 * `source`), or why it cannot be done.
 */
export async function planTextMove(
  source: string,
  thread: DocumentThread,
  selection: Extract<CommentSelection, { kind: "range" }>,
  context: MystRenderContext | undefined,
  refusedStale: string,
): Promise<PlannedTextMove> {
  const wanted = selectionOffsets(source, selection);
  const key = textBetween(source, thread);
  if (!wanted || key === undefined) return { refused: refusedStale };
  // Both edges are found, but no visible character lies between them.
  if (wanted.end <= wanted.start) return { refused: CANNOT_PLACE_COMMENT };
  // The passage stays in the text block it is in.
  const scan = scanSource(source);
  if (regionAt(scan, wanted.start)?.key !== key || regionAt(scan, wanted.end - 1)?.key !== key) {
    return { refused: CANNOT_PLACE_COMMENT };
  }
  const removals = planDelete(source, thread, true);
  const bare = applyTextEdits(source, removals);
  const start = afterRemoval(removals, wanted.start);
  const end = afterRemoval(removals, wanted.end);
  const placed = await planNewThread(bare, { kind: "offsets", start, end },
    { id: thread.id, resolved: thread.resolved, comments: thread.comments, markersOnly: true }, context);
  if ("refused" in placed) return { refused: placed.refused };
  const [first, last] = placed.edits;
  if (!first || !last || !placed.rendered) return { refused: CANNOT_PLACE_COMMENT };
  // Neither marker takes in text the passage does not hold: an edge inside an image, an address, a code
  // span, a role or inline math goes just outside it, and the construct joins the passage.
  const startAt = await offsetOutsideConstruct(bare, start, "start");
  const endAt = await offsetOutsideConstruct(bare, end, "end");
  const startGap = bare.slice(Math.min(first.start, startAt), Math.max(first.start, startAt));
  const endGap = bare.slice(Math.min(last.start, endAt), Math.max(last.start, endAt));
  if (!START_LEAD.test(startGap) || !/^\s*$/u.test(endGap)) return { refused: CANNOT_PLACE_COMMENT };
  const written = applyTextEdits(bare, placed.edits);
  if (written === source) return { edits: [] };
  // The insertions, as offsets of `source`; one at the place of a removed marker takes its place.
  const edits: Array<{ start: number; end: number; text: string }> = removals.map((edit) => ({ ...edit }));
  for (const insertion of placed.edits) {
    const at = beforeRemoval(removals, insertion.start);
    const same = edits.find((edit) => edit.start === at && edit.text === "" && edit.end > edit.start);
    if (same) same.text = insertion.text;
    else edits.push({ start: at, end: at, text: insertion.text });
  }
  edits.sort((left, right) => left.start - right.start || left.end - right.end);
  if (applyTextEdits(source, edits) !== written) return { refused: CANNOT_PLACE_COMMENT };
  const before = await renderedPage(source, context);
  return { edits, rendered: { id: thread.id, before, after: placed.rendered.after } };
}
