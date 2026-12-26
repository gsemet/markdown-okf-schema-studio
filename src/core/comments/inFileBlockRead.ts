/**
 * Reads the thread blocks of a document: the target and the messages of each, and whether every part
 * of it could be read. Blocks that overlap (several openings before one `-->`) share every line but
 * their own first one, so the text of those that end at one `-->` is split once, and each of its
 * elements is read once. What follows a line does not depend on where a block started, so it is kept.
 * Pure module: no host API, no DOM, no parser.
 */

import { type CodeTarget, isCodeTarget } from "./codeTarget";
import { MAX_BODY_LENGTH, MAX_COMMENTS_PER_THREAD } from "./commentModel";
import { type DiagramTarget, readDiagramTarget } from "./diagramTarget";
import { type ImageTarget, readImageTarget } from "./imageTarget";
import { isThreadId, threadHeader, type ThreadComment, unescapeThreadAttribute, unescapeThreadBody } from "./inFileFormat";
import { countBelow } from "./overlappingComments";
import { trimBlankEnd } from "./trimEnds";

/** What a thread block holds, and whether every part of it could be read. */
export interface ThreadBlock {
  resolved: boolean;
  comments: ThreadComment[];
  target?: Target;
  valid: boolean;
}

/** What a `<target>` element can name. */
export type Target = CodeTarget | ImageTarget | DiagramTarget;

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
// @implements_req SwRS-MDOKFSTUDIO-REVIEW-087
/**
 * The target of an opening `<target>` line and its body lines, else `undefined`. `tooLong` says that
 * the text of the body is over the limit of a code or diagram target.
 */
function readTarget(line: string, body: () => readonly string[], tooLong: boolean): Target | undefined {
  const attributes = new Map<string, string>();
  for (const [, name, value] of TARGET_OPENING.exec(line)![1]!.matchAll(ATTRIBUTE)) {
    if (attributes.has(name!)) return undefined;
    attributes.set(name!, value!);
  }
  if (attributes.get("kind") === "image") return readImageTarget(attributes, body(), unescapeThreadAttribute);
  // A code or diagram target with such a text is refused: it is not built.
  if (tooLong) return undefined;
  if (attributes.get("kind") === "diagram") {
    return readDiagramTarget(attributes, unescapeThreadBody(body().join("\n")), unescapeThreadAttribute);
  }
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
    text: unescapeThreadBody(body().join("\n")),
  };
  return attributes.size === 4 && isCodeTarget(target) ? target : undefined;
}

/** The messages that are not too long, from the first one on. */
interface Message {
  comment: ThreadComment;
  next: Message | undefined;
}

/** What is read from one line to the closing line of a block, wherever the block starts. */
interface Rest {
  messages?: Message;
  /** How many messages are not too long. */
  count: number;
  /** A line that cannot be read, or a message that is too long. */
  broken: boolean;
  /** How many `<target>` elements, 2 standing for 2 or more. */
  targets: number;
  /** What the last `<target>` element holds; absent when it cannot be read. */
  target?: Target;
  unreadableTarget: boolean;
  /** A message stands before a target. */
  messageFirst: boolean;
}

const NOTHING: Rest = { count: 0, broken: false, targets: 0, unreadableTarget: false, messageFirst: false };

const withBroken = (rest: Rest): Rest => rest.broken ? rest : { ...rest, broken: true };

const withMessage = (rest: Rest, comment: ThreadComment): Rest => ({
  ...rest,
  messages: { comment, next: rest.messages },
  count: rest.count + 1,
  messageFirst: rest.messageFirst || rest.targets > 0,
});

const withTarget = (rest: Rest, target: Target | undefined): Rest => ({
  ...rest,
  targets: Math.min(rest.targets + 1, 2),
  // The target read last counts: this one only when no other follows.
  target: rest.targets === 0 ? target : rest.target,
  unreadableTarget: rest.unreadableTarget || target === undefined,
});

/** The lines of the text shared by the blocks that end at one `-->`. */
interface SharedText {
  /** The file's own lines, trailing spaces included: the bodies are made of them. */
  raw: string[];
  /** The offset of each line in the source. */
  starts: number[];
  /** The lines without their trailing spaces and tabs: the tags may be followed by spaces. */
  lines: string[];
  /** `lengths[i]` is the length of the lines before line `i`, their entities read back. */
  lengths: number[];
  /** For each line, the next `</comment>` and `</target>` lines after it, -1 for none. */
  commentEnds: number[];
  targetEnds: number[];
  /** What is read from a line on, for the lines already reached. */
  rests: Array<Rest | undefined>;
}

/** For each line, the index of the next line after it that is `tag`, or -1. */
function nextLines(lines: readonly string[], tag: string): number[] {
  const next = new Array<number>(lines.length);
  let found = -1;
  for (let index = lines.length - 1; index >= 0; index -= 1) {
    next[index] = found;
    if (lines[index] === tag) found = index;
  }
  return next;
}

