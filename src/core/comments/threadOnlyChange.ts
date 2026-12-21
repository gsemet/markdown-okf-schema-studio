/**
 * Recognises a thread-only change: the edit of a comment action that changes nothing of the rendered
 * page but its thread markers and the lines that follow the edit. Pure: no host API, no parser of the
 * page. The rule is deliberately narrow; it says "not thread-only" (`undefined`) whenever it cannot
 * show that the page of the new text differs from the page shown only by what the update carries.
 */

import { applyTextEdits, sourceLines, type SourceLines, type TextEdit } from "../edits/textEdit";
import { shownBlankLines } from "../mapping/blankRuns";
import { findThreadComments, type DocumentThread } from "./inFileThreads";
import { threadTag } from "./inFileFormat";
import { MAX_UPDATE_ENTRIES, type LineShift, type MarkerRemoval, type ThreadChangeUpdate } from "./threadChangeUpdate";

/** The comment actions whose edits the rule can show thread-only. */
export type ThreadActionKind = "reply" | "resolve" | "delete" | "retarget";

export interface ThreadChangeInput {
  /** The text before the action: the text of the stage the page shows. */
  before: string;
  /** The edits of the action, offsets of `before`, in order, not overlapping. */
  edits: readonly TextEdit[];
  /** The thread the action changes, read from `before`. */
  thread: DocumentThread;
  kind: ThreadActionKind;
}

const MAX_CHUNK_LINES = 400;
const WORD = /[\p{L}\p{N}]/u;
const SPACE = /[ \t]/u;
const LEADING_SAFE = /^(?:#{1,6}[ \t]+\S|[\p{L}\p{N}])/u;
const LIST_NUMBER = /^\d+[.)](?:[ \t]|$)/u;

/** The 1-based line of an offset. */
export function lineAt(lines: SourceLines, offset: number): number {
  let low = 0;
  let high = lines.count - 1;
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if (lines.start(middle) <= offset) low = middle;
    else high = middle - 1;
  }
  return low + 1;
}

const breaks = (text: string): number => (text.match(/\r\n|\n|\r/gu) ?? []).length;

/**
 * The steps of the line map of `edits`: each edit that adds or removes line breaks moves the lines
 * from the one its end stands on. Such an edit must start and end on a line start (or the end of the
 * text), else the lines it touches would be partly moved: `undefined`.
 */
export function lineMapOf(before: string, edits: readonly TextEdit[]): LineShift[] | undefined {
  const lines = sourceLines(before);
  const atLineStart = (offset: number): boolean => offset === before.length || offset === 0
    || lines.start(lineAt(lines, offset) - 1) === offset;
  const steps: LineShift[] = [];
  for (const edit of edits) {
    const delta = breaks(edit.text) - breaks(before.slice(edit.start, edit.end));
    if (delta === 0) continue;
    const trailingBreak = edit.start > 0 && edit.end === before.length && !atLineStart(edit.start);
    if (!trailingBreak && !(atLineStart(edit.start) && atLineStart(edit.end))) return undefined;
    const from = lineAt(lines, edit.end);
    const last = steps[steps.length - 1];
    if (last && last.from === from) last.delta += delta;
    else if (last && last.from > from) return undefined;
    else steps.push({ from, delta });
  }
  return steps.filter((step) => step.delta !== 0);
}

/** Whether the block is whole lines of its own: only blanks before it and after it on its lines. */
function wholeLines(before: string, lines: SourceLines, block: { start: number; end: number }): boolean {
  const first = lineAt(lines, block.start) - 1;
  const last = lineAt(lines, block.end - 1) - 1;
  return before.slice(lines.start(first), block.start).trim() === ""
    && before.slice(block.end, lines.end(last)).trim() === "";
}

