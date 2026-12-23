/**
 * Where the passage of a thread starts. The start marker is not always right before the first
 * selected character: a line never opens with the marker followed by text, so the planner writes it
 * alone on the line above the word (or alone after a list mark), and a thread written before that
 * rule has it at the end of the text before. One function reads the start from the source, and
 * everything that needs it uses it: the passage and the edge grips, the move planner and the
 * planner's own check. Pure module: it reads the source and its line scan only.
 */

import { regionAt, type Region } from "../mapping/rawCopyBalance";
import { lineOf, scanSource, type LineInfo, type RawNode, type RawScan } from "../mapping/rawCopyScan";
import { findThreadComments, type DocumentThread, type SourceComment } from "./inFileThreads";

/** A thread whose markers are read: only its first start and its first end marker count. */
export type StartMarkers = Pick<DocumentThread, "starts" | "ends">;

/** The thread comments of a source, by their offset. */
export type CommentsByStart = ReadonlyMap<number, SourceComment>;

export const commentsByStart = (comments: readonly SourceComment[]): CommentsByStart =>
  new Map(comments.map((comment) => [comment.start, comment]));

/** The line scan and the thread comments of one same source, made once by a caller that reads many of its threads. */
export interface ScannedSource {
  scan: RawScan;
  comments: CommentsByStart;
}

/** Directives whose first line holds a title the page shows: admonitions, dropdowns, cards and tabs. */
const TITLED = new Set([
  "admonition", "attention", "caution", "danger", "error", "important", "hint", "note", "seealso", "tip", "warning",
  "dropdown", "grid-item-card", "card", "tab-item",
]);

