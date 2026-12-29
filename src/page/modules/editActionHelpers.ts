/**
 * The text helpers the palette's edit actions share: the lines a selection touches, line prefix
 * rewrites, and block insertion after the paragraph of the selection.
 */

import { lineOf, RAW_DIRECTIVES, type RawNode, type RawScan, scanSource } from "../../core/mapping/rawCopyScan";
import { diagramKindOfDirective } from "../../core/render/diagramKinds";
import { htmlBlockEnd, isLoneTagLine, opensHtmlBlock } from "../../core/syntax/blockQuoteRange";
import { amsMathEnd, closesDollarMath, DOLLAR_MATH_OPEN } from "../../core/syntax/markdownSyntax";
import type { EditActionContext } from "./editActions";
import type { TextEdit } from "./textEditing";

/** True for a whitespace character. */
export const isSpace = (char: string): boolean => /\s/u.test(char);

/** True for a letter, digit or underscore (any script). */
export const isWordChar = (char: string): boolean => /[\p{L}\p{N}_]/u.test(char);

/** The lines a selection touches (a selection ending at a line start excludes that line). */
export function touchedLines(ctx: EditActionContext) {
  const { value, selectionStart, selectionEnd } = ctx;
  const firstStart = value.lastIndexOf("\n", selectionStart - 1) + 1;
  const probe =
    selectionEnd > selectionStart && value.charAt(selectionEnd - 1) === "\n"
      ? selectionEnd - 1
      : selectionEnd;
  const lastBreak = value.indexOf("\n", probe);
  const lastEnd = lastBreak === -1 ? value.length : lastBreak;
  return { firstStart, lastEnd, lines: value.slice(firstStart, lastEnd).split("\n") };
}

// @implements_req SwRS-MDOKFSTUDIO-EDIT-080
/** True when the selection lies inside the text, start before end. */
export function validSelection(ctx: EditActionContext): boolean {
  return (
    ctx.selectionStart >= 0 &&
    ctx.selectionEnd <= ctx.value.length &&
    ctx.selectionStart <= ctx.selectionEnd
  );
}

/**
 * Rewrites the start of every touched line: `rewrite` says how many leading characters to drop
 * and what to put instead. The selection follows the text; a caret at the start of a line ends
 * up after the new prefix, a selection start at column 0 stays in front of it.
 */
export function editLinePrefixes(
  ctx: EditActionContext,
  rewrite: (line: string, count: number) => { remove: number; add: string },
): TextEdit | undefined {
  if (!validSelection(ctx)) return undefined;
  const { firstStart, lastEnd, lines } = touchedLines(ctx);
  const changes = lines.map((line) => rewrite(line, lines.length));
  if (changes.every((change) => change.remove === 0 && change.add === "")) return undefined;
  const oldOffsets: number[] = [];
  const newOffsets: number[] = [];
  let oldAt = firstStart;
  let newAt = firstStart;
  const out = lines.map((line, index) => {
    oldOffsets.push(oldAt);
    newOffsets.push(newAt);
    const text = changes[index].add + line.slice(changes[index].remove);
    oldAt += line.length + 1;
    newAt += text.length + 1;
    return text;
  });
  const text = out.join("\n");
  const growth = text.length - (lastEnd - firstStart);
  const collapsed = ctx.selectionStart === ctx.selectionEnd;
  const map = (position: number, isStart: boolean): number => {
    if (position > lastEnd) return position + growth;
    let index = lines.length - 1;
    while (index > 0 && oldOffsets[index] > position) index -= 1;
    const column = position - oldOffsets[index];
    const { remove, add } = changes[index];
    if (column <= remove) {
      return newOffsets[index] + (isStart && !collapsed && column === 0 ? 0 : add.length);
    }
    return newOffsets[index] + column - remove + add.length;
  };
  return {
    start: firstStart,
    end: lastEnd,
    text,
    selectionStart: map(ctx.selectionStart, true),
    selectionEnd: map(ctx.selectionEnd, false),
  };
}

/** Lines MyST reads as a target, a comment or a block break, and the line scan as paragraph lines. */
const NOT_PARAGRAPH = /^[ \t]*(?:\([^()]*\)=[ \t]*$|%|\+{3,})/u;
const REFERENCE_DEFINITION = /^ {0,3}\[[^\]]+\]:/u;
const DEFINITION_MARKER = /^ {0,3}[:~][ \t]+\S/u;
const DEFINITION_INDENT = /^(?: {2}|\t)/u;

