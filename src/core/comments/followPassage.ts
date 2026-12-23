/**
 * Where a passage of a text is in a later version of that text. A place is certain when the passage
 * sits in a run of lines that is the same in both texts, and that run holds, at or above the passage
 * and at or below it, a line found only once in each text (the start and the end of the document
 * count as such lines, a blank line does not). The run may have moved as a whole. Lines are compared
 * without their line endings. Linear in the length of both texts. A passage with no certain place is
 * followed only when its own block was edited around it (`sameBlock.ts`).
 *
 * Pure module: no DOM and no host API.
 */

import { lineOf, scanSource } from "../mapping/rawCopyScan";
import type { LineSpan } from "../mapping/lineDiff";
import type { CodeTarget } from "./codeTarget";
import type { CommentSelection } from "./inFileFormat";
import { selectionOffsets, type SourceRange } from "./inFilePlacement";
import { sameBlockEdited } from "./sameBlock";

/** Why a passage was not followed: its source is no longer there, or its place cannot be told for sure. */
export type FollowFailure = "changed" | "doubtful";

/** A text as lines: their content, their line endings (empty after a last line without one) and their offsets. */
export interface TextLines {
  lines: string[];
  eols: string[];
  starts: number[];
}

export function textLines(text: string): TextLines {
  const parts = text.split(/(\r\n|\n|\r)/u);
  const result: TextLines = { lines: [], eols: [], starts: [] };
  let start = 0;
  for (let index = 0; index < parts.length; index += 2) {
    const line = parts[index]!;
    const eol = parts[index + 1] ?? "";
    // What follows the last line ending is no line.
    if (line === "" && eol === "") break;
    result.lines.push(line);
    result.eols.push(eol);
    result.starts.push(start);
    start += line.length + eol.length;
  }
  return result;
}

export const isBlankLine = (line: string): boolean => line.trim() === "";

/** How many times each line that is not blank is written, and where it first is. */
function catalogue(lines: readonly string[]): Map<string, { count: number; index: number }> {
  const found = new Map<string, { count: number; index: number }>();
  lines.forEach((line, index) => {
    if (isBlankLine(line)) return;
    const entry = found.get(line);
    if (entry) entry.count += 1;
    else found.set(line, { count: 1, index });
  });
  return found;
}

/**
 * The lines found once in each of two texts, in the order of the old one, between the two ends of
 * the documents (`-1` and the number of lines).
 */
export interface Alignment {
  old: readonly string[];
  current: readonly string[];
  /** The old indexes of those lines. */
  from: number[];
  /** Their indexes in the current text. */
  to: number[];
  /** `intact[k]`: the lines between `from[k - 1]` and `from[k]` are all there, in one run with both. */
  intact: boolean[];
}

/** True when the old lines `first..last` stand in the current text `shift` lines further. */
function same(alignment: Pick<Alignment, "old" | "current">, first: number, last: number, shift: number): boolean {
  for (let index = first; index <= last; index += 1) {
    if (alignment.current[index + shift] !== alignment.old[index]) return false;
  }
  return true;
}

export function alignLines(old: readonly string[], current: readonly string[]): Alignment {
  const theirs = catalogue(current);
  const mine = catalogue(old);
  const from = [-1];
  const to = [-1];
  old.forEach((line, index) => {
    const other = theirs.get(line);
    if (mine.get(line)?.count !== 1 || other?.count !== 1) return;
    from.push(index);
    to.push(other.index);
  });
  from.push(old.length);
  to.push(current.length);
  const intact = from.map((end, k) => {
    if (k === 0) return false;
    const shift = to[k]! - end;
    return to[k - 1]! - from[k - 1]! === shift && same({ old, current }, from[k - 1]! + 1, end - 1, shift);
  });
  return { old, current, from, to, intact };
}

/** The first index of the ascending `values` that holds `value` or more. */
function lowerBound(values: readonly number[], value: number): number {
  let low = 0;
  let high = values.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (values[middle]! < value) low = middle + 1;
    else high = middle;
  }
  return low;
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-084
/** The current index of the old line `first` when the old lines `first..last` have a certain place. */
export function certainPlace(alignment: Alignment, first: number, last: number): number | undefined {
  const k = lowerBound(alignment.from, first);
  const shift = alignment.to[k]! - alignment.from[k]!;
  // A line of the passage found once counts for both sides.
  if (alignment.from[k]! <= last) return same(alignment, first, last, shift) ? first + shift : undefined;
  return alignment.intact[k] ? first + shift : undefined;
}

/** Both texts read once: their lines and the lines found once in each. */
interface Versions {
  old: TextLines;
  current: TextLines;
  alignment: Alignment;
}

function versions(oldText: string, newText: string): Versions {
  const old = textLines(oldText);
  const current = textLines(newText);
  return { old, current, alignment: alignLines(old.lines, current.lines) };
}

/** The 0-based line that holds `offset`. */
const lineAt = (text: TextLines, offset: number): number => lowerBound(text.starts, offset + 1) - 1;

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-084
/**
 * Where the lines `span` (1-based, inclusive) of `oldText` are in `newText`, for a passage that must
 * be untouched as a whole (a whole block, a picture that takes its own lines).
 */
