/**
 * Recognises the move of the two markers of a text thread whose page differs from the page shown only
 * by the places of the thread's marker elements and the numbers of the lines after the edit (CR 629).
 * Like a new thread (threadCreateChange.ts) the proof is the render itself: the page of the text before
 * and the page of the text after, each without the two marker elements of the thread, must be equal
 * once the line numbers follow the line map. Anything else says "not thread-only" (`undefined`) and the
 * page is rendered. Pure module: no host API.
 */

import { applyTextEdits, type TextEdit } from "../edits/textEdit";
import { shownBlankLines } from "../mapping/blankRuns";
import type { PlacedRender } from "./inFilePlacement";
import { insertionLineMap, withoutMarkers } from "./threadCreateChange";
import { renumberHtml } from "./threadChangeLines";
import { MAX_UPDATE_ENTRIES, type LineShift, type MarkerAddition, type MarkerRemoval, type ThreadChangeUpdate } from "./threadChangeUpdate";
import { lineMapOf } from "./threadOnlyChange";
import { placePoints, type ScanPoint } from "./threadHtmlScan";

export interface MoveChangeInput {
  /** The text before the move: the text of the stage the page shows. */
  before: string;
  /** The edits of the move, offsets of `before`, in order, not overlapping. */
  edits: readonly TextEdit[];
  /** The page of `before` (`before`) and of the text the edits write (`after`), and the thread's ID. */
  rendered: PlacedRender;
}

const breaks = (text: string): number => (text.match(/\r\n|\n|\r/gu) ?? []).length;

/**
 * The line map of the edits: none when no edit adds or removes a line break; the map of removals when
 * every edit that changes the lines only removes; the map of insertions when they all only insert.
 */
function moveLineMap(before: string, edits: readonly TextEdit[]): LineShift[] | undefined {
  const changing = edits.filter((edit) => breaks(edit.text) !== breaks(before.slice(edit.start, edit.end)));
  if (changing.length === 0) return [];
  if (changing.every((edit) => edit.text === "")) return lineMapOf(before, edits);
  if (edits.every((edit) => edit.start === edit.end)) return insertionLineMap(before, edits);
  return undefined;
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-083
/**
 * The update of the page for the edits that move the markers of a thread, or `undefined` when the
 * page of the new text is not shown to be the page shown with the two marker elements elsewhere.
 */
export function classifyMove(input: MoveChangeInput): ThreadChangeUpdate | undefined {
  const { before, edits, rendered } = input;
  if (edits.length === 0 || edits.some((edit) => edit.start < 0 || edit.end < edit.start || edit.end > before.length)) return undefined;
  const lineMap = moveLineMap(before, edits);
  if (!lineMap || lineMap.length > MAX_UPDATE_ENTRIES) return undefined;
  const old = withoutMarkers(rendered.before, rendered.id);
  const stripped = withoutMarkers(rendered.after, rendered.id);
  const renumbered = old ? renumberHtml(old.page, lineMap) : undefined;
  if (!old || !stripped || renumbered === undefined || renumbered !== stripped.page) return undefined;
  const points: ScanPoint[] = stripped.found.map((one) => ({ at: one.at, block: one.tag === "div", last: one.last }));
  const places = placePoints(stripped.page, points);
  if (!places) return undefined;
  const remove: MarkerRemoval[] = old.found.map((one) => ({
    id: rendered.id, side: one.side, ...(one.tag === "div" ? { lineBreak: one.last ? "before" as const : "after" as const } : {}),
  }));
  const add: MarkerAddition[] = stripped.found.map((one, index) => ({
    id: rendered.id, side: one.side, tag: one.tag, gap: one.gap, ...places[index]!,
  }));
  const after = applyTextEdits(before, edits);
  const blankRuns = shownBlankLines(after).map((run) => `${run.line}-${run.endLine}`).join(" ");
  return { lineMap, blankRuns, remove, add };
}
