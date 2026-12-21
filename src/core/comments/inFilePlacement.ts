/**
 * Where the markers of a new thread go. The rule they all serve: the rendered page of the document
 * with the markers and the thread block is the page without them, except for the hidden elements of
 * the markers, in Studio and in a plain CommonMark reader with GitHub tables. A boundary takes an
 * inline marker at its source offset, in a paragraph, a heading, a list item, a table cell or an
 * admonition line. A start at the beginning of a line's content (where `<!--` would open an HTML
 * block) moves to the end of the previous text line (before its hard break, if any), or to a line of
 * its own before the block. The exception is the first character of an ATX heading's text: the
 * content of the heading is inline, so the start stays right after the `#` marks.
 * Where no such place keeps both pages, the range widens to the whole top-level block that holds
 * that boundary; code, math, diagrams, figures and raw tables always do. Every placement is checked
 * by reading and rendering the result before it is returned.
 */

import MarkdownIt from "markdown-it";
import { applyTextEdits, sourceLines, type TextEdit } from "../edits/textEdit";
import { alignElement, buildLineTable, entityAt, renderedCharacters, type LineTable } from "../mapping/rawCopyAlignment";
import { regionAt } from "../mapping/rawCopyBalance";
import { definedReferences, imageOrAutolinkEnd, parseInline } from "../mapping/rawCopyInline";
import { RAW_COPY_PLACEHOLDER } from "../mapping/rawCopyKinds";
import { enclosingNodes, RAW_DIRECTIVES, scanSource, type RawNode, type RawScan } from "../mapping/rawCopyScan";
import { diagramKindOfDirective } from "../render/diagramKinds";
import { renderMyst, type MystRenderContext } from "../render/mystRenderer";
import type { CodeTarget } from "./codeTarget";
import type { ImageTarget } from "./imageTarget";
import type { CommentSelection, SelectionEdge, ThreadComment } from "./inFileFormat";
import { readThreadSource, shownUrls, topLevelBlocks, type TopBlock } from "./inFileSource";
import { lineEnding, planCreate, type MarkerPlace } from "./inFileThreads";
import { sameOtherThreads } from "./inFileSameThreads";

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
  target?: CodeTarget | ImageTarget;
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

/** The source offset of the first character of the selection (`start`) or just after its last one. */
function edgeOffset(source: string, table: LineTable, edge: SelectionEdge, side: "start" | "end", furtherImages = true): number | undefined {
  const rendered = renderedCharacters(edge.text);
  if (rendered.length === 0) return undefined;
  const spans = alignElement(source, table, edge.line, Math.max(edge.line, edge.endLine), edge.text, rendered, furtherImages);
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
  return [selection.start, selection.end].every((edge) => {
    const rendered = renderedCharacters(edge.text);
    const span = Math.max(edge.line, edge.endLine) - edge.line;
    const found = new Set<number>();
    for (let line = 1; line + span <= table.starts.length && found.size < 2; line += 1) {
      const first = alignElement(source, table, line, line + span, edge.text, rendered)?.[0];
      if (first) found.add(first.start);
    }
    return found.size === 1;
  });
}

/** The 0-based line of `offset`. */
function lineOf(scan: RawScan, offset: number): number {
  let low = 0;
  let high = scan.lines.length - 1;
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if (scan.lines[middle]!.start <= offset) low = middle;
    else high = middle - 1;
  }
  return low;
}

/**
 * Only indentation and block markers before the offset: a comment there starts an HTML block. The
 * `#` marks of an ATX heading are listed for a start in a line's lead, but `inlinePlaces()` keeps a
 * start at the first character of a heading's text after them (the heading content is inline).
 */