const lineText = (scan: RawScan, row: number): string => scan.source.slice(scan.lines[row]!.start, scan.lines[row]!.end);

/** The last line of the math block that `row` opens; `open` says a paragraph is open before it. */
function mathBlockEnd(scan: RawScan, row: number, open: boolean): number | undefined {
  const first = lineText(scan, row);
  const amsEnd = amsMathEnd(scan.source, scan.lines[row]!.start, first);
  if (amsEnd !== -1) return lineOf(scan, amsEnd);
  if (open || !DOLLAR_MATH_OPEN.test(first)) return undefined;
  if (closesDollarMath(first, true)) return row;
  for (let at = row + 1; at < scan.lines.length && lineText(scan, at).trim() !== ""; at += 1) {
    if (closesDollarMath(lineText(scan, at))) return at;
  }
  return undefined;
}

/**
 * The lines the line scan may read as paragraph lines and the renderer gives to another block:
 * HTML blocks, math blocks, targets, comments and block breaks.
 */
function otherBlockLines(scan: RawScan): Set<number> {
  const found = new Set<number>();
  let open = false;
  let html: RegExp | "blank" | undefined;
  let htmlRow = 0;
  for (let row = 0; row < scan.lines.length; row += 1) {
    const { kind } = scan.lines[row]!;
    const text = lineText(scan, row);
    // A fence line ends an HTML block only when it closes a directive that holds the block.
    const closes = kind === "fence" && scan.nodes.some((node) => node.closeLine === row && node.firstLine < htmlRow);
    if (html !== undefined && !closes && !(html === "blank" && kind === "blank")) {
      found.add(row);
      if (html !== "blank" && html.test(text)) html = undefined;
      continue;
    }
    html = undefined;
    if (kind !== "para" && kind !== "html") {
      open = false;
      continue;
    }
    // A tag alone on its line opens a block only where no paragraph is open.
    if (opensHtmlBlock(text) && !(open && isLoneTagLine(text))) {
      found.add(row);
      html = htmlBlockEnd(text, true);
      htmlRow = row;
      open = false;
      continue;
    }
    const mathEnd = mathBlockEnd(scan, row, open);
    if (mathEnd !== undefined || NOT_PARAGRAPH.test(text)) {
      const last = mathEnd ?? row;
      for (; row < last; row += 1) found.add(row);
      found.add(row);
      open = false;
      continue;
    }
    open = kind === "para" && (open || !REFERENCE_DEFINITION.test(text));
  }
  return found;
}

/**
 * True when the paragraph on the lines `first` to `last` belongs to a definition list: its term, a
 * definition or an indented paragraph of one. The line scan knows only a definition with no blank
 * line before its `:`; MyST takes one blank line there, and `~` as the marker.
 */
function inDefinitionList(scan: RawScan, first: number, last: number): boolean {
  const kind = (row: number): string | undefined => scan.lines[row]?.kind;
  const marker = (row: number): boolean => kind(row) === "para" && DEFINITION_MARKER.test(lineText(scan, row));
  const scanned = (row: number): boolean =>
    scan.nodes.some((node) => node.kind === "def" && node.termLine! <= row && row <= node.lastLine);
  if (scanned(first)) return true;
  // A term is one line.
  if (first === last && marker(kind(last + 1) === "blank" ? last + 2 : last + 1)) return true;
  if (first < last && marker(first + 1)) return true;
  if (marker(first) && kind(kind(first - 1) === "blank" ? first - 2 : first - 1) === "para") return true;
  if (!DEFINITION_INDENT.test(lineText(scan, first))) return false;
  for (let row = first - 1; row >= 0; row -= 1) {
    if (marker(row)) return true;
    if (kind(row) !== "blank" && !DEFINITION_INDENT.test(lineText(scan, row))) {
      const opening = scan.lines.findIndex((other) => other.para !== -1 && other.para === scan.lines[row]!.para);
      return marker(opening) || scanned(row);
    }
  }
  return false;
}

/** True for a directive whose body is Markdown: a paragraph in it is a paragraph. */
function isMarkdownContainer(scan: RawScan, node: RawNode): boolean {
  if (node.kind !== "fence") return false;
  const opener = scan.lines[node.firstLine]!;
  const name = /\{([^}\s]+)\}/u.exec(scan.source.slice(opener.start, opener.end))?.[1];
  return name === undefined || (!RAW_DIRECTIVES.has(name) && diagramKindOfDirective(name) === undefined);
}

