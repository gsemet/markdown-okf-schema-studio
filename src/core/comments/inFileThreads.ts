/**
 * The review threads a Markdown source holds: how they are read, which state each one has and the
 * text edits that create, answer, resolve and delete them. The comments to read are given by the
 * caller (`inFileSource.ts` asks the Markdown parser which ones it sees as HTML), so this module
 * parses no Markdown. Every edit changes only its own ranges and keeps the line ending of the
 * document. Pure module: no host API, no DOM.
 */

import { sourceLines, type SourceLines, type TextEdit } from "../edits/textEdit";
import { type CodeRange, type CodeTarget, isCodeTarget } from "./codeTarget";
import { type ImageTarget, readImageTarget } from "./imageTarget";
import { MAX_BODY_LENGTH, MAX_COMMENTS_PER_THREAD, MAX_THREADS } from "./commentModel";
import type { Written } from "./shownPictures";
import {
  headerLine,
  isThreadId,
  markerText,
  serializeComment,
  serializeThreadBlock,
  threadHeader,
  threadTag,
  type ThreadComment,
  unescapeThreadAttribute,
  unescapeThreadBody,
} from "./inFileFormat";

/** One HTML comment `<!-- … -->` of a source, as offsets (`end` excluded). */
export interface SourceComment {
  start: number;
  end: number;
  /** The text between `<!--` and `-->`. */
  body: string;
}

/** A marker or thread block comment the Markdown parser sees as HTML. */
export interface SeenComment extends SourceComment {
  /** It is a whole top-level block of its own. */
  topLevel: boolean;
}

export type OrphanReason =
  | "the start marker is missing"
  | "the end marker is missing"
  | "both markers are missing"
  | "a marker appears more than once"
  | "the end marker comes before the start marker"
  | "another thread block uses this ID"
  | "the thread block is not valid";

/** The refusal for a thread block the Studio cannot read for certain. */
const FIX_THREAD_BLOCK = "Fix the thread block in the Markdown source first.";

interface Range {
  start: number;
  end: number;
}

/** One thread block of a document with the markers that carry its ID. */
export interface DocumentThread {
  id: string;
  resolved: boolean;
  comments: ThreadComment[];
  /** The passage of a code block or the frames of a picture the thread is about; absent: the whole commented passage. */
  target?: CodeTarget | ImageTarget;
  /** Where the code target is found in its block, for an anchored thread; absent: not found. */
  found?: CodeRange & { exact: boolean };
  /** The contents of the code blocks between its markers, for a thread with a code target. */
  codes?: readonly string[];
  /** Whether the picture of a picture target is found between the markers, for an anchored thread. */
  pictureFound?: boolean;
  /** How many counted pictures of the document stand before the start marker, for a picture target. */
  picturesBefore?: number;
  /** The counted pictures between the markers, for an anchored thread with a picture target. */
  pictures?: readonly Written[];
  /** The one picture the markers wrap, and nothing else, for an anchored thread without a target. */
  lonePicture?: Written;
  /**
   * How the markers of a thread whose code target can be set stand, on lines of their own: around a
   * code block that no other block holds, around a code block inside such a block (a note, a list, a
   * quote), or around other content. `text`: a thread without a target whose markers hold the visible
   * text of one text block, wherever they stand (its two edges can be dragged). Absent: markers
   * inside a line around other things, or an orphaned thread.
   */
  retarget?: "codeBlock" | "innerCodeBlock" | "content" | "text";
  /** Why the thread is orphaned; absent when it is anchored. */
  reason?: OrphanReason;
  /** The whole thread block comment. */
  block: Range;
  starts: SourceComment[];
  ends: SourceComment[];
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-045
/**
 * Every comment of `source` that may be a marker or a thread block: `<!--` followed by `COMMENT:`,
 * up to the first `-->`. Whether the Markdown parser sees it as HTML is not decided here.
 */
export function findThreadComments(source: string): SourceComment[] {
  const found: SourceComment[] = [];
  for (const match of source.matchAll(/<!--(?=[ \t]*COMMENT:)/gu)) {
    const close = source.indexOf("-->", match.index + 4);
    if (close < 0) break;
    const body = source.slice(match.index + 4, close);
    if (threadTag(body)) found.push({ start: match.index, end: close + 3, body });
  }
  return found;
}

const OPENING = /^<comment((?:[ \t]+[a-z]+="[^"<>]*")*)[ \t]*>$/u;
const ATTRIBUTE = /([a-z]+)="([^"]*)"/gu;
const UTC_DATE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,9})?)?Z$/u;