/** The opening line of a container: the name of the directive, and the text that follows it. */
const OPENING = /^(?::{3,}|`{3,}|~{3,})[ \t]*\{([^}\s]+)\}[ \t]*/u;

/** The offset of the title of a container opening line, when the directive has one the page shows. */
export function titleOffset(source: string, line: Pick<LineInfo, "start" | "end" | "textFrom">): number | undefined {
  const from = line.start + line.textFrom;
  const text = source.slice(from, line.end);
  const lead = /^[ \t]*/u.exec(text)![0].length;
  const opening = OPENING.exec(text.slice(lead));
  if (!opening || !TITLED.has(opening[1]!.toLowerCase())) return undefined;
  const title = text.slice(lead + opening[0].length);
  return /\S/u.test(title) ? from + lead + opening[0].length : undefined;
}

/**
 * The text block around `offset`: `regionAt()`, and the title of a container's opening line as a block of
 * its own (a word of it is a passage a thread can start and end in, with its grips).
 */
export function textRegionAt(scan: RawScan, offset: number): Region | undefined {
  const index = lineOf(scan, offset);
  const line = scan.lines[index]!;
  if (line.kind !== "fence") return regionAt(scan, offset);
  const node = line.chain[line.chain.length - 1]?.node;
  const title = node?.kind === "fence" && node.firstLine === index ? titleOffset(scan.source, line) : undefined;
  if (title === undefined) return undefined;
  const text = scan.source.slice(title, line.end).trimEnd();
  if (offset < title || offset > title + text.length) return undefined;
  return { key: `${index}:title`, text, map: Array.from({ length: text.length + 1 }, (_, at) => title + at) };
}

const OWN_LINE_LEAD = /^(?:[ \t>]|(?:[-+*]|\d{1,9}[.)])(?=[ \t]))*$/u;

/** True when the comment stands on a line of its own, behind indentation, quote and list marks at most. */
export function ownLine(source: string, comment: Pick<SourceComment, "start" | "end">): boolean {
  const from = Math.max(source.lastIndexOf("\n", comment.start), source.lastIndexOf("\r", comment.start)) + 1;
  const to = /[\r\n]|$/u.exec(source.slice(comment.end))!.index + comment.end;
  return OWN_LINE_LEAD.test(source.slice(from, comment.start)) && source.slice(comment.end, to).trim() === "";
}

/** True at a character that holds the place of a space: white space, or a backslash before a line break. */
export function holds(source: string, offset: number): boolean {
  return /\s/u.test(source[offset]!) || (source[offset] === "\\" && /[\r\n]/u.test(source[offset + 1] ?? "\n"));
}

/** Where `at` goes after the thread comments and the white space that stand on it, up to `limit`. */
function passed(source: string, comments: CommentsByStart, at: number, limit: number): number {
  for (;;) {
    const comment = comments.get(at);
    if (comment && comment.end <= limit) at = comment.end;
    else if (at < limit && holds(source, at)) at += 1;
    else return at;
  }
}

/** The task box `[ ] ` or `[x] ` after a list mark: the text of the item starts after it. */
const TASK_BOX = /^\[[ xX]\][ \t]+/u;

/** A MyST target line: the page shows an anchor, not its text. */
const TARGET_LINE = /^[ \t]*\([^()\s]+\)=[ \t]*$/u;

/** The node of the construct a `fence`-kind line belongs to. */
function fenceOf(line: LineInfo): RawNode | undefined {
  return line.chain.length > 0 ? line.chain[line.chain.length - 1]!.node : undefined;
}

/**
 * Where the text of line `index` starts, after its prefix and marks, a task box and a table's first
 * pipe; undefined for a line that shows nothing the passage may start on: an untitled opening,
 * an option or a closing line of a container, the delimiter row of a table, an underline, an alert's
 * opening line.
 */
function contentOf(source: string, scan: RawScan, index: number, line: LineInfo): number | undefined {
  const from = line.start + line.textFrom;
  const node = fenceOf(line);
  if (line.kind === "fence" && node?.kind === "fence") return index === node.firstLine ? titleOffset(source, line) : undefined;
  if (line.kind === "underline") return undefined;
  if (line.kind === "table") {
    if (scan.nodes.some((table) => table.kind === "table" && table.firstLine + 1 === index)) return undefined;
    let at = from;
    while (at < line.end && /[ \t]/u.test(source[at]!)) at += 1;
    return source[at] === "|" ? at + 1 : from;
  }
  if (line.kind === "para") {
    // A target line `(label)=` becomes an invisible anchor on the page.
    if (TARGET_LINE.test(source.slice(from, line.end))) return undefined;
    if (line.chain.some((part) => part.node.kind === "alert" && part.node.firstLine === index)) return undefined;
    const item = line.chain.some((part) => part.node.kind === "item" && part.node.firstLine === index);
    const task = item ? TASK_BOX.exec(source.slice(from, line.end)) : null;
    if (task) return from + task[0].length;
  }
  return from;
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-083
// @implements_req SwRS-MDOKFSTUDIO-REVIEW-045
/**
 * The source offset where the passage of `thread` starts, or undefined when it has no text.
 *
 * Rule: when the end marker stands in text and only white space follows the start marker on its
 * line, the passage starts at the next visible content after the marker. Skipped: blank lines,
 * prefixes and marks (quote, list, task, footnote, definition and alert marks), container opening
 * lines with no title, option lines, closing `:::` lines, the delimiter row of a table, and the
 * markers and blocks of other threads. A title is visible content: the passage starts in it. In
 * every other case, a whole-block comment included, the passage starts at the first character after
 * the marker that is not white space.
 *
 * `scan` and `found` are those of `source`; each is made here when the caller does not give it.
 */
export function resolveStart(
  source: string,
  thread: StartMarkers,
  scan: RawScan = scanSource(source),
  found?: CommentsByStart,
): number | undefined {
  const marker = thread.starts[0];
  const end = thread.ends[0];
  if (!marker || !end || end.start <= marker.end) return undefined;
  const limit = end.start;
  const comments = found ?? commentsByStart(findThreadComments(source));
  const first = passed(source, comments, marker.end, limit);
  if (first >= limit) return undefined;
  const line = scan.lines[lineOf(scan, marker.end)]!;
  const reach = Math.min(limit, line.end);
  // Text follows the marker on its line, or the end marker is a line of its own: the passage starts there.
  if (passed(source, comments, marker.end, reach) < reach || ownLine(source, end)) return headingText(source, first);
  return visibleAfter(source, scan, comments, first, limit);
}

/** The first character of a heading's text when the markers on lines of their own surround the heading. */
function headingText(source: string, first: number): number {
  const lineStart = Math.max(source.lastIndexOf("\n", first - 1), source.lastIndexOf("\r", first - 1)) + 1;
  const hashes = /^[ \t]{0,3}#{1,6}[ \t]+/u.exec(source.slice(lineStart, first + 8));
  return hashes && lineStart + hashes[0].length > first && /^[ \t]*$/u.test(source.slice(lineStart, first)) ? lineStart + hashes[0].length : first;
}

/** The next visible content from `from`, line by line, as the rule of `resolveStart` reads it. */
function visibleAfter(source: string, scan: RawScan, comments: CommentsByStart, from: number, limit: number): number | undefined {
  let at = from;
  for (let guard = 0; guard <= scan.lines.length * 4 + 8; guard += 1) {
    at = passed(source, comments, at, limit);
    if (at >= limit) return undefined;
    const index = lineOf(scan, at);
    const line = scan.lines[index]!;
    const content = at >= line.end ? undefined : contentOf(source, scan, index, line);
    if (content === undefined) at = line.next;
    else if (at < content) at = content;
    else return at;
  }
  return undefined;
}