/** Rule A: the edits stay inside the thread block and leave it one valid block comment. */
function insideBlockOnly(input: ThreadChangeInput, after: string): boolean {
  const { before, edits, thread } = input;
  const { block } = thread;
  if (edits.length === 0 || !wholeLines(before, sourceLines(before), block)) return false;
  let delta = 0;
  for (const edit of edits) {
    // Only the header line is rewritten with its own `<!--`; no edit closes the comment or opens another.
    const opens = edit.text.split("<!--").length - 1;
    const header = edit.start === block.start && opens === 1 && edit.text.startsWith("<!--");
    if (edit.start < block.start || edit.end > block.end || edit.text.includes("-->") || (opens > 0 && !header)) return false;
    delta += edit.text.length - (edit.end - edit.start);
  }
  const text = after.slice(block.start, block.end + delta);
  if (!text.startsWith("<!--") || !text.endsWith("-->") || text.indexOf("-->") !== text.length - 3) return false;
  const tag = threadTag(text.slice(4, -3));
  return tag?.kind === "thread" && tag.id === thread.id;
}

interface InvisibleBlock { first: number; last: number }

/** The lines (0-based) of the thread blocks of `before` that stand alone on whole lines. */
function invisibleBlocks(before: string, lines: SourceLines): InvisibleBlock[] {
  const found: InvisibleBlock[] = [];
  for (const comment of findThreadComments(before)) {
    if (threadTag(comment.body)?.kind !== "thread") continue;
    if (!wholeLines(before, lines, comment)) continue;
    found.push({ first: lineAt(lines, comment.start) - 1, last: lineAt(lines, comment.end - 1) - 1 });
  }
  return found;
}

/** The spaces a line starts with; `undefined` when it is indented by a tab or by more than three spaces. */
function indentOf(text: string): number | undefined {
  const spaces = /^ */u.exec(text)![0].length;
  return spaces <= 3 && !/^ *\t/u.test(text) ? spaces : undefined;
}

/** Whether a line of a chunk the removal touches cannot join with the other side: a plain paragraph or heading line, at `indent`. */
function safeLine(text: string, indent: number): boolean {
  if (indent > 0 && !text.startsWith(" ".repeat(indent))) return false;
  const rest = text.slice(indent);
  return LEADING_SAFE.test(rest) && !LIST_NUMBER.test(rest);
}

interface RemovedRun { first: number; last: number }

/**
 * A run of whole lines removed from between two blocks lets them touch. They cannot change shape (a
 * list that continues, an indented code block that joins) when the lines of both chunks start like
 * plain paragraphs or headings, at the indentation of the run; and a line must remain between them.
 */
function neighboursStaySeparate(
  lines: SourceLines,
  invisible: readonly InvisibleBlock[],
  removed: ReadonlySet<number>,
  run: RemovedRun,
  indent: number,
): boolean {
  const hidden = new Set<number>();
  for (const block of invisible) for (let index = block.first; index <= block.last; index += 1) hidden.add(index);
  const blank = (index: number): boolean => lines.text(index).trim() === "";
  const real = (index: number): boolean => !removed.has(index) && !hidden.has(index) && !blank(index);
  const end = lines.text(lines.count - 1) === "" ? lines.count - 1 : lines.count;
  let before = run.first - 1;
  while (before >= 0 && !real(before)) before -= 1;
  let after = run.last + 1;
  while (after < end && !real(after)) after += 1;
  const chunk = (from: number, step: 1 | -1, limit: number): boolean => {
    let count = 0;
    for (let index = from; step === 1 ? index < limit : index >= limit; index += step) {
      if (!real(index)) break;
      count += 1;
      if (count > MAX_CHUNK_LINES || !safeLine(lines.text(index), indent)) return false;
    }
    return true;
  };
  if (before >= 0 && !chunk(before, -1, 0)) return false;
  if (after < end && !chunk(after, 1, end)) return false;
  if (before < 0 || after >= end) return true;
  // A line must remain between the two neighbours (a blank one, or another thread block).
  for (let index = before + 1; index < after; index += 1) {
    if (!removed.has(index)) return true;
  }
  return false;
}