export function followLines(oldText: string, newText: string, span: LineSpan): LineSpan | FollowFailure {
  return spanIn(versions(oldText, newText), span);
}

function spanIn({ old: { lines: old }, current: { lines: current }, alignment }: Versions, span: LineSpan): LineSpan | FollowFailure {
  const first = span.start - 1;
  const last = span.end - 1;
  if (first < 0 || last < first || last >= old.length) return "doubtful";
  const place = certainPlace(alignment, first, last);
  if (place !== undefined) return { start: place + 1, end: place + 1 + last - first };
  const written = `\n${old.slice(first, last + 1).join("\n")}\n`;
  return `\n${current.join("\n")}\n`.includes(written) ? "doubtful" : "changed";
}

const WORD = /^[\p{L}\p{N}_]$/u;

/** Whether the characters on both sides of the offset `at` of `text` are parts of one word. */
function inWord(text: string, at: number): boolean {
  const before = [...text.slice(Math.max(0, at - 2), at)].at(-1) ?? "";
  const after = [...text.slice(at, at + 2)][0] ?? "";
  return WORD.test(before) && WORD.test(after);
}

/** The first two places of `passage` in `text`. */
function occurrences(text: string, passage: string): number[] {
  const found: number[] = [];
  for (let at = text.indexOf(passage); at >= 0 && found.length < 2; at = text.indexOf(passage, at + 1)) found.push(at);
  return found;
}

/** The number of blocks (runs of lines that are not blank) of the lines `first..last` of `lines`. */
function blocks(lines: readonly string[], first: number, last: number): number {
  let count = 0;
  for (let index = first; index <= last; index += 1) {
    if (!isBlankLine(lines[index]!) && (index === first || isBlankLine(lines[index - 1]!))) count += 1;
  }
  return count;
}

/** The offset of the start of each line of `lines` in their text joined by LF. */
function joinedStarts(lines: readonly string[]): number[] {
  let start = 0;
  return lines.map((line) => {
    const at = start;
    start += line.length + 1;
    return at;
  });
}

/**
 * The passage of the lines `first..last` when its place is not certain: its source text must be
 * written once, in both texts, between the nearest lines found once above and below, and in its own
 * block, edited around it. Written anywhere else, it was removed.
 */