const LINE_LEAD = /^[ \t]*(?:(?:>|[-+*](?=[ \t])|\d{1,9}[.)](?=[ \t])|#{1,6}(?=[ \t])|:(?=[ \t])|\[[ xX]\](?=[ \t])|\[\^[^\]\s]+\]:)[ \t]*)*$/u;

/** The 0-based index of the last non-blank line before `index`, or -1. */
function previousText(scan: RawScan, index: number): number {
  let at = index - 1;
  while (at >= 0 && scan.lines[at]!.kind === "blank") at -= 1;
  return at;
}

/**
 * The end of the text of a 0-based line: before its trailing spaces and tabs, and before a trailing
 * backslash (a hard break, or a literal backslash at the end of a block). A marker after either
 * would turn the spaces into text or escape the marker's `<`.
 */
function textEnd(source: string, scan: RawScan, index: number): number {
  const { start } = scan.lines[index]!;
  let end = scan.lines[index]!.end;
  while (end > start && (source[end - 1] === " " || source[end - 1] === "\t")) end -= 1;
  let slashes = 0;
  while (end - slashes > start && source[end - 1 - slashes] === "\\") slashes += 1;
  return slashes % 2 === 1 ? end - 1 : end;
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

/** The fence, code block or alert whose opening lines (fence line, option lines, alert title) hold `line`. */
function openingAt(scan: RawScan, line: number): RawNode | undefined {
  return scan.nodes.find((node) => (node.kind === "fence" || node.kind === "code" || node.kind === "alert")
    && node.firstLine <= line && line < node.firstLine + node.openLines);
}

/**
 * The span of the `<img>` tag that is all the content of its line, and the prefix a following line
 * needs to stay in the same quote or list item.
 */
function imgAlone(source: string, line: { start: number; end: number }): { from: number; to: number; indent: string } | undefined {
  const text = source.slice(line.start, line.end);
  const at = text.search(/<img(?=[\s/>])/iu);
  if (at < 0 || !LINE_LEAD.test(text.slice(0, at))) return undefined;
  const to = imageOrAutolinkEnd(text, at);
  if (to < 0 || text.slice(to).trim() !== "") return undefined;
  return { from: line.start + at, to: line.start + to, indent: text.slice(0, at).replace(/[^ \t>]/gu, " ") };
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

/** A web address at the very start of a text. */
const ADDRESS_HERE = /^(?:https?:\/\/|www\.)/iu;

/**
 * Where a start on a web address that is glued to the text before it (`ab_https://...`, which the
 * page shows as text and a marker would turn into a link) falls back to: before its underscores,
 * then before the whole word. The glued characters join the highlight.
 */
function gluedAddressStarts(source: string, line: { start: number; end: number }, offset: number): number[] {
  if (!ADDRESS_HERE.test(source.slice(offset, line.end))) return [];
  const before = source.slice(line.start, offset);
  const starts = [/_*$/u, /\S*$/u].map((glued) => offset - glued.exec(before)![0].length);
  return [...new Set(starts)].filter((start) => start < offset);
}

/**
 * The inline places of a boundary, best first, or none when no inline marker fits: the offset itself,
 * or, for a start at the beginning of a line's content, the end of the previous text line. An `<img>`
 * alone on its line also takes a start on that line, and an end on the line after it.
 */
function inlinePlaces(
  source: string,
  scan: RawScan,
  offset: number,
  side: "start" | "end",
  blockLines: ReadonlySet<number>,
): MarkerPlace[] {
  const index = lineOf(scan, offset);
  const line = scan.lines[index]!;
  // Text lines only (a paragraph, a list, quote or admonition line, a heading, a table row): code,
  // fences and HTML take no marker.
  if (line.kind !== "para" && line.kind !== "atx" && line.kind !== "table") return [];
  const image = imgAlone(source, line);
  const here: MarkerPlace = { kind: "inline", offset };
  if (side === "end") {
    if (!image || offset !== image.to) return [here];
    return [here, { kind: "inline", offset: line.end, lead: lineEnding(source) + image.indent }];
  }
  // The content of an ATX heading is inline: a start at its first character stays after the `#` marks.
  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-046
  if (line.kind === "atx" && offset === line.start + line.textFrom) return [here];
  if (!LINE_LEAD.test(source.slice(line.start, offset))) {
    return [here, ...gluedAddressStarts(source, line, offset).flatMap((start) => inlinePlaces(source, scan, start, side, blockLines))];
  }
  const beside = image && offset === image.from ? [here] : [];
  // A start at the first character of a footnote definition is first tried there, as in a heading.
  const first = offset === line.start + line.textFrom
    && line.chain.some((part) => part.node.kind === "footnote" && part.node.firstLine === index) ? [here] : [];
  // The soft line break, the item marker or the cell border before the start joins the range.
  let previous = previousText(scan, index);
  // A body row of a table without outer pipes: after the header row, never after the delimiter row.
  const table = scan.nodes.find((node) => node.kind === "table" && node.firstLine + 1 === previous);
  if (table && line.kind === "table") previous = table.firstLine;
  if (previous < 0) return beside;
  const places: MarkerPlace[] = [];
  const closed = scan.nodes.find((node) => node.closeLine === previous);
  // A comment marker is never written on a line of a thread block (its closing `-->` included): the
  // block would then share its line with the marker. Without an inline place, the start goes on a
  // line of its own before the block.
  if (blockLines.has(previous)) return [...first, ...beside];
  if (closed) {
    // After a fence close (an item after an item that ends in a fence): an indented line of its own.
    const indent = /^[ \t]*/u.exec(source.slice(scan.lines[previous]!.start, scan.lines[previous]!.end))![0];
    places.push({ kind: "inline", offset: scan.lines[previous]!.end, lead: lineEnding(source) + indent });
  } else {
    places.push({ kind: "inline", offset: textEnd(source, scan, previous) });
  }
  // An untitled admonition, an option line or an alert title: the end of the text line before the
  // container (a generated title is not highlighted).
  let opening = closed ? undefined : openingAt(scan, previous);
  while (opening) {
    const before = previousText(scan, opening.firstLine);
    if (before < 0) break;
    opening = openingAt(scan, before);
    if (!opening && !scan.nodes.some((node) => node.closeLine === before) && !blockLines.has(before)) {
      places.push({ kind: "inline", offset: textEnd(source, scan, before) });
    }
  }
  return [...first, ...places, ...beside];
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

/** The marker places to try, from the narrowest range to the widest. */
function attempts(first: Boundary, last: Boundary): Attempt[] {
  const startBlocks: MarkerPlace[] = [false, true].map((spaced) => ({ kind: "block", line: first.block.line, spaced }));
  const endBlocks: MarkerPlace[] = [false, true].map((spaced) => ({ kind: "block", line: last.block.endLine, spaced }));
  const start = first.inline[0];
  const end = last.inline[0];
  const list: Attempt[] = [];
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
    .replace(/>\s+</gu, "><")
    .replace(/\n{2,}/gu, "\n")
    .trim();
}

let plainReader: MarkdownIt | undefined;

/**
 * The last pages the check rendered, by their exact text and the context they were rendered with (the
 * source path and the MyST extensions): the page of the text a check wrote is the page it renders as
 * "before" when the next comment is saved on that text, so a save after a save renders the document
 * once. The render is a function of that text and context, so a held page is the page a new render
 * would give; nothing of the check is skipped.
 */
const HELD_PAGES = 2;
const heldPages = new Map<string, string>();

/** The key of a held page: the context's source path and sorted extensions, then the text. */
function pageKey(text: string, context: MystRenderContext | undefined): string {
  if (!context) return `:${text}`;
  const extensions = context.enabledMystExtensions ? [...context.enabledMystExtensions].sort().join(",") : "";
  return `${context.sourcePath ?? ""}\u0000${extensions}\u0000${text}`;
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
 * directive, which such a reader shows as a code block (a known limit).
 */
function plainPage(source: string, escaped?: string): string {
  plainReader ??= new MarkdownIt({ html: true });
  let html = plainReader.render(source).replace(MARKERS, "");
  if (escaped) html = html.split(`&lt;!-- COMMENT:${escaped}:start --&gt;`).join("").split(`&lt;!-- COMMENT:${escaped}:end --&gt;`).join("");
  return html.replace(/>\s+</gu, "><").replace(/\n{2,}/gu, "\n").trim();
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
  const blockLines = new Set<number>();
  for (const { block } of threads) {
    for (let line = lineOf(scan, block.start); line <= lineOf(scan, block.end - 1); line += 1) blockLines.add(line);
  }
  const boundary = (block: TopBlock, offset: number | undefined, side: "start" | "end"): Boundary => ({
    block,
    inline: offset === undefined || wholeBlock(block.type) ? [] : inlinePlaces(source, scan, offset, side, blockLines),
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
  const list = attempts(boundary(startBlock, startOffset, "start"), boundary(endBlock, endOffset, "end"));
  for (const attempt of list.sort((one, other) => farther(one) - farther(other))) {
    const created = planCreate(source, seen, { ...attempt, after: endBlock.endLine }, thread);
    const edits = thread.markersOnly ? created.slice(0, 2) : created;
    const after = applyTextEdits(source, edits);
    // The plain reader first: it is the cheapest check.
    const inDirective = (place: MarkerPlace): boolean => place.kind === "inline" && inBacktickDirective(scan, place.offset);
    // In a backtick-fenced directive a plain reader shows an inline marker: such an end takes none
    // there, and widens.
    if (left.some((side) => inDirective(attempt[side]))) continue;
    const fenced = [attempt.start, attempt.end].some(inDirective);
    plainBefore ??= plainPage(source);
    if (plainPage(after, fenced ? thread.id : undefined) !== plainBefore) continue;
    const read = await readThreadSource(after);
    const made = read.threads.find((found) => found.id === thread.id);
    if (!made || made.reason || read.threads.length !== threads.length + (thread.markersOnly ? 0 : 1)) continue;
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
    // A picture target is drawn between the two marker elements of the page: both must be there,
    // also those on lines of their own.
    const dropped = thread.target?.kind === "image" || thread.markersOnly ? missing("start") || missing("end")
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
