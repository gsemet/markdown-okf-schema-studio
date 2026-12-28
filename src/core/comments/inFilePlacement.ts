/**
 * Where the markers of a new thread go. The rule they all serve: the rendered page of the document
 * with the markers and the thread block is the page without them, except for the hidden elements of
 * the markers, in Studio and in a plain CommonMark reader with GitHub tables. The end marker goes
 * inline right after the last selected character. The start marker goes where the catalogue of
 * `inFileCatalogue.ts` says: inline before the word or after a sign that keeps inline content
 * (heading marks, table pipe, task box, container title), alone on a line above the word inside its
 * block, alone after a list or footnote mark, or around a whole block. A line never starts with the
 * start marker followed by text. Where no such place keeps both pages, the range widens to the whole
 * top-level block that holds that boundary; code, math, diagrams, figures and raw tables always do,
 * and a selection from a container's title into its body takes the whole container. Every placement
 * is checked by reading and rendering the result before it is returned, and the passage it reads
 * back must start on the first selected character.
 */

import MarkdownIt from "markdown-it";
import { applyTextEdits, sourceLines, type TextEdit } from "../edits/textEdit";
import { alignElement, buildLineTable, entityAt, renderedCharacters, type LineTable, type SourceSpan } from "../mapping/rawCopyAlignment";
import { regionAt } from "../mapping/rawCopyBalance";
import { definedReferences, imageOrAutolinkEnd, parseInline } from "../mapping/rawCopyInline";
import { RAW_COPY_PLACEHOLDER } from "../mapping/rawCopyKinds";
import { enclosingNodes, lineOf, RAW_DIRECTIVES, scanSource, type RawNode, type RawScan } from "../mapping/rawCopyScan";
import { diagramKindOfDirective } from "../render/diagramKinds";
import { renderMyst, type MystRenderContext } from "../render/mystRenderer";
import type { CodeTarget } from "./codeTarget";
import type { DiagramTarget } from "./diagramTarget";
import type { ImageTarget } from "./imageTarget";
import type { CommentSelection, SelectionEdge, ThreadComment } from "./inFileFormat";
import { readThreadSource, shownUrls, topLevelBlocks, type TopBlock } from "./inFileSource";
import { containerPlaces, imgAlone, LINE_LEAD, markerLines, startPlaces, titleContainer } from "./inFileCatalogue";
import { resolveStart, titleOffset } from "./inFileStart";
import { lineEnding, planCreate, type MarkerPlace } from "./inFileThreads";
import { sameOtherThreads } from "./inFileSameThreads";
import { linesOfRanges } from "./overlappingComments";

export const CANNOT_PLACE_COMMENT = "The comment cannot be placed here.";

/** A passage already located in the source (a thread moved from a comments file). */
export interface SourceRange {
  kind: "offsets";
  start: number;
  end: number;
}

export interface NewThread {
  id: string;
  resolved: boolean;
  comments: readonly ThreadComment[];
  target?: CodeTarget | ImageTarget | DiagramTarget;
  /**
   * The thread block is already in the source (a thread whose markers move): only its two markers
   * are written, and both marker elements must be on the page.
   */
  markersOnly?: boolean;
}

/**
 * The two pages the placement check rendered (CR 602): the text before the new thread and the text
 * with it, as the renderer writes them, with the ID of the thread whose marker elements the second holds.
 */
export interface PlacedRender {
  id: string;
  before: string;
  after: string;
}

/**
 * The edits of a new thread, whether both ends of the selection were found in the source, and the
 * pages that check compared (a session that shows the change without a render reuses them).
 */
export type PlacedThread = { edits: TextEdit[]; exact: boolean; rendered?: PlacedRender } | { refused: string; exact: boolean };

/** The source offsets of the first character of a range selection and just after its last one. */
export function selectionOffsets(source: string, selection: Extract<CommentSelection, { kind: "range" }>): SourceRange | undefined {
  const table = buildLineTable(source);
  const start = edgeOffset(source, table, selection.start, "start");
  const end = edgeOffset(source, table, selection.end, "end");
  return start === undefined || end === undefined ? undefined : { kind: "offsets", start, end };
}

/**
 * The spans of the rendered characters of an edge's element: the element on its lines, or, for an edge
 * the page reads in the title of a container (one line, the opening line), the title the opening line writes.
 */