function followInWindow(
  alignment: Alignment,
  first: number,
  last: number,
  startColumn: number,
  length: number,
): { start: [number, number]; end: [number, number] } | FollowFailure {
  const above = lowerBound(alignment.from, first) - 1;
  const below = lowerBound(alignment.from, last + 1);
  if (alignment.to[above]! >= alignment.to[below]!) return "doubtful";
  const oldFirst = alignment.from[above]! + 1;
  const newFirst = alignment.to[above]! + 1;
  const oldLines = alignment.old.slice(oldFirst, alignment.from[below]);
  const newLines = alignment.current.slice(newFirst, alignment.to[below]);
  const oldWindow = oldLines.join("\n");
  const newWindow = newLines.join("\n");
  const oldStarts = joinedStarts(oldLines);
  const newStarts = joinedStarts(newLines);
  const at = oldStarts[first - oldFirst]! + startColumn;
  const passage = oldWindow.slice(at, at + length);
  if (occurrences(oldWindow, passage).length !== 1) return "doubtful";
  const found = occurrences(newWindow, passage);
  if (found.length !== 1) return found.length === 0 ? "changed" : "doubtful";
  const moved = found[0]!;
  // A word that grew or was cut is a changed passage.
  if (inWord(oldWindow, at) !== inWord(newWindow, moved) || inWord(oldWindow, at + length) !== inWord(newWindow, moved + length)) {
    return "changed";
  }
  const position = (offset: number): [number, number] => {
    const line = lowerBound(newStarts, offset + 1) - 1;
    return [line, offset - newStarts[line]!];
  };
  const start = position(moved);
  const end = position(moved + length - 1);
  // Written in another block, it was removed and written elsewhere.
  const oldStart = first - oldFirst;
  const oldEnd = last - oldFirst;
  const fromAbove = blocks(oldLines, 0, oldStart) === blocks(newLines, 0, start[0])
    && blocks(oldLines, 0, oldEnd) === blocks(newLines, 0, end[0]);
  const fromBelow = blocks(oldLines, oldStart, oldLines.length - 1) === blocks(newLines, start[0], newLines.length - 1)
    && blocks(oldLines, oldEnd, oldLines.length - 1) === blocks(newLines, end[0], newLines.length - 1);
  if (!fromAbove && !fromBelow) return "changed";
  const was = { first, last, startColumn, endColumn: at + length - oldStarts[oldEnd]! };
  const now = { first: newFirst + start[0], startColumn: start[1], last: newFirst + end[0], endColumn: end[1] + 1 };
  if (!sameBlockEdited(alignment.old, alignment.current, was, now)) return "changed";
  return { start: [newFirst + start[0], start[1]], end: [newFirst + end[0], end[1] + 1] };
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-084
/**
 * Where the passage `range` (source offsets of its first character and just after its last one) of
 * `oldText` is in `newText`: with its lines when their place is certain, else, when only other
 * characters of its own block changed, where its source text is in that block.
 */
export function followRange(oldText: string, newText: string, range: Pick<SourceRange, "start" | "end">): SourceRange | FollowFailure {
  if (range.start < 0 || range.end <= range.start || range.end > oldText.length) return "doubtful";
  return rangeIn(versions(oldText, newText), range);
}

function rangeIn({ old, current, alignment }: Versions, range: Pick<SourceRange, "start" | "end">): SourceRange | FollowFailure {
  const first = lineAt(old, range.start);
  const last = lineAt(old, range.end - 1);
  const column = (line: number, offset: number): number => Math.min(offset - old.starts[line]!, old.lines[line]!.length);
  const startColumn = column(first, range.start);
  const endColumn = column(last, range.end);
  const place = certainPlace(alignment, first, last);
  if (place !== undefined) {
    return {
      kind: "offsets",
      start: current.starts[place]! + startColumn,
      end: current.starts[place + last - first]! + endColumn,
    };
  }
  let length = endColumn - startColumn;
  for (let line = first; line < last; line += 1) length += old.lines[line]!.length + 1;
  if (length <= 0) return "doubtful";
  const found = followInWindow(alignment, first, last, startColumn, length);
  if (typeof found === "string") return found;
  return {
    kind: "offsets",
    start: current.starts[found.start[0]]! + found.start[1],
    end: current.starts[found.end[0]]! + found.end[1],
  };
}

/** A selection followed into a later text. */
export interface FollowedSelection {
  /** What to plan the comment with on the new text. */
  selection: CommentSelection | SourceRange;
  /** The source range of the passage in the old and in the new text, when the old text holds its two ends. */
  passage?: { old: SourceRange; new: SourceRange };
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-084
/**
 * Where the selection made on `oldText` is in `newText`. The result is the selection with its new
 * lines when the lines of its elements moved as they are (the page's element text still holds), and
 * else the new source offsets of the passage.
 */
export function followSelection(oldText: string, newText: string, selection: CommentSelection): FollowedSelection | FollowFailure {
  const read = versions(oldText, newText);
  const { lines } = read.old;
  const [top, bottom] = selection.kind === "block"
    ? [selection.line, Math.max(selection.line, selection.endLine)]
    : [selection.start.line, Math.max(selection.start.line, selection.end.line, selection.end.endLine)];
  // The lines of a rendered block can run into the blank lines after it, which are not the block.
  let end = Math.min(bottom, lines.length);
  while (end > top && isBlankLine(lines[end - 1]!)) end -= 1;
  const element = spanIn(read, { start: top, end });
  if (selection.kind === "block") {
    return typeof element === "string"
      ? element
      : { selection: { kind: "block", line: element.start, endLine: element.end } };
  }
  const shift = typeof element === "string" ? undefined : element.start - top;
  const moved: CommentSelection | undefined = shift === undefined ? undefined : {
    kind: "range",
    start: { ...selection.start, line: selection.start.line + shift, endLine: selection.start.endLine + shift },
    end: { ...selection.end, line: selection.end.line + shift, endLine: selection.end.endLine + shift },
  };
  const from = selectionOffsets(oldText, selection);
  // An end the source does not hold as read: only the untouched lines of the elements tell the place.
  if (!from || from.end <= from.start) return moved ? { selection: moved } : element as FollowFailure;
  const to = rangeIn(read, from);
  if (typeof to === "string") return to;
  const asRead = moved && lineAt(read.current, to.start) - lineAt(read.old, from.start) === shift;
  return { selection: asRead ? moved : to, passage: { old: from, new: to } };
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-084
/**
 * The target of a passage of a code block after it moved from `from` (in `oldText`) to `to` (in
 * `newText`): its positions count the lines and the columns of the block's content. `undefined` when
 * a text has no code block there.
 */
export function followCodeTarget(
  oldText: string,
  newText: string,
  from: SourceRange,
  to: SourceRange,
  target: CodeTarget,
): CodeTarget | undefined {
  const places = (text: string, range: SourceRange) => {
    const scan = scanSource(text);
    return [range.start, range.end].map((offset) => {
      // The last character of the passage is the one before its end.
      const line = lineOf(scan, offset === range.end ? offset - 1 : offset);
      const info = scan.lines[line]!;
      const block = scan.nodes.filter((node) => ["fence", "code", "icode"].includes(node.kind)
        && node.firstLine <= line && line <= node.lastLine).at(-1);
      return block && {
        line: line - block.firstLine - block.openLines,
        column: [...text.slice(info.start + info.textFrom, offset)].length,
      };
    });
  };
  const [oldStart, oldEnd] = places(oldText, from);
  const [newStart, newEnd] = places(newText, to);
  if (!oldStart || !oldEnd || !newStart || !newEnd) return undefined;
  return {
    ...target,
    start: {
      line: target.start.line + newStart.line - oldStart.line,
      column: target.start.column + newStart.column - oldStart.column,
    },
    end: {
      line: target.end.line + newEnd.line - oldEnd.line,
      column: target.end.column + newEnd.column - oldEnd.column,
    },
  };
}