/**
 * True when the line scan starts a definition on `row` and the renderer reads a line of the
 * paragraph above: a term is one line, so a paragraph of two lines or more defines nothing. The
 * reference definitions above a term are not part of its paragraph.
 */
function definesNothing(scan: RawScan, other: Set<number>, row: number): boolean {
  const term = scan.nodes.find((node) => node.kind === "def" && node.firstLine === row)?.termLine;
  if (term === undefined) return false;
  for (let at = term - 1; !other.has(at) && scan.lines[at]?.para === scan.lines[term]!.para; at -= 1) {
    if (!REFERENCE_DEFINITION.test(lineText(scan, at))) return true;
  }
  return false;
}

// @implements_req SwRS-MDOKFSTUDIO-EDIT-094
// @implements_req SwRS-MDOKFSTUDIO-TABLE-015
/**
 * Where a sample block goes: after the last line of the paragraph (or heading) that the end of the
 * selection is in, so the paragraph stays whole. Before its first character, on any other line, and
 * in a list item, a quote, a definition list or code, that is the end of the selection itself.
 */
function sampleOffset({ value, selectionStart, selectionEnd: at }: EditActionContext): number {
  const scan = scanSource(value);
  const index = lineOf(scan, selectionStart < at && value.charAt(at - 1) === "\n" ? at - 1 : at);
  const line = scan.lines[index]!;
  if (line.kind !== "para" && line.kind !== "atx" && line.kind !== "underline") return at;
  // A lazy line lacks the markers of its quote or item: the first line of the paragraph has them.
  const opening = line.para === -1 ? line : scan.lines.find((row) => row.para === line.para)!;
  if (!opening.chain.every(({ node }) => isMarkdownContainer(scan, node))) return at;
  const other = otherBlockLines(scan);
  // A `#` line or an underline of an HTML block or a math block is no heading.
  if (other.has(index)) return at;
  let first = index;
  let last = index;
  if (line.kind === "para") {
    const isPara = (row: number): boolean => scan.lines[row]?.kind === "para" && !other.has(row);
    /** True when `row` is a line of the same paragraph as the line above it. */
    const continues = (row: number): boolean => isPara(row - 1) && isPara(row)
      && (scan.lines[row]!.para === scan.lines[row - 1]!.para || definesNothing(scan, other, row));
    while (continues(first)) first -= 1;
    while (continues(last + 1)) last += 1;
    while (first <= last && REFERENCE_DEFINITION.test(lineText(scan, first))) first += 1;
    if (index < first || inDefinitionList(scan, first, last)) return at;
    // A setext heading ends with its underline.
    if (scan.lines[last + 1]?.kind === "underline") last += 1;
  }
  const indent = /^[ \t]*/u.exec(lineText(scan, first))![0].length;
  return at <= scan.lines[first]!.start + indent ? at : scan.lines[last]!.end;
}

/** Inserts `body` at `at` as a block set apart by blank lines; the selection starts `offset` in, `length` long. */
export function insertBlockApart(value: string, at: number, body: string, offset: number, length: number): TextEdit {
  const before = value.slice(0, at);
  const after = value.slice(at);
  const lead = before === "" || before.endsWith("\n\n") ? "" : before.endsWith("\n") ? "\n" : "\n\n";
  const breaks = (/^\n*/u.exec(after) ?? [""])[0].length;
  const trail = after === "" || breaks >= 2 ? "" : breaks === 1 ? "\n" : "\n\n";
  const first = at + lead.length + offset;
  return { start: at, end: at, text: lead + body + trail, selectionStart: first, selectionEnd: first + length };
}

/**
 * Inserts `body` as a block after the paragraph of the selection, which stays untouched; the
 * selection starts `offset` in, `length` long.
 */
export function insertBlockAt(ctx: EditActionContext, body: string, offset: number, length: number): TextEdit {
  return insertBlockApart(ctx.value, sampleOffset(ctx), body, offset, length);
}

/** As `insertBlockAt`; the first occurrence of `select` in the block becomes the selection. */
export function insertBlockAfterSelection(ctx: EditActionContext, body: string, select: string): TextEdit {
  return insertBlockAt(ctx, body, Math.max(0, body.indexOf(select)), select.length);
}