function alignEdge(
  source: string,
  table: LineTable,
  edge: SelectionEdge,
  rendered: readonly string[],
  furtherImages = true,
  line = edge.line,
  scan: () => RawScan = () => scanSource(source),
): SourceSpan[] | undefined {
  const spans = alignElement(source, table, line, line + Math.max(edge.line, edge.endLine) - edge.line, edge.text, rendered, furtherImages);
  if (spans || edge.endLine > edge.line) return spans;
  const info = scan().lines[line - 1];
  const from = info?.kind === "fence" ? titleOffset(source, info) : undefined;
  if (!info || from === undefined) return undefined;
  const title = source.slice(from, info.end).trimEnd();
  return alignElement(title, buildLineTable(title), 1, 1, edge.text, rendered, furtherImages)
    ?.map((span) => ({ start: span.start + from, end: span.end + from }));
}

/** The source offset of the first character of the selection (`start`) or just after its last one. */
function edgeOffset(source: string, table: LineTable, edge: SelectionEdge, side: "start" | "end", furtherImages = true): number | undefined {
  const rendered = renderedCharacters(edge.text);
  if (rendered.length === 0) return undefined;
  const spans = alignEdge(source, table, edge, rendered, furtherImages);
  if (!spans) return undefined;
  const before = renderedCharacters(edge.text.slice(0, edge.offset)).length;
  return side === "start" ? spans[before]?.start : spans[before - 1]?.end;
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-015
/**
 * True when the text of each end of the selection renders at one place of `source` only. A selection
 * of an older render found at its lines could otherwise be a twin that moved onto them.
 */
export function onlyPassage(source: string, selection: CommentSelection): boolean {
  if (selection.kind !== "range") return false;
  const table = buildLineTable(source);
  // Every line is tried: the document is scanned once, not at each of them.
  let scanned: RawScan | undefined;
  const scan = (): RawScan => scanned ??= scanSource(source);
  return [selection.start, selection.end].every((edge) => {
    const rendered = renderedCharacters(edge.text);
    const span = Math.max(edge.line, edge.endLine) - edge.line;
    const found = new Set<number>();
    for (let line = 1; line + span <= table.starts.length && found.size < 2; line += 1) {
      const first = alignEdge(source, table, edge, rendered, true, line, scan)?.[0];
      if (first) found.add(first.start);
    }
    return found.size === 1;
  });
}

/** Whether a text can hold a bare address: a web address, an e-mail, a `mailto:` or an `xmpp:` address. */
const WEB_ADDRESS = /https?:\/\/|www\.|@|mailto:|xmpp:/iu;
/** Where one can start as written; `_` before it can open emphasis, as in `_https://x_`. */
const URL_START = /(?<![\p{L}\p{N}@/.-])(?<![\p{L}\p{N}]_+)(?:https?:\/\/|www\.)/giu;
/** Where an e-mail, `mailto:` or `xmpp:` address can start as written: after a character that is not of a local part. */
const MAIL_START = /(?<![A-Za-z0-9._+-])(?=[A-Za-z0-9._+\\-]|mailto:|xmpp:)/giu;

/** The index just after the Markdown that writes `url` at `at` (escapes and entities included), or -1. */
function writtenEnd(text: string, at: number, url: string): number {
  let index = at;
  for (let shown = 0; shown < url.length;) {
    const entity = entityAt(text, index);
    if (entity && url.startsWith(entity.shown, shown)) {
      index += entity.length;
      shown += entity.shown.length;
      continue;
    }
    if (text[index] === "\\" && text[index + 1] === url[shown]) index += 1;
    if (text[index] !== url[shown]) return -1;
    index += 1;
    shown += 1;
  }
  return index;
}

/** What the whole document tells about a block: the URLs it shows, the reference labels it defines. */
interface PageReferences {
  readonly urls: ReadonlySet<string>;
  readonly defines: (label: string) => boolean;
}

/** The index just after each bare URL of `text` that the page shows as one of `urls`, by its start. */
function urlSpans(text: string, urls: ReadonlySet<string>): Map<number, number> {
  const spans = new Map<number, number>();
  if (urls.size === 0) return spans;
  for (const { index } of text.matchAll(URL_START)) {
    const end = Math.max(-1, ...[...urls].map((url) => writtenEnd(text, index, url)));
    if (end > index) spans.set(index, end);
  }
  const mails = [...urls].filter((url) => url.includes("@"));
  if (mails.length === 0) return spans;
  for (const { index } of text.matchAll(MAIL_START)) {
    if (spans.has(index)) continue;
    const end = Math.max(-1, ...mails.map((url) => writtenEnd(text, index, url)));
    if (end > index) spans.set(index, end);
  }
  return spans;
}

/**
 * The [start, end) spans of the images, the autolinks, the bare URLs, the code spans (with the
 * `{name}` of a role before one) and the inline math (`$...$`, `$$...$$`) of an inline text: a table
 * cell, a heading, or the lines of one paragraph joined by line breaks (a construct can wrap over
 * them). A marker never goes inside one.
 */
function inlineConstructs(text: string, page: PageReferences): Array<[number, number]> {
  const found: Array<[number, number]> = [];
  const addresses = urlSpans(text, page.urls);
  // A URL in the text of a link (`[…](…)`, `[…][…]`) is words there: a marker can go inside it.
  const links = addresses.size === 0 ? [] : parseInline(text).filter((span) => text[span.openStart] === "[");
  for (const start of addresses.keys()) {
    if (links.some((span) => span.openEnd <= start && start < span.closeStart)) addresses.delete(start);
  }
  for (let index = 0; index < text.length;) {
    const char = text[index];
    if (char === "\\") {
      index += 2;
      continue;
    }
    // A shortcut reference link that shows its URL: a marker inside the brackets would break the label.
    const shortcut = char === "[" ? /^\[((?:https?:\/\/|www\.)[^[\]\s]*)\](?![([])/iu.exec(text.slice(index)) : null;
    const link = shortcut && page.defines(shortcut[1]!) ? index + shortcut[0].length
      : addresses.get(index) ?? imageOrAutolinkEnd(text, index, page.defines);
    if (link > index) {
      found.push([index, link]);
      index = link;
      continue;
    }
    if (char === "`") {
      let run = 1;
      while (text[index + run] === "`") run += 1;
      const closer = new RegExp("(?<!`)`{" + run + "}(?!`)", "u").exec(text.slice(index + run));
      if (!closer) {
        index += run;
        continue;
      }
      const role = /\{[\w:.+-]+\}$/u.exec(text.slice(0, index));
      const end = index + run + closer.index + run;
      found.push([role ? index - role[0].length : index, end]);
      index = end;
      continue;
    }
    if (char === "$") {
      const fence = text[index + 1] === "$" ? "$$" : "$";
      const close = text.indexOf(fence, index + fence.length + 1);
      const inner = close > 0 ? text.slice(index + fence.length, close) : "";
      // Dollar math as MyST reads it: no space inside either dollar, no digit after the closing one.
      if (close > 0 && !/^\s|\s$/u.test(inner) && !/\d/u.test(text[close + fence.length] ?? "")) {
        found.push([index, close + fence.length]);
        index = close + fence.length;
        continue;
      }
    }
    index += 1;
  }
  return found;
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-046
/**
 * An offset inside an image, an autolink, a bare URL, a code span, a role or inline math moves just
 * outside that whole construct, also when the construct wraps over several lines of its paragraph
 * (their container prefixes, `>` or the indentation of a list item, are not part of its text).
 */
function outsideConstruct(scan: RawScan, offset: number, side: "start" | "end", page: PageReferences): number {
  const line = scan.lines[lineOf(scan, offset)]!;
  if (line.kind !== "para" && line.kind !== "atx" && line.kind !== "table") return offset;
  const region = regionAt(scan, offset);
  if (!region) return offset;
  const around = inlineConstructs(region.text, page)
    .map(([start, end]) => [region.map[start]!, region.map[end]!] as const)
    .find(([start, end]) => start < offset && offset < end);
  return !around ? offset : side === "start" ? around[0] : around[1];
}

/**
 * The offset an edge of a passage takes in `source`: itself, or just outside the image, address, code
 * span, role or inline math it is inside of (the place a new comment's marker takes before the
 * placement tries its other places).
 */
export async function offsetOutsideConstruct(source: string, offset: number, side: "start" | "end"): Promise<number> {
  const scan = scanSource(source);
  const addressed = WEB_ADDRESS.test(regionAt(scan, offset)?.text ?? "");
  return outsideConstruct(scan, offset, side, { urls: addressed ? await shownUrls(source) : new Set<string>(), defines: definedReferences(source) });
}

/** What starts a code span, inline math or a role: the other constructs are images and addresses. */
const CODE_OR_MATH = /^[`${]/u;

/** Whether this end of the selection is on an image, an autolink or a bare URL. */
function atImageOrAddress(scan: RawScan, offset: number, side: "start" | "end", page: PageReferences): boolean {
  const region = regionAt(scan, offset);
  return region !== undefined && inlineConstructs(region.text, page).some(([start, end]) => {
    const from = region.map[start]!;
    const to = region.map[end]!;
    const touches = side === "start" ? from <= offset && offset < to : from < offset && offset <= to;
    return touches && !CODE_OR_MATH.test(region.text.slice(start));
  });
}

/**
 * Whether `offset` is just after an image that is a paragraph (or a heading) of its own; an `<img>`
 * tag of a list item is not counted, which takes an inline marker without this module's image rules.
 */
function endsImageLine(source: string, scan: RawScan, offset: number, page: PageReferences): boolean {
  const line = scan.lines[lineOf(scan, offset - 1)]!;
  const text = source.slice(line.start, offset);
  const at = text.search(/!\[|<img(?=[\s/>])/iu);
  if (at < 0 || source.slice(offset, line.end).trim() !== "") return false;
  const lead = text.startsWith("<", at) ? /^[ \t>]*$/u : LINE_LEAD;
  if (!lead.test(text.slice(0, at)) || imageOrAutolinkEnd(text, at, page.defines) !== text.length) return false;
  const paragraph = regionAt(scan, offset - 1);
  return paragraph === undefined || paragraph.text.trim() === text.slice(at);
}

/**
 * The inline places of a boundary, best first, or none when no inline marker fits. A start follows
 * the catalogue; an end is the offset itself, and an `<img>` alone on its line also takes an end on
 * the line after it.
 */
function inlinePlaces(
  source: string,
  scan: RawScan,
  offset: number,
  side: "start" | "end",
  blockLines: ReadonlySet<number>,
  lines: ReadonlySet<number>,
): MarkerPlace[] {
  if (side === "start") return startPlaces(source, scan, offset, blockLines, lines);
  const line = scan.lines[lineOf(scan, offset)]!;
  // Text lines only (a paragraph, a list, quote or admonition line, a heading, a table row): code,
  // fences and HTML take no marker.
  // A word of a container's title is text too: an end after it stays inside the title.
  const title = line.kind === "fence" ? titleOffset(source, line) : undefined;
  if (line.kind !== "para" && line.kind !== "atx" && line.kind !== "table" && (title === undefined || offset <= title)) return [];
  const image = imgAlone(source, line);
  const here: MarkerPlace = { kind: "inline", offset };
  if (!image || offset !== image.to) return [here];
  return [here, { kind: "inline", offset: line.end, lead: lineEnding(source) + image.indent }];
}

/** The top-level block that holds the 0-based line, if any. */
function blockAt(blocks: readonly TopBlock[], line: number): TopBlock | undefined {
  let found: TopBlock | undefined;
  for (const block of blocks) {
    if (block.line > line) break;
    found = block;
  }
  return found && line <= found.endLine ? found : undefined;
}

/** Blocks that are anchored as a whole, whatever the selection inside them: code, math, figures and raw tables. */
const WHOLE_BLOCKS = new Set(["code", "math", "directive:math", "directive:mermaid", "directive:figure", "directive:csv-table"]);

/** Whether a top-level block is anchored as a whole: the above, raw directives and diagrams. */
function wholeBlock(type: string): boolean {
  if (WHOLE_BLOCKS.has(type)) return true;
  const directive = type.startsWith("directive:") ? type.slice("directive:".length) : undefined;
  return directive !== undefined && (RAW_DIRECTIVES.has(directive) || diagramKindOfDirective(directive) !== undefined);
}

interface Boundary {
  block: TopBlock;
  inline: MarkerPlace[];
}

interface Attempt {
  start: MarkerPlace;
  end: MarkerPlace;
}

/** The offset of an inline place. */
const placeOffset = (place: MarkerPlace): number => place.kind === "inline" ? place.offset : -1;

/**
 * The marker places to try, from the narrowest range to the widest. `container`: the start is a word
 * of a container's title and the selection goes on into its body (or beyond): the narrow places are
 * not tried; the whole container (when the selection ends in it) comes first, then today's widening.
 */
function attempts(first: Boundary, last: Boundary, container?: { whole: Attempt[]; inside: boolean }): Attempt[] {
  const startBlocks: MarkerPlace[] = [false, true].map((spaced) => ({ kind: "block", line: first.block.line, spaced }));
  const endBlocks: MarkerPlace[] = [false, true].map((spaced) => ({ kind: "block", line: last.block.endLine, spaced }));
  const start = first.inline[0];
  const end = last.inline[0];
  const list: Attempt[] = [];
  if (container) {
    if (container.inside) list.push(...container.whole);
    startBlocks.forEach((wide, index) => list.push({ start: wide, end: endBlocks[index]! }));
    return list;
  }
  // Only an `<img>` alone on its line gives a second place to an end.
  for (const to of last.inline) {
    for (const place of first.inline) if (placeOffset(place) < placeOffset(to)) list.push({ start: place, end: to });
  }
  // Boundaries of two blocks widen one at a time. In one block, a start line before the block with an
  // inline end (the first line of an untitled admonition, whose generated title is not highlighted),
  // then the whole block.
  if (start && (first.block.line !== last.block.line || !end)) for (const wide of endBlocks) list.push({ start, end: wide });
  for (const to of last.inline) for (const wide of startBlocks) list.push({ start: wide, end: to });
  startBlocks.forEach((wide, index) => list.push({ start: wide, end: endBlocks[index]! }));
  return list;
}

/** The rendered page without the marker elements and without the source line numbers. */
function comparable(html: string): string {
  return html
    .replace(/<(span|div)\b[^>]*\bdata-okf-comment-(?:start|end)="[^"]*"[^>]*><\/\1>/gu, "")
    .replace(/\sdata-(?:[a-z]+-)*line="[^"]*"/gu, "")
    // The ids of tab sets and radio groups hold their source line.
    .replace(/\bmyst-(tab|tabpanel|radio-group|radio)-\d+/gu, "myst-$1")
    // The space a start marker adds after the box of a task item (R1) shows as one.
    .replace(/(<input\b[^>]*>)[ \t]{2,}/gu, "$1 ")
    .replace(/>\s+</gu, "><")
    .replace(/\n{2,}/gu, "\n")
    .trim();
}

let plainReader: MarkdownIt | undefined;

/**
 * The last pages the check rendered, by their exact text and the context they were rendered with (the
 * source path, the MyST extensions and the hidden comments): the page of the text a check wrote is the page it renders as
 * "before" when the next comment is saved on that text, so a save after a save renders the document
 * once. The render is a function of that text and context, so a held page is the page a new render
 * would give; nothing of the check is skipped.
 */
const HELD_PAGES = 2;
const heldPages = new Map<string, string>();

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-024
/** The key of a held page: the context's source path, sorted extensions and hidden comments, then the text. */
function pageKey(text: string, context: MystRenderContext | undefined): string {
  if (!context) return `:${text}`;
  const extensions = context.enabledMystExtensions ? [...context.enabledMystExtensions].sort().join(",") : "";
  const hidden = context.hiddenComments?.length ? JSON.stringify(context.hiddenComments) : "";
  return `${context.sourcePath ?? ""}\u0000${extensions}\u0000${hidden}\u0000${text}`;
}

function holdPage(text: string, html: string, context: MystRenderContext | undefined): void {
  const key = pageKey(text, context);
  heldPages.delete(key);
  heldPages.set(key, html);
  while (heldPages.size > HELD_PAGES) heldPages.delete(heldPages.keys().next().value!);
}

/** Directives that read other files or the folder (include, code file, toctree glob, diagram file). */
const READS_FILES = /\{(?:include|literalinclude|toctree|uml|plantuml)\}|\.puml\b/iu;

/**
 * A render of `text`, and whether its page may be held: not when it read a file (or may have: the text
 * has such a directive), since the key does not see a file that changes on disk.
 */
async function renderPage(text: string, context: MystRenderContext | undefined): Promise<{ html: string; holdable: boolean }> {
  const { html, dependencies } = await renderMyst(text, context);
  return { html, holdable: dependencies.length === 0 && !READS_FILES.test(text) };
}

/** The raw page of `text`: the held one, or a render. */
export async function renderedPage(text: string, context: MystRenderContext | undefined): Promise<string> {
  const held = heldPages.get(pageKey(text, context));
  if (held !== undefined) return held;
  const { html, holdable } = await renderPage(text, context);
  if (holdable) holdPage(text, html, context);
  return html;
}

const MARKERS = /<!--\s*COMMENT:[^\s:]+:(?:start|end|thread)\b[\s\S]*?-->/gu;

/**
 * The page of a plain CommonMark reader with GitHub tables, without the thread markers and blocks.
 * `escaped` also removes the shown markers of that thread ID: those written inside a backtick-fenced
 * directive, which such a reader shows as a code block (a known limit). `joined` is a thread ID whose
 * markers alone on their lines do not break a paragraph: where one stands between two paragraphs,
 * they are one (the accepted cost of R2 in a `:::` body, an alert or a footnote, whose text a plain
 * reader shows as one paragraph). The caller tries the page with and without it.
 */
function plainPage(source: string, escaped?: string, joined?: string): string {
  plainReader ??= new MarkdownIt({ html: true });
  // The first word of a footnote or of a definition under its start marker (R3) is the text of that block to a reader that
  // has no footnotes or definition lists: it reads the indented line under the mark as the same text (or, in a
  // footnote, as a code block), so it is read as written glued.
  const glued = source.replace(/((?:\[\^[^\]\s]+\]:|^[ \t>]*:)[ \t]*<!-- COMMENT:[^\s:]+:start -->)[ \t]*\r?\n[ \t>]* {2,4}/gmu, "$1");
  let html = plainReader.render(glued);
  if (joined) html = html.replace(new RegExp(`</p>\\s*<!-- COMMENT:${joined}:(?:start|end) -->\\s*<p>`, "gu"), "\n");
  html = html.replace(MARKERS, "");
  if (escaped) html = html.split(`&lt;!-- COMMENT:${escaped}:start --&gt;`).join("").split(`&lt;!-- COMMENT:${escaped}:end --&gt;`).join("");
  // The line break a marker alone on its line leaves at the start of a paragraph or an item, and the space before it, are not shown.
  return html
    // The space a start marker adds after the box of a task item (R1) is one space to a reader.
    .replace(/(\[[ xX]\])[ \t]{2,}(?=\S)/gu, "$1 ")
    .replace(/[ \t]+\n/gu, "\n")
    .replace(/>\s+</gu, "><")
    .replace(/(<(?:p|li|dd|dt|td|th)>)\s+/gu, "$1")
    .replace(/\n{2,}/gu, "\n")
    .trim();
}

/** Whether `offset` is inside a backtick-fenced directive (` ```{note} `), a code block to a plain reader. */
function inBacktickDirective(scan: RawScan, offset: number): boolean {
  return enclosingNodes(scan, offset).some((node) => node.kind === "fence" && node.fenceChar === "`");
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-046
/**
 * The edits that write the new thread on the selected passage of `source`. The planner refuses
 * when no placement keeps the rendered page, or when the lines of the selection hold no block.
 * `context` is what the shown page was rendered with (see `createMystRenderContext`): the check
 * renders both pages with it, so that it compares the pages the preview shows.
 */
export async function planNewThread(
  source: string,
  selection: CommentSelection | SourceRange,
  thread: NewThread,
  context?: MystRenderContext,
): Promise<PlacedThread> {
  const scan = scanSource(source);
  const table = buildLineTable(source);
  const blocks = await topLevelBlocks(source);
  const { seen, threads } = await readThreadSource(source);
  let exact = false;
  let startOffset: number | undefined;
  let endOffset: number | undefined;
  let startLine: number;
  let endLine: number;
  // The ends of a selection with an image or an address, whose inline markers must be on the page:
  // one inside a block of raw HTML is dropped.
  const shown: Array<"start" | "end"> = [];
  // The ends that left an image or an address, or follow an image that is a line of its own.
  const left: Array<"start" | "end"> = [];
  // What the page reads as an image or an address; a whole-block selection needs none.
  let page: PageReferences | undefined;
  if (selection.kind === "block") {
    startLine = selection.line - 1;
    endLine = Math.max(selection.line, selection.endLine) - 1;
  } else {
    // A plain reader shows an inline marker in a backtick-fenced directive: an end there that only
    // the further reading of images finds counts as not found.
    const find = (range: Extract<CommentSelection, { kind: "range" }>, side: "start" | "end"): number | undefined => {
      const offset = edgeOffset(source, table, range[side], side);
      const shownThere = offset !== undefined && inBacktickDirective(scan, offset);
      return shownThere && edgeOffset(source, table, range[side], side, false) === undefined ? undefined : offset;
    };
    startOffset = selection.kind === "offsets" ? selection.start : find(selection, "start");
    endOffset = selection.kind === "offsets" ? selection.end : find(selection, "end");
    exact = startOffset !== undefined && endOffset !== undefined;
    const addressed = [startOffset, endOffset]
      .some((offset) => offset !== undefined && WEB_ADDRESS.test(regionAt(scan, offset)?.text ?? ""));
    const refs = { urls: addressed ? await shownUrls(source) : new Set<string>(), defines: definedReferences(source) };
    page = refs;
    const media = selection.kind === "range" && (
      [selection.start, selection.end].some((edge) => edge.text.includes(RAW_COPY_PLACEHOLDER))
      || (startOffset !== undefined && atImageOrAddress(scan, startOffset, "start", refs))
      || (endOffset !== undefined && atImageOrAddress(scan, endOffset, "end", refs)));
    if (media) shown.push("start", "end");
    const leaves = (offset: number | undefined, side: "start" | "end"): number | undefined => {
      if (offset === undefined) return undefined;
      const outside = outsideConstruct(scan, offset, side, refs);
      if ((outside !== offset && atImageOrAddress(scan, offset, side, refs))
        || (side === "end" && endsImageLine(source, scan, offset, refs))) left.push(side);
      return outside;
    };
    startOffset = leaves(startOffset, "start");
    endOffset = leaves(endOffset, "end");
    // An edge that was not found names its lines: only a selection of the page can miss one.
    const edges = selection as Extract<CommentSelection, { kind: "range" }>;
    startLine = startOffset === undefined ? edges.start.line - 1 : lineOf(scan, startOffset);
    endLine = endOffset === undefined
      ? Math.max(edges.end.line, edges.end.endLine) - 1
      : lineOf(scan, Math.max(0, endOffset - 1));
  }
  // The lines of a rendered block can run into the blank lines after it, which no block holds.
  endLine = Math.min(endLine, scan.lines.length - 1);
  const lines = sourceLines(source);
  while (endLine > startLine && source.slice(lines.start(endLine), lines.end(endLine)).trim() === "") endLine -= 1;
  const startBlock = blockAt(blocks, startLine);
  const endBlock = blockAt(blocks, endLine);
  if (!startBlock || !endBlock || endBlock.line < startBlock.line) return { refused: CANNOT_PLACE_COMMENT, exact };
  // The 0-based lines of the thread blocks: no marker is written on one of them.
  const blockLines = linesOfRanges(threads.map(({ block }) => [lineOf(scan, block.start), lineOf(scan, block.end - 1)] as const));
  const marks = markerLines(source, scan);
  // A start in the title of a container: the selection takes the whole container when it ends inside it.
  const titled = startOffset === undefined || wholeBlock(startBlock.type) ? undefined : titleContainer(source, scan, startOffset);
  const container = titled && endLine > lineOf(scan, startOffset!)
    ? { whole: containerPlaces(source, scan, titled.node), inside: endLine <= (titled.node.closeLine ?? titled.node.lastLine) }
    : undefined;
  const boundary = (block: TopBlock, offset: number | undefined, side: "start" | "end"): Boundary => ({
    block,
    inline: offset === undefined || wholeBlock(block.type) ? [] : inlinePlaces(source, scan, offset, side, blockLines, marks),
  });
  let before: string | undefined;
  let rawBefore = "";
  let plainBefore: string | undefined;
  // The page shows a footnote at its end: a start outside the footnote the passage starts in, or a
  // block marker beside an inline one in a footnote, would highlight what lies between. Such an
  // attempt comes last, for a passage that no other places.
  const footnoteAt = (offset: number): RawNode | undefined =>
    scan.lines[lineOf(scan, offset)]!.chain.find((part) => part.node.kind === "footnote")?.node;
  const inFootnote = (place: MarkerPlace): boolean => place.kind === "inline" && footnoteAt(place.offset) !== undefined;
  const home = startOffset === undefined ? undefined : footnoteAt(startOffset);
  const farther = ({ start, end }: Attempt): number => Number(
    (start.kind !== end.kind && (inFootnote(start) || inFootnote(end)))
    || (home !== undefined && start.kind === "inline" && footnoteAt(start.offset) !== home));
  // The end marker after an `<img>` tag of its own must be on the page, and not as an element of its
  // own that ends a container, which brings back the space above it: a footnote or a block of raw
  // HTML can hold the tag's line, where the renderer cannot keep the marker with the image.
  const endsImg = endOffset !== undefined && imgAlone(source, scan.lines[lineOf(scan, endOffset - 1)]!)?.to === endOffset;
  const endMarker = `data-okf-comment-end="${thread.id}"`;
  const lastChild = new RegExp(`<div[^>]*\\s${endMarker}[^>]*></div>\\s*</(?:div|aside|details)>`, "u");
  const list = attempts(boundary(startBlock, startOffset, "start"), boundary(endBlock, endOffset, "end"), container);
  for (const attempt of list.sort((one, other) => farther(one) - farther(other))) {
    const created = planCreate(source, seen, { ...attempt, after: endBlock.endLine }, thread);
    const edits = thread.markersOnly ? created.slice(0, -1) : created;
    const after = applyTextEdits(source, edits);
    // The plain reader first: it is the cheapest check.
    const inDirective = (place: MarkerPlace): boolean => place.kind === "inline" && inBacktickDirective(scan, place.offset);
    // In a backtick-fenced directive a plain reader shows an inline marker: such an end takes none
    // there, and widens.
    if (left.some((side) => inDirective(attempt[side]))) continue;
    const fenced = [attempt.start, attempt.end].some(inDirective);
    plainBefore ??= plainPage(source);
    const plain = plainPage(after, fenced ? thread.id : undefined);
    if (plain !== plainBefore && plainPage(after, fenced ? thread.id : undefined, thread.id) !== plainBefore) continue;
    const read = await readThreadSource(after);
    const made = read.threads.find((found) => found.id === thread.id);
    if (!made || made.reason || read.threads.length !== threads.length + (thread.markersOnly ? 0 : 1)) continue;
    // The passage the written source reads back starts on the first selected character.
    if (attempt.start.kind === "inline" && attempt.start.word !== undefined) {
      const word = attempt.start.word;
      let wanted = word + edits.reduce((sum, edit) => edit.start <= word ? sum + edit.text.length : sum, 0);
      while (wanted < after.length && /\s/u.test(after[wanted]!)) wanted += 1;
      if (resolveStart(after, made) !== wanted) continue;
    }
    // Every other thread is the same after the placement, or the next placement is tried.
    if (!sameOtherThreads(source, threads, after, read.threads, thread.id)) continue;
    if (before === undefined) {
      rawBefore = await renderedPage(source, context);
      before = comparable(rawBefore);
    }
    const heldAfter = heldPages.get(pageKey(after, context));
    const rendered = heldAfter === undefined ? await renderPage(after, context) : { html: heldAfter, holdable: true };
    const { html } = rendered;
    const missing = (side: "start" | "end"): boolean => !html.includes(`data-okf-comment-${side}="${thread.id}"`);
    // A picture target is drawn between the two marker elements of the page, and the diagram of a
    // diagram target is counted between them: both must be there, also those on lines of their own.
    const dropped = thread.target?.kind === "image" || thread.target?.kind === "diagram" || thread.markersOnly
      ? missing("start") || missing("end")
      : shown.some((side) => attempt[side].kind === "inline" && missing(side));
    // A start right after an image that is a paragraph of its own keeps the page only as a block of
    // its own (the renderer's image rules). In a backtick-fenced directive it takes none either.
    const { start } = attempt;
    const framed = start.kind === "inline" && start.lead === undefined && inDirective(start)
      && endsImageLine(source, scan, start.offset, page!)
      && new RegExp(`<div[^>]*\\sdata-okf-comment-start="${thread.id}"`, "u").test(html);
    const strayed = endsImg && attempt.end.kind === "inline" && (!html.includes(endMarker) || lastChild.test(html));
    if (!dropped && !framed && !strayed && comparable(html) === before) {
      if (rendered.holdable) holdPage(after, html, context);
      return { edits, exact, rendered: { id: thread.id, before: rawBefore, after: html } };
    }
  }
  return { refused: CANNOT_PLACE_COMMENT, exact };
}