/** Whether removing the marker comment at `[start, end)` of its line leaves the rendered text as it is. */
function markerRemovable(line: string, from: number, to: number): boolean {
  const previous = line[from - 1];
  const next = line[to];
  const prefix = line.slice(0, from);
  if (/<img(?=[\s/>])/iu.test(line) || /!\[/u.test(line)) return false;
  if ((prefix.match(/`/gu) ?? []).length % 2 === 1 || (prefix.match(/\$/gu) ?? []).length % 2 === 1) return false;
  if (/\]\([^)\s]*$/u.test(prefix) || /<[^>\s]*$/u.test(prefix) || /<[^>]*$/u.test(prefix)) return false;
  const afterWord = previous !== undefined && WORD.test(previous)
    && (next === undefined || WORD.test(next) || SPACE.test(next) || /[.,;:!?]/u.test(next));
  const afterSpace = previous !== undefined && SPACE.test(previous) && next !== undefined && WORD.test(next)
    && WORD.test(prefix);
  return afterWord || afterSpace;
}

/** The runs of consecutive lines of `removed`. */
function runsOf(removed: ReadonlySet<number>): RemovedRun[] {
  const sorted = [...removed].sort((left, right) => left - right);
  const runs: RemovedRun[] = [];
  for (const index of sorted) {
    const last = runs[runs.length - 1];
    if (last && last.last + 1 === index) last.last = index;
    else runs.push({ first: index, last: index });
  }
  return runs;
}

/**
 * The lines an edit removes whole: from the line its start stands on to the line before its end. A
 * partly removed line gives `undefined`.
 */
function coveredLines(lines: SourceLines, edit: TextEdit): number[] | undefined {
  let index = lineAt(lines, edit.start) - 1;
  if (lines.start(index) < edit.start) index += 1;
  if (index > 0 && edit.start < lines.end(index - 1)) return undefined;
  const covered: number[] = [];
  for (; index < lines.count && lines.start(index) < edit.end; index += 1) {
    if (lines.end(index) > edit.end) return undefined;
    covered.push(index);
  }
  return covered.length > 0 ? covered : undefined;
}

/** Rule B: the edits remove the markers (inside their lines, or as lines of their own) and the thread block as whole lines. */
function deletionOnly(input: ThreadChangeInput, after: string, invisible: readonly InvisibleBlock[]): MarkerRemoval[] | undefined {
  const { before, edits, thread } = input;
  const lines = sourceLines(before);
  if (thread.starts.length > 1 || thread.ends.length > 1 || !wholeLines(before, lines, thread.block)) return undefined;
  const markers = [
    ...thread.starts.map((comment) => ({ comment, side: "start" as const })),
    ...thread.ends.map((comment) => ({ comment, side: "end" as const })),
  ];
  const firstBlock = lineAt(lines, thread.block.start) - 1;
  const lastBlock = lineAt(lines, thread.block.end - 1) - 1;
  const removals: MarkerRemoval[] = [];
  const markerLines: Array<{ index: number; removal: MarkerRemoval }> = [];
  const removedLines = new Set<number>();
  let blockSeen = false;
  for (const edit of edits) {
    if (edit.text !== "") return undefined;
    const marker = markers.find((entry) => entry.comment.start === edit.start && entry.comment.end === edit.end);
    if (marker) {
      const index = lineAt(lines, edit.start) - 1;
      if (lineAt(lines, edit.end) - 1 !== index || !markerRemovable(lines.text(index), edit.start - lines.start(index), edit.end - lines.start(index))) {
        return undefined;
      }
      removals.push({ id: thread.id, side: marker.side });
      continue;
    }
    // One run of whole lines: the block, the markers that stand on lines of their own, and at most two blank lines (one for a marker line that was written with one).
    const covered = coveredLines(lines, edit);
    if (!covered) return undefined;
    const inBlock = covered.filter((index) => index >= firstBlock && index <= lastBlock).length;
    if (inBlock > 0) {
      if (blockSeen || inBlock !== lastBlock - firstBlock + 1) return undefined;
      blockSeen = true;
    }
    let blanks = 0;
    for (const index of covered) {
      removedLines.add(index);
      if (index >= firstBlock && index <= lastBlock) continue;
      const text = lines.text(index);
      const own = markers.find((entry) => lineAt(lines, entry.comment.start) - 1 === index
        && before.slice(entry.comment.start, entry.comment.end) === text.trim()
        && !markerLines.some((seen) => seen.removal.side === entry.side));
      if (own) {
        const removal: MarkerRemoval = { id: thread.id, side: own.side };
        removals.push(removal);
        markerLines.push({ index, removal });
      } else if (text.trim() === "" && blanks < 2) {
        blanks += 1;
      } else {
        return undefined;
      }
    }
  }
  if (!blockSeen || removals.length !== markers.length) return undefined;
  if (applyTextEdits(before, edits) !== after) return undefined;
  const shown = invisible.filter((block) => !removedLines.has(block.first));
  for (const run of runsOf(removedLines)) {
    let first = run.first;
    while (first <= run.last && lines.text(first).trim() === "") first += 1;
    const indent = indentOf(lines.text(first));
    if (indent === undefined) return undefined;
    const ownMarkers = markerLines.filter((entry) => entry.index >= run.first && entry.index <= run.last);
    // A marker inside a list item stands between blank lines: its neighbours alone cannot show the list stays as it is.
    const blankAround = (index: number): boolean => (index - 1 < 0 || lines.text(index - 1).trim() === "")
      && (index + 1 >= lines.count || lines.text(index + 1).trim() === "");
    for (const entry of ownMarkers) {
      if (indentOf(lines.text(entry.index)) !== indent || (indent > 0 && !blankAround(entry.index))) return undefined;
    }
    if (!neighboursStaySeparate(lines, shown, removedLines, run, indent)) return undefined;
  }
  // The marker that ends the page takes the line break the renderer wrote before it.
  const end = lines.text(lines.count - 1) === "" ? lines.count - 1 : lines.count;
  const hiddenLines = new Set<number>();
  for (const block of shown) for (let index = block.first; index <= block.last; index += 1) hiddenLines.add(index);
  for (const { index, removal } of markerLines) {
    let last = true;
    for (let next = index + 1; next < end && last; next += 1) {
      last = removedLines.has(next) || hiddenLines.has(next) || lines.text(next).trim() === "";
    }
    removal.lineBreak = last ? "before" : "after";
  }
  return removals;
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-076
/**
 * The update of the page for the edits of one comment action, or `undefined` when the change is not
 * shown to be thread-only.
 */
export function classifyThreadChange(input: ThreadChangeInput): ThreadChangeUpdate | undefined {
  const { before, edits, kind, thread } = input;
  if (thread.reason !== undefined && kind !== "delete") return undefined;
  if (edits.some((edit) => edit.start < 0 || edit.end < edit.start || edit.end > before.length)) return undefined;
  const after = applyTextEdits(before, edits);
  if (after === before) return undefined;
  let remove: MarkerRemoval[] = [];
  if (kind === "reply" || kind === "resolve" || kind === "retarget") {
    if (!insideBlockOnly(input, after)) return undefined;
  } else {
    const lines = sourceLines(before);
    const found = deletionOnly(input, after, invisibleBlocks(before, lines));
    if (!found) return undefined;
    remove = found;
  }
  const lineMap = lineMapOf(before, edits);
  if (!lineMap || lineMap.length > MAX_UPDATE_ENTRIES || remove.length > MAX_UPDATE_ENTRIES) return undefined;
  const blankRuns = shownBlankLines(after).map((run) => `${run.line}-${run.endLine}`).join(" ");
  return { lineMap, blankRuns, remove, add: [] };
}
