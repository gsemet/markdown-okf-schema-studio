/**
 * The catalogue of the places a start marker goes (CR-653). A line never starts with the start marker
 * followed by text: `<!--` at the start of a line opens a CommonMark HTML block that would swallow the
 * line's Markdown. So the marker goes:
 * - R0 inline right before a word that does not open a line;
 * - R1 inline right after a sign that keeps its content inline: the `#` marks of a heading, a table
 *   cell's pipe (outer pipes are added to every row of a table that has none), the box of a task item,
 *   the name of a container opening line before its title;
 * - R2 alone on the line just above the word's line, inside the same block, with the same prefix or
 *   indentation (a paragraph, a quote, an alert or admonition body, a later paragraph of a list item);
 * - R3 alone after the mark of a list item or a footnote, the text moving to the next line, indented to
 *   the content;
 * - R4 around a whole block, for a block that takes no inline marker;
 * - the exception: the end of the previous line, when the word continues the paragraph of that line.
 * Pure module: it reads the source and its line scan, and returns places; the planner checks them.
 */

import type { TextEdit } from "../edits/textEdit";
import { imageOrAutolinkEnd } from "../mapping/rawCopyInline";
import { lineOf, type LineInfo, type RawNode, type RawScan } from "../mapping/rawCopyScan";
import { findThreadComments, lineEnding, type MarkerPlace } from "./inFileThreads";
import { titleOffset } from "./inFileStart";
import { outermostComments } from "./overlappingComments";
import { trimBlankEnd } from "./trimEnds";

/**
 * Only indentation and block markers before the offset: a comment there starts an HTML block. The
 * `#` marks of an ATX heading are listed for a start in a line's lead, but a start at the first
 * character of a heading's text stays after them (the heading content is inline).
 */
export const LINE_LEAD = /^[ \t]*(?:(?:>|[-+*](?=[ \t])|\d{1,9}[.)](?=[ \t])|#{1,6}(?=[ \t])|:(?=[ \t])|\[[ xX]\](?=[ \t])|\[\^[^\]\s]+\]:)[ \t]*)*$/u;

/** What may stay of a line once its thread comments are cut out for it to be a line of markers: a prefix, a list or footnote mark. */
const MARK_ONLY = /^[ \t>]*(?:(?:[-+*]|\d{1,9}[.)]|\[\^[^\]\s]+\]:)[ \t]*)?$/u;

/** A list mark, then the box of a task item, at the end of a line's lead. */
const TASK_LEAD = /(?:^|[ \t>])(?:[-+*]|\d{1,9}[.)])[ \t]+\[[ xX]\][ \t]*$/u;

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
 * The span of the `<img>` tag that is all the content of its line, and the prefix a following line
 * needs to stay in the same quote or list item.
 */
export function imgAlone(source: string, line: { start: number; end: number }): { from: number; to: number; indent: string } | undefined {
  const text = source.slice(line.start, line.end);
  const at = text.search(/<img(?=[\s/>])/iu);
  if (at < 0 || !LINE_LEAD.test(text.slice(0, at))) return undefined;
  const to = imageOrAutolinkEnd(text, at);
  if (to < 0 || text.slice(to).trim() !== "") return undefined;
  return { from: line.start + at, to: line.start + to, indent: text.slice(0, at).replace(/[^ \t>]/gu, " ") };
}

/** The fence, code block or alert whose opening lines (fence line, option lines, alert title) hold `line`. */
function openingAt(scan: RawScan, line: number): RawNode | undefined {
  return scan.nodes.find((node) => (node.kind === "fence" || node.kind === "code" || node.kind === "alert")
    && node.firstLine <= line && line < node.firstLine + node.openLines);
}

/**
 * The 0-based lines that hold only thread comments (a marker alone, or a line of a thread block) and
 * white space: they are no text of the paragraph around them.
 */
export function markerLines(source: string, scan: RawScan): Set<number> {
  // A comment held by an earlier one touches no other line and cuts nothing more out of one.
  const comments = outermostComments(findThreadComments(source));
  const touched = new Set<number>();
  for (const comment of comments) {
    for (let index = lineOf(scan, comment.start); index <= lineOf(scan, Math.max(comment.start, comment.end - 1)); index += 1) touched.add(index);
  }
  const found = new Set<number>();
  for (const index of touched) {
    const line = scan.lines[index]!;
    let text = "";
    let at = line.start;
    for (const comment of comments) {
      if (comment.end <= line.start || comment.start >= line.end) continue;
      text += source.slice(at, Math.max(at, comment.start));
      at = Math.max(at, Math.min(comment.end, line.end));
    }
    text += source.slice(at, line.end);
    if (MARK_ONLY.test(text)) found.add(index);
  }
  return found;
}

/** The prefix a line that continues a block needs: the lead with every mark replaced by a space (a footnote's mark by four). */
function continuationPrefix(lead: string): string {
  return lead.replace(/\[\^[^\]\s]+\]:[ \t]*/gu, "    ").replace(/[^ \t>]/gu, " ");
}

