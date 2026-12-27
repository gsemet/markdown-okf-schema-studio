/**
 * The text form of a review thread stored in its Markdown file: two markers around the passage and
 * one thread block below it.
 *
 *     <!-- COMMENT:t_1a2b3c4d:start -->passage<!-- COMMENT:t_1a2b3c4d:end -->
 *
 *     <!-- COMMENT:t_1a2b3c4d:thread
 *     <target kind="code" block="1" start="2:12" end="2:25">   (optional: a passage of a code block)
 *     the selected text
 *     </target>
 *
 * The target of a picture holds the frames drawn on it instead:
 *
 *     <target kind="image" image="1" src="images/settings.png">
 *     <frame x="1210" y="36" width="388.5" height="96"/>
 *     </target>
 *
 * The target of an element of a diagram holds its source text (see `diagramTarget.ts`):
 *
 *     <target kind="diagram" diagram="1" element="box" id="B" start="2:19" end="2:26">
 *     [Review]
 *     </target>
 *
 *     <comment id="c_5e6f7a8b" name="Ada" date="2026-12-03T13:00:00.000Z">
 *     the message
 *     </comment>
 *     -->
 *
 * Pure module with no host API and no parser, so the renderer, the host and the page share it.
 */

import type { TextEdit } from "../edits/textEdit";
import type { CodeTarget } from "./codeTarget";
import type { DiagramTarget } from "./diagramTarget";
import { type ImageTarget, sameFrame, writtenFrames } from "./imageTarget";
import { cleanThreadAuthor } from "./inlineThread";
import { trimBlankEnd } from "./trimEnds";

/** One message of a thread block, as the file holds it. */
export interface ThreadComment {
  id: string;
  author: string;
  createdAt: string;
  body: string;
}

/**
 * One end of a selected passage, as the page reads it: the 1-based source lines of the rendered
 * element that holds it, the element's rendered text and the offset of the end in that text.
 */
export interface SelectionEdge {
  line: number;
  endLine: number;
  text: string;
  offset: number;
}

/** The passage a new comment is about: a selection, or whole blocks (a block editor, an unreadable end). */
export type CommentSelection =
  | { kind: "range"; start: SelectionEdge; end: SelectionEdge }
  | { kind: "block"; line: number; endLine: number };

/** The attribute of an admonition or alert title the source does not write: never highlighted. */
export const GENERATED_TITLE = "data-okf-generated-title";

/** The refusal of every comment and thread action while `preview.showComments` is off. */
export const COMMENTS_OFF = "Review comments are turned off (preview.showComments).";

/** The longest rendered text of an element a selection edge carries; a longer one widens to the block. */
export const MAX_SELECTION_TEXT = 200000;

/** What one HTML comment is for the thread format, read from the text between `<!--` and `-->`. */
export interface ThreadTag {
  kind: "start" | "end" | "thread";
  id: string;
}