/** An ISO 8601 date and time in UTC that names a real day. */
function isUtcDate(value: string): boolean {
  if (!UTC_DATE.test(value)) return false;
  const time = Date.parse(value);
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === value.slice(0, 10);
}

function openingTag(line: string): Omit<ThreadComment, "body"> | undefined {
  const match = OPENING.exec(line);
  if (!match) return undefined;
  const attributes = new Map<string, string>();
  for (const [, name, value] of match[1]!.matchAll(ATTRIBUTE)) {
    if (attributes.has(name!)) return undefined;
    attributes.set(name!, unescapeThreadAttribute(value!));
  }
  const id = attributes.get("id");
  const author = attributes.get("name");
  const createdAt = attributes.get("date");
  if (attributes.size !== 3 || !isThreadId(id) || author === undefined || createdAt === undefined) return undefined;
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/u.test(author) || !isUtcDate(createdAt)) return undefined;
  return { id, author: author.trim() === "" ? "Anonymous" : author, createdAt };
}

const TARGET_OPENING = /^<target((?:[ \t]+[a-z]+="[^"<>]*")*)[ \t]*>$/u;
const TARGET_POSITION = /^([1-9]\d*):([1-9]\d*)$/u;

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-057
/** The target of an opening `<target>` line and its body lines, else `undefined`. */
function readTarget(line: string, body: readonly string[]): CodeTarget | ImageTarget | undefined {
  const attributes = new Map<string, string>();
  for (const [, name, value] of TARGET_OPENING.exec(line)![1]!.matchAll(ATTRIBUTE)) {
    if (attributes.has(name!)) return undefined;
    attributes.set(name!, value!);
  }
  if (attributes.get("kind") === "image") return readImageTarget(attributes, body, unescapeThreadAttribute);
  const position = (name: string) => {
    const match = TARGET_POSITION.exec(attributes.get(name) ?? "");
    return match ? { line: Number(match[1]), column: Number(match[2]) } : undefined;
  };
  const block = attributes.get("block") ?? "";
  const target = {
    kind: attributes.get("kind"),
    block: /^[1-9]\d*$/u.test(block) ? Number(block) : 0,
    start: position("start"),
    end: position("end"),
    text: unescapeThreadBody(body.join("\n")),
  };
  return attributes.size === 4 && isCodeTarget(target) ? target : undefined;
}

interface ThreadBlock {
  resolved: boolean;
  comments: ThreadComment[];
  target?: CodeTarget | ImageTarget;
  valid: boolean;
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-045
/** The target and messages of a thread block (`<!--` to `-->`), and whether every part of it could be read. */
function readThreadBlock(text: string): ThreadBlock {
  // The bodies are the file's own lines, trailing spaces included; the tags may be followed by spaces.
  const raw = text.split(/\r\n?|\n/u);
  const lines = raw.map((line) => line.replace(/[ \t]+$/u, ""));
  const header = threadHeader(lines[0] ?? "");
  const comments: ThreadComment[] = [];
  let valid = header !== undefined && lines.length > 1 && lines[lines.length - 1] === "-->";
  const stop = lines.length - 1;
  let target: CodeTarget | ImageTarget | undefined;
  let targets = 0;
  for (let index = 1; index < stop; index += 1) {
    if (lines[index] === "") continue;
    // One target, before the first message.
    if (TARGET_OPENING.test(lines[index]!)) {
      const end = lines.indexOf("</target>", index + 1);
      if (end > index && end < stop) {
        target = readTarget(lines[index]!, raw.slice(index + 1, end));
        targets += 1;
        if (!target || targets > 1 || comments.length > 0) valid = false;
        index = end;
        continue;
      }
    }
    const opening = openingTag(lines[index]!);
    const close = opening ? lines.indexOf("</comment>", index + 1) : -1;
    if (!opening || close < 0 || close >= stop) {
      valid = false;
      continue;
    }
    const body = unescapeThreadBody(raw.slice(index + 1, close).join("\n"));
    if (body.length > MAX_BODY_LENGTH || comments.length >= MAX_COMMENTS_PER_THREAD) valid = false;
    else comments.push({ ...opening, body });
    index = close;
  }
  return { resolved: header?.resolved ?? false, comments, ...(target ? { target } : {}), valid };
}

function reasonOf(
  valid: boolean,
  blocks: number,
  starts: readonly SourceComment[],
  ends: readonly SourceComment[],
): OrphanReason | undefined {
  if (!valid) return "the thread block is not valid";
  if (blocks > 1) return "another thread block uses this ID";
  if (starts.length > 1 || ends.length > 1) return "a marker appears more than once";
  if (starts.length === 0) return ends.length === 0 ? "both markers are missing" : "the start marker is missing";
  if (ends.length === 0) return "the end marker is missing";
  return starts[0]!.end > ends[0]!.start ? "the end marker comes before the start marker" : undefined;
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-047
/** The threads of `source`, in the order of their blocks. `seen` are the comments the parser reads as HTML. */
export function readThreads(source: string, seen: readonly SeenComment[]): DocumentThread[] {
  const markers = new Map<string, { starts: SourceComment[]; ends: SourceComment[] }>();
  const blocks: Array<{ id: string; comment: SeenComment }> = [];
  const uses = new Map<string, number>();
  for (const comment of seen) {
    const tag = threadTag(comment.body);
    if (!tag) continue;
    if (tag.kind === "thread") {
      blocks.push({ id: tag.id, comment });
      uses.set(tag.id, (uses.get(tag.id) ?? 0) + 1);
      continue;
    }
    let entry = markers.get(tag.id);
    if (!entry) markers.set(tag.id, entry = { starts: [], ends: [] });
    (tag.kind === "start" ? entry.starts : entry.ends).push(comment);
  }
  return blocks.slice(0, MAX_THREADS).map(({ id, comment }) => {
    const read = readThreadBlock(source.slice(comment.start, comment.end));
    const own = markers.get(id) ?? { starts: [], ends: [] };
    // A block inside a list, a quote or a paragraph is not one the format writes.
    const reason = reasonOf(read.valid && comment.topLevel, uses.get(id)!, own.starts, own.ends);
    return {
      id,
      resolved: read.resolved,
      comments: read.comments,
      ...(read.target ? { target: read.target } : {}),
      ...(reason ? { reason } : {}),
      block: { start: comment.start, end: comment.end },
      starts: own.starts,
      ends: own.ends,
    };
  });
}

/** The one thread of `id` an action may change, else why it may not. */
export function editableThread(
  threads: readonly DocumentThread[],
  id: string,
): DocumentThread | { refused: string } | undefined {
  const mine = threads.filter((thread) => thread.id === id);
  if (mine.length === 0) return undefined;
  const thread = mine[0]!;
  const broken = mine.length > 1 || thread.reason === "the thread block is not valid"
    || thread.reason === "another thread block uses this ID";
  return broken ? { refused: FIX_THREAD_BLOCK } : thread;
}

/** The line ending of a document: its first one, else LF. */
export function lineEnding(source: string): string {
  return /\r\n|\n|\r/u.exec(source)?.[0] ?? "\n";
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-048
/** One `<comment>` element before the closing `-->` of the block. */
export function planReply(source: string, thread: DocumentThread, comment: ThreadComment): TextEdit[] | { refused: string } {
  if (thread.comments.length >= MAX_COMMENTS_PER_THREAD) {
    return { refused: `A thread holds at most ${MAX_COMMENTS_PER_THREAD} comments.` };
  }
  const eol = lineEnding(source);
  // The closing `-->` is alone on its line in a valid block.
  const closing = thread.block.start + source.slice(thread.block.start, thread.block.end).lastIndexOf("-->");
  const lineStart = Math.max(source.lastIndexOf("\n", closing), source.lastIndexOf("\r", closing)) + 1;
  return [{ start: lineStart, end: lineStart, text: serializeComment(comment, eol) + eol }];
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-048
/** The header line of the block, with or without the word `resolved`. */
export function planResolve(source: string, thread: DocumentThread, resolved: boolean): TextEdit[] {
  const found = /\r|\n/u.exec(source.slice(thread.block.start, thread.block.end));
  const end = found ? thread.block.start + found.index : thread.block.end;
  return [{ start: thread.block.start, end, text: headerLine(thread.id, resolved) }];
}

/** What stands before a marker that is alone after a list or footnote mark: the prefix, then the mark and its space. */
const LEADING_MARK = /^(?:[ \t>]*(?:[-+*]|\d{1,9}[.)]|\[\^[^\]\s]+\]:|:))+[ \t]+$/u;

/** The lead of a task item whose text starts behind two spaces or more after its box (the space a start marker adds). */
const TASK_PADDED = /(?:^|[ \t>])(?:[-+*]|\d{1,9}[.)])[ \t]+\[[ xX]\][ \t]{2,}$/u;

const lineIndexAt = (lines: SourceLines, offset: number): number => {
  let low = 0;
  let high = lines.count - 1;
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if (lines.start(middle) <= offset) low = middle;
    else high = middle - 1;
  }
  return low;
};

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-048
/**
 * Removes the thread block (whole lines, with one surrounding blank line when both neighbours are
 * blank or missing) and every marker of the thread: the marker text, or its line when it stands
 * alone on one. With `keepBlock` only the markers go.
 */
export function planDelete(source: string, thread: DocumentThread, keepBlock = false): TextEdit[] {
  const lines = sourceLines(source);
  const removed = new Set<number>();
  const inline: TextEdit[] = [];
  for (const marker of [...thread.starts, ...thread.ends]) {
    const index = lineIndexAt(lines, marker.start);
    const before = source.slice(lines.start(index), marker.start);
    // A marker alone on its line, behind its quote prefix and indentation, goes with its line.
    const alone = lineIndexAt(lines, marker.end) === index && source.slice(marker.end, lines.end(index)).trim() === "";
    const own = alone && /^[ \t>]*$/u.test(before);
    // A marker alone after a list, footnote or definition mark (R3): the text under it joins the mark again.
    const next = index + 1 < lines.count ? lines.text(index + 1) : "";
    const joined = alone && !own && LEADING_MARK.test(before) && next.trim() !== "";
    if (own) removed.add(index);
    else if (joined) inline.push({ start: marker.start, end: lines.start(index + 1) + /^[ \t>]*/u.exec(next)![0].length, text: "" });
    // A marker after a task box and two spaces or more (R1) goes with the space that was added for it.
    else inline.push({ start: thread.starts.includes(marker) && TASK_PADDED.test(before) ? marker.start - 1 : marker.start, end: marker.end, text: "" });
  }
  // The empty line after the last line break is the end of the file, not a blank line.
  const end = lines.text(lines.count - 1) === "" ? lines.count - 1 : lines.count;
  const blank = (index: number): boolean => index < 0 || index >= end || lines.text(index).trim() === "";
  // A marker line between two blank lines was written with one of them (a marker line, a blank line):
  // the blank line after the run of marker lines goes with them, so no extra blank line is left.
  const first = lineIndexAt(lines, thread.block.start);
  const last = lineIndexAt(lines, thread.block.end - 1);
  const cleaned = new Set<number>();
  for (const index of [...removed].sort((left, right) => left - right)) {
    if (index === 0 || removed.has(index - 1) || !blank(index - 1)) continue;
    let after = index + 1;
    while (removed.has(after)) after += 1;
    if (after < end && blank(after)) {
      removed.add(after);
      cleaned.add(after);
    }
  }
  // Text before the block on its first line, or after it on its last one, stays.
  const wholeLines = source.slice(lines.start(first), thread.block.start).trim() === ""
    && source.slice(thread.block.end, lines.end(last)).trim() === "";
  if (keepBlock) {
    // Only the markers go: the thread block stays where it is.
  } else if (!wholeLines) inline.push({ start: thread.block.start, end: thread.block.end, text: "" });
  else {
    let before = first - 1;
    while (before >= 0 && removed.has(before)) before -= 1;
    let after = last + 1;
    while (after < end && removed.has(after)) after += 1;
    for (let index = first; index <= last; index += 1) removed.add(index);
    if (blank(before) && blank(after)) {
      if (after < end) removed.add(after);
      else if (before >= 0 && !cleaned.has(first - 1)) removed.add(before);
    }
  }
  const edits: TextEdit[] = [...inline];
  // Runs of removed lines, each with its line breaks.
  const sorted = [...removed].sort((left, right) => left - right);
  for (let index = 0; index < sorted.length;) {
    let stop = index;
    while (stop + 1 < sorted.length && sorted[stop + 1] === sorted[stop]! + 1) stop += 1;
    const from = sorted[index]!;
    const to = sorted[stop]! + 1;
    let start = lines.start(from);
    const finish = to < lines.count ? lines.start(to) : source.length;
    // A run at the end of a file without a final line break takes the break before it.
    if (finish === source.length && from > 0 && !/[\r\n]$/u.test(source)) start = lines.end(from - 1);
    edits.push({ start, end: finish, text: "" });
    index = stop + 1;
  }
  return edits.sort((left, right) => left.start - right.start);
}

/**
 * Where one marker goes: an offset inside a line (after `lead`, and before `tail`: a line break and
 * the prefix that put the text after it on a line under the marker), or a line of its own before the
 * line `line` (start marker) or after it (end marker), 0-based, with a blank line between when
 * `spaced`, and after the `prefix` of a line nested in a quote or a list item.
 *
 * An inline place may hold the offset of the first selected character it is meant for (`word`) and
 * the edits it brings (`extra`: the outer pipes of a table).
 */
export type MarkerPlace =
  | { kind: "inline"; offset: number; lead?: string; tail?: string; word?: number; extra?: TextEdit[] }
  | { kind: "block"; line: number; spaced: boolean; prefix?: string };

/**
 * The offset the thread block is written at: the end of the line `line`, after the thread blocks that
 * follow it, and after the end markers of other threads that stand on their own lines there, so that
 * the new block does not fall inside their passages.
 */
function blockOffset(lines: SourceLines, line: number, seen: readonly SeenComment[]): number {
  let at = line;
  for (;;) {
    let next = at + 1;
    while (next < lines.count && lines.text(next).trim() === "") next += 1;
    if (next >= lines.count) break;
    const following = seen.find((comment) => {
      const kind = threadTag(comment.body)?.kind;
      return comment.topLevel && (kind === "thread" || kind === "end") && lineIndexAt(lines, comment.start) === next;
    });
    if (!following) break;
    at = lineIndexAt(lines, following.end - 1);
  }
  return lines.end(at);
}

/** The thread block after the line `line`, with one blank line before and after it. */
function blockEdit(source: string, line: number, seen: readonly SeenComment[], block: string): TextEdit {
  const eol = lineEnding(source);
  const lines = sourceLines(source);
  const offset = blockOffset(lines, line, seen);
  const next = lineIndexAt(lines, offset) + 1;
  const trailing = next < lines.count && lines.text(next).trim() !== "" ? eol : "";
  return { start: offset, end: offset, text: eol + eol + block + trailing };
}

/**
 * The edit that writes the start marker of thread `id` at `place`: the marker, with its lead and tail,
 * at an offset; or alone on a line before the line of a block place. `text` is the marker as written
 * when it is a marker that moves.
 */
export function startMarkerEdit(source: string, place: MarkerPlace, id: string, text = markerText(id, "start")): TextEdit {
  if (place.kind === "inline") return { start: place.offset, end: place.offset, text: (place.lead ?? "") + text + (place.tail ?? "") };
  const eol = lineEnding(source);
  const prefix = place.prefix ?? "";
  const offset = sourceLines(source).start(place.line) + prefix.length;
  const blank = prefix.replace(/[^ \t>]/gu, " ").trimEnd();
  return { start: offset, end: offset, text: text + eol + (place.spaced ? blank + eol : "") + prefix.replace(/[^ \t>]/gu, " ") };
}

/** The edit that writes the end marker of thread `id` at `place`: after an offset, or alone on a line after a block. */
export function endMarkerEdit(source: string, place: MarkerPlace, id: string, text = markerText(id, "end")): TextEdit {
  if (place.kind === "inline") return { start: place.offset, end: place.offset, text: (place.lead ?? "") + text };
  const eol = lineEnding(source);
  const offset = sourceLines(source).end(place.line);
  const prefix = (place.prefix ?? "").replace(/[^ \t>]/gu, " ");
  return { start: offset, end: offset, text: eol + (place.spaced ? prefix.trimEnd() + eol : "") + prefix + text };
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-046
/**
 * The two markers, the table pipes the start place adds and the thread block of a new thread (the last edit), in one edit list. `after` is the 0-based
 * last line of the top-level block that holds the end marker.
 */
export function planCreate(
  source: string,
  seen: readonly SeenComment[],
  places: { start: MarkerPlace; end: MarkerPlace; after: number },
  thread: { id: string; resolved: boolean; comments: readonly ThreadComment[]; target?: CodeTarget | ImageTarget },
): TextEdit[] {
  const eol = lineEnding(source);
  const edits: TextEdit[] = [];
  const { start, end } = places;
  edits.push(startMarkerEdit(source, start, thread.id));
  let after = places.after;
  let marker = endMarkerEdit(source, end, thread.id);
  if (end.kind === "block") after = Math.max(after, end.line);
  const text = serializeThreadBlock(thread.id, thread.resolved, thread.comments, eol, thread.target);
  const block = blockEdit(source, after, seen, text);
  // An edit of the start place at the offset of the end marker (a table's trailing pipe) follows it.
  const extras = (start.kind === "inline" ? start.extra ?? [] : []);
  const joined = extras.filter((extra) => extra.start === marker.start);
  if (joined.length > 0) marker = { ...marker, text: marker.text + joined.map((extra) => extra.text).join("") };
  edits.push(marker);
  edits.push(...extras.filter((extra) => !joined.includes(extra)));
  // Two insertions at one offset keep this order: the marker, the pipes, then the block (the last edit).
  edits.push(block);
  return edits;
}

/** A thread block without markers at the end of the document. */
export function planAppend(
  source: string,
  thread: { id: string; resolved: boolean; comments: readonly ThreadComment[] },
): TextEdit[] {
  const eol = lineEnding(source);
  const block = serializeThreadBlock(thread.id, thread.resolved, thread.comments, eol);
  const lead = source === "" ? "" : /(?:\r\n|\n|\r){2}$/u.test(source) ? "" : /[\r\n]$/u.test(source) ? eol : eol + eol;
  return [{ start: source.length, end: source.length, text: lead + block + eol }];
}