/** The edits that give every row of a table its outer pipes, but the leading pipe of `skip` (a row that gets one in its marker place). */
function tablePipes(source: string, scan: RawScan, table: RawNode, skip: number): TextEdit[] {
  const edits: TextEdit[] = [];
  for (let row = table.firstLine; row <= table.lastLine; row += 1) {
    const line = scan.lines[row]!;
    const from = line.start + line.textFrom;
    const text = source.slice(from, line.end);
    const lead = /^[ \t]*/u.exec(text)![0].length;
    const trimmed = trimBlankEnd(text);
    if (row !== skip && text[lead] !== "|") edits.push({ start: from + lead, end: from + lead, text: "| " });
    if (!(trimmed.endsWith("|") && !trimmed.endsWith("\\|"))) edits.push({ start: from + trimmed.length, end: from + trimmed.length, text: " |" });
  }
  return edits;
}

/** The marker place for a start in the opening line of a container, in or before its title. */
function titleStart(source: string, scan: RawScan, index: number, offset: number): MarkerPlace[] {
  const line = scan.lines[index]!;
  const node = line.chain[line.chain.length - 1]?.node;
  const title = node?.kind === "fence" && index === node.firstLine ? titleOffset(source, line) : undefined;
  return title !== undefined && offset >= title ? [{ kind: "inline", offset, word: offset }] : [];
}

/** The same places without the intended word: a start that falls back before the word takes in more. */
const widened = (places: MarkerPlace[]): MarkerPlace[] => places.map((place) => place.kind === "inline" ? { ...place, word: undefined } : place);

/**
 * The inline places of a start boundary, best first, or none when no inline marker fits: the
 * catalogue's place for the word at `offset` (see the header), then the places that take in more.
 */
export function startPlaces(
  source: string,
  scan: RawScan,
  offset: number,
  blockLines: ReadonlySet<number>,
  lines: ReadonlySet<number>,
): MarkerPlace[] {
  const index = lineOf(scan, offset);
  const line = scan.lines[index]!;
  if (line.kind === "fence") return titleStart(source, scan, index, offset);
  // Text lines only (a paragraph, a list, quote or admonition line, a heading, a table row): code,
  // fences and HTML take no marker.
  if (line.kind !== "para" && line.kind !== "atx" && line.kind !== "table") return [];
  const image = imgAlone(source, line);
  const here: MarkerPlace = { kind: "inline", offset, word: offset };
  const beside = image && offset === image.from ? [here] : [];
  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-046
  // R1: the content of an ATX heading is inline, a start at its first character stays after the `#` marks.
  if (line.kind === "atx" && offset === line.start + line.textFrom) return [here];
  const lead = source.slice(line.start, offset);
  // R0: the word does not open its line.
  if (!LINE_LEAD.test(lead)) {
    return [here, ...widened(gluedAddressStarts(source, line, offset).flatMap((start) => startPlaces(source, scan, start, blockLines, lines)))];
  }
  // R1: a task item after its box, behind two spaces: after the box and one space, a line that opens with a
  // comment is an HTML block to markdown-it-py (MyST-Parser, Sphinx), the item loses its checkbox.
  // The space is always added, so deleting the thread (which takes it back) gives every spacing back.
  if (TASK_LEAD.test(lead)) return [{ ...here, lead: " " }, ...beside];
  if (line.kind === "table") {
    const table = scan.nodes.find((node) => node.kind === "table" && node.firstLine <= index && index <= node.lastLine);
    if (!table) return beside;
    // R1: the first cell of a row without its outer pipe: Studio adds the pipes of the whole table.
    return [{ kind: "inline", offset, lead: "| ", word: offset, extra: tablePipes(source, scan, table, index) }, ...beside];
  }
  const eol = lineEnding(source);
  const previous = index - 1;
  const before = previous >= 0 ? scan.lines[previous]! : undefined;
  const continues = before !== undefined && before.kind === "para" && before.para === line.para
    && !lines.has(previous) && !blockLines.has(previous) && openingAt(scan, previous) === undefined;
  // The exception: a continuation line of the paragraph above takes the marker at the end of that line.
  if (continues) return [{ kind: "inline", offset: textEnd(source, scan, previous), word: offset }, ...beside];
  // R2 and R3: the marker alone, the word under it with the prefix of its line (a list mark or a
  // footnote's becomes the indentation of the content).
  const prefix = continuationPrefix(lead);
  return [{ kind: "inline", offset, tail: eol + prefix, word: offset }, ...beside];
}

/**
 * The places that write the start and the end of a whole container: the start alone on its line
 * before it, the end alone on its line after it, each with the prefix of its own line.
 */
export function containerPlaces(source: string, scan: RawScan, container: RawNode): Array<{ start: MarkerPlace; end: MarkerPlace }> {
  const closing = container.closeLine ?? container.lastLine;
  const prefixOf = (index: number): string => {
    const line = scan.lines[index]!;
    return source.slice(line.start, line.start + line.textFrom);
  };
  return [false, true].map((spaced) => ({
    start: { kind: "block", line: container.firstLine, spaced, prefix: prefixOf(container.firstLine) },
    end: { kind: "block", line: closing, spaced, prefix: prefixOf(closing) },
  }));
}

/** The title container whose title holds `offset`, when the offset is in its title text. */
export function titleContainer(source: string, scan: RawScan, offset: number): { node: RawNode; line: LineInfo } | undefined {
  const line = scan.lines[lineOf(scan, offset)]!;
  const index = lineOf(scan, offset);
  const node = line.kind === "fence" ? line.chain[line.chain.length - 1]?.node : undefined;
  if (node?.kind !== "fence" || index !== node.firstLine) return undefined;
  const title = titleOffset(source, line);
  return title !== undefined && offset >= title ? { node, line } : undefined;
}