const ID = "[A-Za-z0-9_-]{1,64}";
const ID_FORM = new RegExp(`^${ID}$`, "u");
const MARKER_BODY = new RegExp(`^[ \\t]*COMMENT:(${ID}):(start|end)[ \\t]*$`, "u");
const BLOCK_BODY = new RegExp(`^[ \\t]*COMMENT:(${ID}):thread(?![A-Za-z0-9_-])`, "u");
const HEADER_LINE = new RegExp(`^<!--[ \\t]*COMMENT:(${ID}):thread([ \\t]+resolved)?[ \\t]*$`, "u");
const MARKERS = new RegExp(`<!--[ \\t]*COMMENT:${ID}:(?:start|end)[ \\t]*-->`, "gu");

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-045
/** Whether `value` can be the ID of a thread or of a message. */
export function isThreadId(value: unknown): value is string {
  return typeof value === "string" && ID_FORM.test(value);
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-045
/** The marker or thread block the comment body (between `<!--` and `-->`) is, else `undefined`. */
export function threadTag(body: string): ThreadTag | undefined {
  const marker = MARKER_BODY.exec(body);
  if (marker) return { kind: marker[2] as "start" | "end", id: marker[1]! };
  const block = BLOCK_BODY.exec(body);
  return block ? { kind: "thread", id: block[1]! } : undefined;
}

/** The ID and resolved word of a valid header line, else `undefined`. */
export function threadHeader(line: string): { id: string; resolved: boolean } | undefined {
  const match = HEADER_LINE.exec(line);
  return match ? { id: match[1]!, resolved: match[2] !== undefined } : undefined;
}

/** The header line of a thread block. */
export function headerLine(id: string, resolved: boolean): string {
  return `<!-- COMMENT:${id}:thread${resolved ? " resolved" : ""}`;
}

/** The HTML comment of one marker. */
export function markerText(id: string, kind: "start" | "end"): string {
  return `<!-- COMMENT:${id}:${kind} -->`;
}

/** `line` without its markers: what a reader of the source shows or compares. */
export function stripThreadMarkers(line: string): string {
  return line.includes("COMMENT:") ? line.replace(MARKERS, "") : line;
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-045
/** A body as written: it can then hold neither `-->` nor `</comment>`, and never becomes HTML. */
function escapeThreadText(value: string): string {
  return value.replace(/&/gu, "&amp;").replace(/</gu, "&lt;").replace(/>/gu, "&gt;");
}

const ENTITIES: Readonly<Record<string, string>> = { amp: "&", lt: "<", gt: ">", quot: "\"" };

/** A body read back from its written form. */
export function unescapeThreadBody(value: string): string {
  return value.replace(/&(amp|lt|gt);/gu, (_, name: string) => ENTITIES[name]!);
}

/** An attribute value read back from its written form. */
export function unescapeThreadAttribute(value: string): string {
  return value.replace(/&(amp|lt|gt|quot);/gu, (_, name: string) => ENTITIES[name]!);
}

const escapeAttribute = (value: string): string => escapeThreadText(value).replace(/"/gu, "&quot;");

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-045
/** One `<comment>` element, with `eol` between its lines and none after the last. */
export function serializeComment(comment: ThreadComment, eol: string): string {
  const name = cleanThreadAuthor(comment.author);
  return [
    `<comment id="${escapeAttribute(comment.id)}" name="${escapeAttribute(name)}" date="${escapeAttribute(comment.createdAt)}">`,
    ...escapeThreadText(comment.body).split(/\r\n?|\n/u),
    "</comment>",
  ].join(eol);
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-065
/** The `<target>` element of a picture target: its address escaped as an attribute, one line per frame. */
function serializeImageTarget(target: ImageTarget, eol: string): string {
  const picture = target.picture === "svg" ? `picture="svg"` : `src="${escapeAttribute(target.src ?? "")}"`;
  return [
    `<target kind="image" image="${target.image}" ${picture}>`,
    ...target.frames.map(({ x, y, width, height }) => `<frame x="${x}" y="${y}" width="${width}" height="${height}"/>`),
    "</target>",
  ].join(eol);
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-057
// @implements_req SwRS-MDOKFSTUDIO-REVIEW-087
/** The `<target>` element of a target: the text of a code or diagram target escaped as a message is. */
function serializeTarget(target: CodeTarget | ImageTarget | DiagramTarget, eol: string): string {
  if (target.kind === "image") return serializeImageTarget(target, eol);
  const { start, end, text } = target;
  const named = (): string => {
    if (target.kind === "code") return `block="${target.block}"`;
    const { diagram, element, id, from, to } = target;
    const names = Object.entries({ id, from, to })
      .flatMap(([name, value]) => value === undefined ? [] : [` ${name}="${escapeAttribute(value)}"`]);
    return `diagram="${diagram}" element="${element}"${names.join("")}`;
  };
  return [
    `<target kind="${target.kind}" ${named()} start="${start.line}:${start.column}" end="${end.line}:${end.column}">`,
    ...escapeThreadText(text).split(/\r\n?|\n/u),
    "</target>",
  ].join(eol);
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-064
/**
 * The one change that gives the thread block at `block` of `source`, a valid one, the code target
 * `target`: its `<target>` element is replaced, else the element goes after the header line, before
 * the first message. The line ending is the block's own.
 */
export function planRetarget(source: string, block: { start: number; end: number }, target: CodeTarget | DiagramTarget): TextEdit[] {
  return replaceTarget(source, block, (_, eol) => serializeTarget(target, eol));
}

/**
 * The one change that writes the `<target>` element of the block at `block`: what `element` makes of
 * the element the block holds replaces it, else goes after the header line.
 */
function replaceTarget(
  source: string,
  block: { start: number; end: number },
  element: (current: string | undefined, eol: string) => string,
): TextEdit[] {
  const text = source.slice(block.start, block.end);
  const eol = /\r\n|\n|\r/u.exec(text)![0];
  // A target stands before the first message, with only empty lines between it and the header.
  const written = /^([^\r\n]*(?:\r\n|\n|\r))(?:[ \t]*(?:\r\n|\n|\r))*/u.exec(text)!;
  const current = /^<target[ \t][^<>]*>[\s\S]*?[\r\n]<\/target>/u.exec(text.slice(written[0].length));
  if (current) {
    const start = block.start + written[0].length;
    return [{ start, end: start + current[0].length, text: element(current[0], eol) }];
  }
  const start = block.start + written[1]!.length;
  return [{ start, end: start, text: element(undefined, eol) + eol }];
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-065
/**
 * The picture element `written` with the frames of `target`: a frame whose values it already holds
 * keeps its own text, and so does the opening line when the picture is the same.
 */
function rewriteImageTarget(written: string, stored: ImageTarget, target: ImageTarget, eol: string): string {
  const lines = serializeImageTarget(target, eol).split(eol);
  const samePicture = stored.image === target.image && stored.src === target.src && stored.picture === target.picture;
  const kept = writtenFrames(written);
  const frames = target.frames.map((frame, index) => {
    const at = kept.findIndex((one) => sameFrame(one.frame, frame));
    return at < 0 ? lines[index + 1]! : kept.splice(at, 1)[0]!.text;
  });
  const opening = samePicture ? written.slice(0, /[\r\n]/u.exec(written)!.index) : lines[0]!;
  return [opening, ...frames, "</target>"].join(eol);
}

/**
 * The one change that gives the thread block at `block` of `source`, a valid one holding the picture
 * target `stored` or none, the picture target `target`.
 */
export function planImageTarget(
  source: string,
  block: { start: number; end: number },
  stored: ImageTarget | undefined,
  target: ImageTarget,
): TextEdit[] {
  return replaceTarget(source, block, (current, eol) => current === undefined || stored === undefined
    ? serializeImageTarget(target, eol)
    : rewriteImageTarget(current, stored, target, eol));
}

/** A whole thread block, with `eol` between its lines and none after the last. */
export function serializeThreadBlock(
  id: string,
  resolved: boolean,
  comments: readonly ThreadComment[],
  eol: string,
  target?: CodeTarget | ImageTarget | DiagramTarget,
): string {
  const parts = [headerLine(id, resolved), ...(target ? [serializeTarget(target, eol)] : [])];
  return [...parts, ...comments.map((comment) => serializeComment(comment, eol)), "-->"].join(eol);
}

/** A line that opens a message of a thread block, whatever its values. */
const MESSAGE_LINE = /^<comment(?=[^<>]*[ \t]id=")(?:[ \t]+[a-z]+="[^"<>]*")+[ \t]*>$/u;

/**
 * Where the message typed from `bodyStart` ends: the line break before its `</comment>`, else
 * `undefined`. A `</comment>` and `-->` the writer typed are part of the message, so the last such
 * pair counts, up to what is certainly not the message any more: a later message of the same block,
 * or a later marker or thread block.
 */
function draftEnd(value: string, bodyStart: number): number | undefined {
  const lines = value.slice(bodyStart).split("\n");
  const trimmed = lines.map(trimBlankEnd);
  const nextText = (from: number): number => {
    let index = from;
    while (index < trimmed.length && trimmed[index] === "") index += 1;
    return index;
  };
  let offset = bodyStart;
  let end: number | undefined;
  for (let index = 0; index < lines.length; index += 1) {
    if (trimmed[index] === "</comment>") {
      const next = nextText(index + 1);
      const line = trimmed[next] ?? "";
      if (MESSAGE_LINE.test(line)) return offset - 1;
      if (line === "-->") {
        end = offset - 1;
        if ((trimmed[nextText(next + 1)] ?? "").startsWith("<!-- COMMENT:")) break;
      }
    } else if (end !== undefined && threadHeader(trimmed[index]!)) {
      break;
    }
    offset += lines[index]!.length + 1;
  }
  return end;
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-045
/**
 * Escapes the messages a writer types in the source of thread blocks just inserted, so that they
 * can neither close the block nor end the message early. `drafts` maps the ID of each such message
 * to the ID of its thread; `value` is the text of the block editor and nothing else of it changes:
 * the other messages and thread blocks it holds stay as they are. Running it twice gives the same
 * text.
 */
export function sealThreadDrafts(value: string, drafts: ReadonlyMap<string, string>): string {
  let sealed = value;
  for (const commentId of drafts.keys()) {
    const opening = sealed.indexOf(`<comment id="${commentId}"`);
    const bodyStart = opening < 0 ? 0 : sealed.indexOf("\n", opening) + 1;
    if (bodyStart <= 0) continue;
    const close = draftEnd(sealed, bodyStart);
    if (close === undefined || close < bodyStart) continue;
    const body = sealed.slice(bodyStart, close)
      .replace(/&(?!(?:amp|lt|gt);)/gu, "&amp;")
      .replace(/</gu, "&lt;")
      .replace(/>/gu, "&gt;");
    sealed = sealed.slice(0, bodyStart) + body + sealed.slice(close);
  }
  return sealed;
}
