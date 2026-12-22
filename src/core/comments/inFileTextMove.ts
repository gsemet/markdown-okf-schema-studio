/**
 * The edits that move the two markers of a thread written on text (CR 629). The thread block stays
 * where it is. The new passage is placed as a new comment would be, on the document without the
 * markers of the thread, and checked by the same renders; the result is then written as edits of the
 * document as it is: the old markers removed, the new ones inserted. The start is placed by the catalogue
 * of `inFilePlacement`, so it can be dragged to the first character of any block. A place whose reading
 * (`resolveStart`) is not the first selected character, which is a placement that widens to the whole
 * block, is refused: a move never widens the passage.
 */

import { applyTextEdits, type TextEdit } from "../edits/textEdit";
import { scanSource } from "../mapping/rawCopyScan";
import { CANNOT_PLACE_COMMENT, offsetOutsideConstruct, planNewThread, renderedPage, selectionOffsets, type PlacedRender } from "./inFilePlacement";
import type { CommentSelection } from "./inFileFormat";
import { readThreadSource, textBetween } from "./inFileSource";
import { holds, resolveStart, textRegionAt } from "./inFileStart";
import { afterRemoval, beforeRemoval, insertedAt } from "./inFileRemovals";
import { planDelete, type DocumentThread } from "./inFileThreads";
import type { MystRenderContext } from "../render/mystRenderer";

/** What a move comes to: edits (none when the passage is the one it holds), and the pages checked. */
export type PlannedTextMove =
  | { edits: TextEdit[]; rendered?: PlacedRender }
  | { refused: string };

/** The offset of the first visible character at or after `offset` of `bare`, in the text `edits` write. */
function shifted(bare: string, edits: readonly TextEdit[], offset: number): number {
  let at = offset;
  while (at < bare.length && holds(bare, at)) at += 1;
  let added = 0;
  for (const edit of edits) if (edit.start <= at) added += edit.text.length - (edit.end - edit.start);
  return at + added;
}

/** Whether the start of the thread `id` in `written` reads at `offset`. */
async function startsAt(written: string, id: string, offset: number): Promise<boolean> {
  const thread = (await readThreadSource(written)).threads.find((one) => one.id === id);
  return thread !== undefined && resolveStart(written, thread) === offset;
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
  if (textRegionAt(scan, wanted.start)?.key !== key || textRegionAt(scan, wanted.end - 1)?.key !== key) {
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
  const endGap = bare.slice(Math.min(last.start, endAt), Math.max(last.start, endAt));
  if (!/^\s*$/u.test(endGap)) return { refused: CANNOT_PLACE_COMMENT };
  const written = applyTextEdits(bare, placed.edits);
  if (!(await startsAt(written, thread.id, shifted(bare, placed.edits, startAt)))) return { refused: CANNOT_PLACE_COMMENT };
  if (written === source) return { edits: [] };
  const edits = insertedAt(removals, placed.edits);
  if (applyTextEdits(source, edits) !== written) return { refused: CANNOT_PLACE_COMMENT };
  const before = await renderedPage(source, context);
  return { edits, rendered: { id: thread.id, before, after: placed.rendered.after } };
}