function sharedText(source: string, from: number, to: number): SharedText {
  const text = source.slice(from, to);
  const raw: string[] = [];
  const starts = [from];
  let at = 0;
  for (const match of text.matchAll(/\r\n?|\n/gu)) {
    raw.push(text.slice(at, match.index));
    at = match.index + match[0].length;
    starts.push(from + at);
  }
  raw.push(text.slice(at));
  const lines = raw.map(trimBlankEnd);
  const lengths = [0];
  for (const line of raw) {
    lengths.push(lengths[lengths.length - 1]! + (line.includes("&") ? unescapeThreadBody(line).length : line.length));
  }
  return {
    raw,
    starts,
    lines,
    lengths,
    commentEnds: nextLines(lines, "</comment>"),
    targetEnds: nextLines(lines, "</target>"),
    rests: new Array<Rest | undefined>(lines.length),
  };
}

/** The length of the body made of the lines `from` to `to` (excluded), known without building it. */
function bodyLength({ lengths }: SharedText, from: number, to: number): number {
  return to > from ? lengths[to]! - lengths[from]! + (to - from - 1) : 0;
}

/** What the element or line at `index` adds to what follows it, and the line the reading goes on at. */
function readLine(shared: SharedText, index: number, stop: number): { next: number; add?: (rest: Rest) => Rest } {
  const line = shared.lines[index]!;
  if (line === "") return { next: index + 1 };
  // One target, before the first message.
  if (TARGET_OPENING.test(line)) {
    const end = shared.targetEnds[index]!;
    if (end > index && end < stop) {
      const tooLong = bodyLength(shared, index + 1, end) > MAX_BODY_LENGTH;
      const target = readTarget(line, () => shared.raw.slice(index + 1, end), tooLong);
      return { next: end + 1, add: (rest) => withTarget(rest, target) };
    }
  }
  const opening = openingTag(line);
  const close = opening ? shared.commentEnds[index]! : -1;
  if (!opening || close < 0 || close >= stop) return { next: index + 1, add: withBroken };
  if (bodyLength(shared, index + 1, close) > MAX_BODY_LENGTH) return { next: close + 1, add: withBroken };
  const comment = { ...opening, body: unescapeThreadBody(shared.raw.slice(index + 1, close).join("\n")) };
  return { next: close + 1, add: (rest) => withMessage(rest, comment) };
}

/** What is read from line `from` to the last line. Each line is read once, however many blocks reach it. */
function restFrom(shared: SharedText, from: number): Rest {
  const stop = shared.lines.length - 1;
  const steps: Array<{ index: number; add?: (rest: Rest) => Rest }> = [];
  let index = from;
  while (index < stop && !shared.rests[index]) {
    const { next, add } = readLine(shared, index, stop);
    steps.push({ index, add });
    index = next;
  }
  let rest = index < stop ? shared.rests[index]! : NOTHING;
  for (let at = steps.length - 1; at >= 0; at -= 1) {
    const step = steps[at]!;
    if (step.add) rest = step.add(rest);
    shared.rests[step.index] = rest;
  }
  return rest;
}

/** The block that starts at `start` and ends where the shared text does. */
function blockFrom(shared: SharedText, start: number): ThreadBlock {
  const first = countBelow(shared.starts, start + 1) - 1;
  const stop = shared.lines.length - 1;
  // A block starts on a `<`, so the start stands before the trailing spaces of its line.
  const header = threadHeader(shared.lines[first]!.slice(start - shared.starts[first]!));
  const rest = restFrom(shared, first + 1);
  const comments: ThreadComment[] = [];
  // Each block gets its own objects: two threads never share a message or a target.
  for (let message = rest.messages; message && comments.length < MAX_COMMENTS_PER_THREAD; message = message.next) {
    comments.push({ ...message.comment });
  }
  const valid = header !== undefined && first < stop && shared.lines[stop] === "-->"
    && !rest.broken && rest.count <= MAX_COMMENTS_PER_THREAD
    && rest.targets <= 1 && !rest.unreadableTarget && !rest.messageFirst;
  const target = rest.target ? structuredClone(rest.target) : undefined;
  return { resolved: header?.resolved ?? false, comments, ...(target ? { target } : {}), valid };
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-045
/** What each of the thread block comments (`<!--` to `-->`) of `source` holds, in the order given. */
export function readThreadBlocks(source: string, comments: ReadonlyArray<{ start: number; end: number }>): ThreadBlock[] {
  // The first start of the blocks that end at each `-->`.
  const firsts = new Map<number, number>();
  for (const { start, end } of comments) firsts.set(end, Math.min(start, firsts.get(end) ?? start));
  const texts = new Map<number, SharedText>();
  return comments.map(({ start, end }) => {
    let shared = texts.get(end);
    if (!shared) texts.set(end, shared = sharedText(source, firsts.get(end)!, end));
    return blockFrom(shared, start);
  });
}
