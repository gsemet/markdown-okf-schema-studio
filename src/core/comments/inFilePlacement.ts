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
import { alignRendered, buildLineTable, entityAt, renderedCharacters, type LineTable } from "../mapping/rawCopyAlignment";
import { regionAt } from "../mapping/rawCopyBalance";
import { definedReferences, imageOrAutolinkEnd, parseInline } from "../mapping/rawCopyInline";
import { RAW_COPY_PLACEHOLDER } from "../mapping/rawCopyKinds";
import { enclosingNodes, RAW_DIRECTIVES, scanSource, type RawNode, type RawScan } from "../mapping/rawCopyScan";
import { diagramKindOfDirective } from "../render/diagramKinds";
import { renderMyst } from "../render/mystRenderer";
import type { CodeTarget } from "./codeTarget";
import type { CommentSelection, SelectionEdge, ThreadComment } from "./inFileFormat";
import { readThreadSource, shownUrls, topLevelBlocks, type TopBlock } from "./inFileSource";
import { lineEnding, planCreate, type MarkerPlace } from "./inFileThreads";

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
  target?: CodeTarget;
}

/** The edits of a new thread, and whether both ends of the selection were found in the source. */
export type PlacedThread = { edits: TextEdit[]; exact: boolean } | { refused: string; exact: boolean };

/** The source offset of the first character of the selection (`start`) or just after its last one. */
function edgeOffset(source: string, table: LineTable, edge: SelectionEdge, side: "start" | "end", furtherImages = true): number | undefined {
  const rendered = renderedCharacters(edge.text);
  if (rendered.length === 0) return undefined;
  const spans = alignRendered(source, table, edge.line, Math.max(edge.line, edge.endLine), rendered, furtherImages);
  if (!spans) return undefined;
  const before = renderedCharacters(edge.text.slice(0, edge.offset)).length;
  return side === "start" ? spans[before]?.start : spans[before - 1]?.end;
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-054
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
      const first = alignRendered(source, table, line, line + span, rendered)?.[0];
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

/** Whether a text can hold a bare web address. */
const WEB_ADDRESS = /https?:\/\/|www\./iu;
/** Where one can start as written; `_` before it can open emphasis, as in `_https://x_`. */
const URL_START = /(?<![\p{L}\p{N}@/.-])(?<![\p{L}\p{N}]_+)(?:https?:\/\/|www\.)/giu;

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
    const link = addresses.get(index) ?? imageOrAutolinkEnd(text, index, page.defines);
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

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-226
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

/** A line that shows nothing: blank, a `%` comment, a link or footnote definition. */
const SHOWS_NOTHING = /^[ \t>]*(?:$|%|\[[^\]]+\]:)/u;
/** A line that is a card's header or footer separator. */
const CARD_SEPARATOR = /^[ \t>]*(?:\^\^\^|\+\+\+)[ \t]*$/u;
/** A `(label)=` target line. */
const TARGET = /^[ \t>]*\(\S+\)=[ \t]*$/u;

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-226
/**
 * Whether `offset` ends an `<img>` block of its own that is the last content of a directive, of a
 * card's header or body, or of an alert. A marker element there is the container's last child and
 * brings back the space under the image: such an end takes no inline marker and widens.
 */
function endsContainerImage(source: string, scan: RawScan, offset: number): boolean {
  const index = lineOf(scan, offset - 1);
  const line = scan.lines[index]!;
  const holder = line.chain[line.chain.length - 1]?.node;
  if (holder?.kind !== "fence" && holder?.kind !== "alert") return false;
  if (imgAlone(source, line)?.to !== offset) return false;
  const text = (at: number): string => source.slice(scan.lines[at]!.start, scan.lines[at]!.end);
  // A block of its own: only more such tags up to a line that is no paragraph text.
  let first = index;
  while (first > 0 && imgAlone(source, scan.lines[first - 1]!)) first -= 1;
  const above = scan.lines[first - 1]?.kind;
  if ((above === "para" || above === "table") && !openingAt(scan, first - 1)
    && ![SHOWS_NOTHING, CARD_SEPARATOR, TARGET].some((pattern) => pattern.test(text(first - 1)))) return false;
  let next = index + 1;
  while (next < scan.lines.length && SHOWS_NOTHING.test(text(next))) next += 1;
  return next === scan.lines.length || next === holder.closeLine
    || !scan.lines[next]!.chain.some((part) => part.node === holder)
    || (/\{(?:grid-item-)?card\}/u.test(text(holder.firstLine)) && CARD_SEPARATOR.test(text(next)));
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
function inlinePlaces(source: string, scan: RawScan, offset: number, side: "start" | "end"): MarkerPlace[] {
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
  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-226
  if (line.kind === "atx" && offset === line.start + line.textFrom) return [here];
  if (!LINE_LEAD.test(source.slice(line.start, offset))) {
    return [here, ...gluedAddressStarts(source, line, offset).flatMap((start) => inlinePlaces(source, scan, start, side))];
  }
  const beside = image && offset === image.from ? [here] : [];
  // The soft line break, the item marker or the cell border before the start joins the range.
  let previous = previousText(scan, index);
  // A body row of a table without outer pipes: after the header row, never after the delimiter row.
  const table = scan.nodes.find((node) => node.kind === "table" && node.firstLine + 1 === previous);
  if (table && line.kind === "table") previous = table.firstLine;
  if (previous < 0) return beside;
  const places: MarkerPlace[] = [];
  const closed = scan.nodes.find((node) => node.closeLine === previous);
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
    if (!opening && !scan.nodes.some((node) => node.closeLine === before)) {
      places.push({ kind: "inline", offset: textEnd(source, scan, before) });
    }
  }
  return [...places, ...beside];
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

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-226
/**
 * The edits that write the new thread on the selected passage of `source`. The planner refuses
 * when no placement keeps the rendered page, or when the lines of the selection hold no block.
 */
export async function planNewThread(
  source: string,
  selection: CommentSelection | SourceRange,
  thread: NewThread,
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
  const boundary = (block: TopBlock, offset: number | undefined, side: "start" | "end"): Boundary => ({
    block,
    inline: offset === undefined || wholeBlock(block.type) || (side === "end" && endsContainerImage(source, scan, offset))
      ? [] : inlinePlaces(source, scan, offset, side),
  });
  let before: string | undefined;
  let plainBefore: string | undefined;
  for (const attempt of attempts(boundary(startBlock, startOffset, "start"), boundary(endBlock, endOffset, "end"))) {
    const edits = planCreate(source, seen, { ...attempt, after: endBlock.endLine }, thread);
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
    if (!made || made.reason || read.threads.length !== threads.length + 1) continue;
    before ??= comparable((await renderMyst(source)).html);
    const { html } = await renderMyst(after);
    const dropped = shown.some((side) => attempt[side].kind === "inline" && !html.includes(`data-okf-comment-${side}="${thread.id}"`));
    // A start right after an image that is a paragraph of its own keeps the page only as a block of
    // its own (the renderer's image rules). In a backtick-fenced directive it takes none either.
    const { start } = attempt;
    const framed = start.kind === "inline" && start.lead === undefined && inDirective(start)
      && endsImageLine(source, scan, start.offset, page!)
      && new RegExp(`<div[^>]*\\sdata-okf-comment-start="${thread.id}"`, "u").test(html);
    if (!dropped && !framed && comparable(html) === before) return { edits, exact };
  }
  return { refused: CANNOT_PLACE_COMMENT, exact };
}
