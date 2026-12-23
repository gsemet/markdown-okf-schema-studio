/**
 * Repair of an old start marker placement (CR 653, REVIEW-055). A start marker was once written at
 * the end of the text line before the word the passage starts on (before a heading, a paragraph, a list
 * item, a container's first line), or glued to the text it starts. Those documents are read right
 * (`resolveStart`); the next save writes them in the form the planner writes today: the start marker
 * moves to the place the catalogue (`inFileCatalogue`) gives for the word the passage starts on, and
 * the end marker stays. A passage that starts in a container's title and ends in its body becomes a
 * whole-container passage. Pure module: it reads the source only (no render) and returns text edits.
 */

import { applyTextEdits, type TextEdit } from "../edits/textEdit";
import { lineOf, scanSource } from "../mapping/rawCopyScan";
import { containerPlaces, LINE_LEAD, markerLines, startPlaces, titleContainer } from "./inFileCatalogue";
import { afterRemoval, insertedAt } from "./inFileRemovals";
import { readThreadSource } from "./inFileSource";
import { commentsByStart, ownLine, resolveStart, type ScannedSource } from "./inFileStart";
import { linesOfRanges } from "./overlappingComments";
import { endMarkerEdit, findThreadComments, planDelete, startMarkerEdit, type DocumentThread } from "./inFileThreads";

/** A start marker comment, as the source writes it. */
const START_MARKER = /<!--[ \t]*COMMENT:[^\s:]+:start\b/u;
/** What may stand between a marker and the word it starts: white space, backslashes and other thread markers. */
const BETWEEN = /^(?:[ \t]|<!--[ \t]*COMMENT:[^\s:]+:(?:start|end)\b[^>]*-->)*$/u;

/**
 * True for the forms that are already right and need no parse: the marker before its word in the
 * middle of a line (R0), and alone on the line above a paragraph line (R2, R3).
 */
function plainlyRight(source: string, thread: DocumentThread, rs: number, scan: ReturnType<typeof scanSource>): boolean {
  const marker = thread.starts[0]!;
  const line = scan.lines[lineOf(scan, marker.start)]!;
  const word = scan.lines[lineOf(scan, rs)]!;
  if (line === word) {
    return BETWEEN.test(source.slice(marker.end, rs)) && !LINE_LEAD.test(source.slice(line.start, marker.start));
  }
  const below = scan.lines[lineOf(scan, marker.start) + 1];
  return below === word && word.kind === "para" && ownLine(source, marker) && /^[ \t>]*$/u.test(source.slice(word.start, rs))
    && /^[ \t]*(?:\r?\n|\r)[ \t>]*$/u.test(source.slice(marker.end, rs));
}

/** The edits that bring the start marker of `thread` to the catalogue's place, or none when it is there, or cannot be moved. */
async function repairThread(source: string, thread: DocumentThread, { scan, comments }: ScannedSource): Promise<TextEdit[]> {
  const marker = thread.starts[0]!;
  const end = thread.ends[0]!;
  const rs = resolveStart(source, thread, scan, comments);
  // A whole-block passage, or one that has no start: nothing moves.
  if (rs === undefined || ownLine(source, end)) return [];
  const titled = titleContainer(source, scan, rs);
  const whole = titled !== undefined && lineOf(scan, end.start) > titled.node.firstLine
    && end.start <= scan.lines[titled.node.closeLine ?? titled.node.lastLine]!.end;
  if (!whole && plainlyRight(source, thread, rs, scan)) return [];
  // The document without the markers that move; the places are found on it, as for a new comment.
  const removals = planDelete(source, { ...thread, starts: [marker], ends: whole ? [end] : [] }, true);
  const bare = applyTextEdits(source, removals);
  const word = afterRemoval(removals, rs);
  const bareScan = scanSource(bare);
  const text = source.slice(marker.start, marker.end);
  let insertions: TextEdit[];
  if (whole) {
    const container = titleContainer(bare, bareScan, word);
    if (!container) return [];
    const { start, end: last } = containerPlaces(bare, bareScan, container.node)[0]!;
    insertions = [startMarkerEdit(bare, start, thread.id, text), endMarkerEdit(bare, last, thread.id, source.slice(end.start, end.end))];
  } else {
    const blocks = (await readThreadSource(bare)).threads.map((one) => one.block);
    const blockLines = linesOfRanges(blocks.map((block) => [lineOf(bareScan, block.start), lineOf(bareScan, block.end - 1)] as const));
    const place = startPlaces(bare, bareScan, word, blockLines, markerLines(bare, bareScan))[0];
    if (!place) return [];
    // Right before the word, behind nothing but white space and other markers: where it is written.
    if (place.kind === "inline" && !place.tail && !place.lead && BETWEEN.test(source.slice(marker.end, rs))) return [];
    insertions = [startMarkerEdit(bare, place, thread.id, text), ...(place.kind === "inline" ? place.extra ?? [] : [])];
  }
  const written = applyTextEdits(bare, insertions);
  if (written === source) return [];
  const edits = insertedAt(removals, insertions);
  if (applyTextEdits(source, edits) !== written) return [];
  // The passage starts on the same word: the word moves with the insertions before it.
  const moved = word + insertions.reduce((sum, edit) => sum + (edit.start <= word ? edit.text.length : 0), 0);
  return await reads(written, thread, whole ? undefined : moved) ? edits : [];
}

/** Whether `thread` of `written` still has its two markers, and, for a start that moved, reads at `at`. */
async function reads(written: string, thread: DocumentThread, at: number | undefined): Promise<boolean> {
  const found = (await readThreadSource(written)).threads.find((one) => one.id === thread.id);
  if (!found || found.reason || found.starts.length !== 1 || found.ends.length !== 1) return false;
  return at === undefined || resolveStart(written, found) === at;
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-055
/**
 * The edits that move every misplaced start marker of `source` to the place the catalogue gives for the
 * word its passage starts on, or none. The old forms: a marker at the end of the text line before the
 * word (a heading, a paragraph, a list item, a container's first line, a table row), a marker glued to
 * the word of a line that opens with a sign (a list mark, a footnote mark, a task box, a table pipe), and
 * a passage that starts in a container's title and ends in its body (it becomes a whole-container
 * passage). A marker moves only when it is not already where the catalogue writes it and its own end
 * marker follows the word. The marker text is kept as written; the end marker stays; nothing else changes.
 */
export async function planMarkerRepair(source: string): Promise<TextEdit[]> {
  if (!START_MARKER.test(source)) return [];
  const { threads } = await readThreadSource(source);
  const candidates = threads.filter((thread) => !thread.reason && thread.starts.length === 1 && thread.ends.length === 1);
  if (candidates.length === 0) return [];
  const scanned: ScannedSource = { scan: scanSource(source), comments: commentsByStart(findThreadComments(source)) };
  const edits: TextEdit[] = [];
  const inOrder = [...candidates].sort((a, b) => a.starts[0]!.start - b.starts[0]!.start);
  for (const thread of inOrder) {
    const one = await repairThread(source, thread, scanned);
    // A repair that would touch what an earlier one wrote is left for the next save.
    const overlaps = one.some((edit) => edits.some((other) => edit.start < other.end && other.start < edit.end && (edit.end > edit.start || other.end > other.start)));
    if (one.length > 0 && !overlaps) edits.push(...one);
  }
  if (edits.length === 0) return edits;
  // Never a repair that loses a thread: every thread still reads after all of them.
  const final = applyTextEdits(source, edits);
  for (const thread of inOrder) if (!(await reads(final, thread, undefined))) return [];
  return edits;
}
