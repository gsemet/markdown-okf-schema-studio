/**
 * The text helpers the palette's edit actions share: the lines a selection touches, line prefix
 * rewrites, and block insertion after the block of the selection.
 */

import type { RawScan } from "../../core/mapping/rawCopyScan";
import type { EditActionContext } from "./editActions";
import { blockAround, inCode, type LineRange, lineText, scanBlocks } from "./sampleBlocks";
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

/**
 * True when the line scan starts a definition on `row` and the renderer reads a line of the
 * paragraph above: a term is one line, so a paragraph of two lines or more defines nothing. The
 * reference definitions above a term are not part of its paragraph.
 */
function definesNothing(scan: RawScan, other: ReadonlySet<number>, definitions: ReadonlySet<number>, row: number): boolean {
  const term = scan.nodes.find((node) => node.kind === "def" && node.firstLine === row)?.termLine;
  if (term === undefined) return false;
  for (let at = term - 1; !other.has(at) && scan.lines[at]?.para === scan.lines[term]!.para; at -= 1) {
    if (!definitions.has(at)) return true;
  }
  return false;
}

/** The lines of the paragraph, or the heading, that the line `index` belongs to. */
function paragraphAt(
  scan: RawScan, other: ReadonlySet<number>, definitions: ReadonlySet<number>, index: number,
): LineRange | undefined {
  const { kind } = scan.lines[index]!;
  // A `#` line or an underline of an HTML block or a math block is no heading.
  if ((kind !== "para" && kind !== "atx" && kind !== "underline") || other.has(index)) return undefined;
  if (kind !== "para") return { first: index, last: index };
  const isPara = (row: number): boolean => scan.lines[row]?.kind === "para" && !other.has(row) && !inCode(scan, row);
  /** True when `row` is a line of the same paragraph as the line above it. */
  const continues = (row: number): boolean => isPara(row - 1) && isPara(row)
    && (scan.lines[row]!.para === scan.lines[row - 1]!.para || definesNothing(scan, other, definitions, row));
  let first = index;
  let last = index;
  while (continues(first)) first -= 1;
  while (continues(last + 1)) last += 1;
  while (first <= last && definitions.has(first)) first += 1;
  if (index < first) return undefined;
  // A setext heading ends with its underline.
  return { first, last: scan.lines[last + 1]?.kind === "underline" ? last + 1 : last };
}

// @implements_req SwRS-MDOKFSTUDIO-EDIT-094
// @implements_req SwRS-MDOKFSTUDIO-TABLE-015
/**
 * Where a sample block goes: after the last line of the outermost block that the end of the
 * selection is in, so that block stays whole; else after its paragraph or heading. A `(label)=` line
 * is one with the block it labels. Before the first character of the block, or on another blank line,
 * that is the end of the selection itself.
 */
function sampleOffset({ value, selectionStart, selectionEnd: at }: EditActionContext): number {
  // A selection that ends at a line start ends on the line before.
  const probe = selectionStart < at && value.charAt(at - 1) === "\n" ? at - 1 : at;
  const line = value.slice(0, probe).split("\n").length - 1;
  const { scan, other, definitions, index, block, labelled } = blockAround(value, line);
  const found = labelled(block ?? paragraphAt(scan, other, definitions, index));
  if (!found) return at;
  const { start } = scan.lines[found.first]!;
  const indent = /^[ \t]*/u.exec(lineText(scan, found.first))![0].length;
  if (at > start + indent) return scan.lines[found.last]!.end;
  // The indent of a list or of indented code is part of it: the sample goes above its line.
  return block ? Math.min(at, start) : at;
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

/** A fence line of a sample or of a directive: its run of `` ` ``, `~` or `:`. */
const FENCE_RUN = /^[ \t]*(`{3,}|~{3,}|:{3,})/u;

// @implements_req SwRS-MDOKFSTUDIO-EDIT-094
// @implements_req SwRS-MDOKFSTUDIO-TABLE-017
/**
 * `edit`, which writes fenced blocks, with the directives around it lengthened so that their fences
 * stay longer than every fence of the same character inside them: innermost first, in the same edit.
 */
export function withLongerFences(value: string, edit: TextEdit): TextEdit {
  const longest = new Map<string, number>();
  const measure = (line: string): void => {
    const run = FENCE_RUN.exec(line)?.[1];
    if (run) longest.set(run[0]!, Math.max(longest.get(run[0]!) ?? 0, run.length));
  };
  edit.text.split("\n").forEach(measure);
  if (longest.size === 0) return edit;
  const { scan } = scanBlocks(value);
  const around = scan.nodes.filter((node) => node.kind === "fence" && node.closeLine !== undefined
    && scan.lines[node.firstLine]!.end <= edit.start && edit.end <= scan.lines[node.closeLine]!.start);
  /** The runs to lengthen: their offset in `value`, their length and the characters to add. */
  const runs: Array<{ at: number; add: string }> = [];
  for (const node of around.sort((one, two) => two.depth - one.depth)) {
    const char = node.fenceChar;
    const inside = longest.get(char);
    if (inside === undefined) continue;
    if (node.fenceLength > inside) {
      longest.set(char, node.fenceLength);
      continue;
    }
    const segmentOf = (row: number) => scan.lines[row]!.chain.find((segment) => segment.node === node);
    for (let row = node.firstLine + 1; row < node.closeLine!; row += 1) {
      measure(lineText(scan, row).slice(segmentOf(row)?.to ?? 0));
    }
    const length = longest.get(char)! + 1;
    longest.set(char, length);
    for (const row of [node.firstLine, node.closeLine!]) {
      const at = value.indexOf(char, scan.lines[row]!.start + segmentOf(row)!.from);
      runs.push({ at, add: char.repeat(length - node.fenceLength) });
    }
  }
  if (runs.length === 0) return edit;
  runs.sort((one, two) => one.at - two.at);
  const start = Math.min(edit.start, runs[0]!.at);
  const end = Math.max(edit.end, runs.at(-1)!.at);
  let text = "";
  let from = start;
  let shift = 0;
  let written = false;
  for (const { at, add } of [...runs, { at: end, add: "" }]) {
    if (!written && at >= edit.end) {
      text += value.slice(from, edit.start) + edit.text;
      from = edit.end;
      written = true;
    }
    text += value.slice(from, at) + add;
    from = at;
    if (at < edit.start) shift += add.length;
  }
  return { start, end, text, selectionStart: edit.selectionStart + shift, selectionEnd: edit.selectionEnd + shift };
}

/**
 * Inserts `body` as a block after the block of the selection, which stays untouched; the
 * selection starts `offset` in, `length` long.
 */
export function insertBlockAt(ctx: EditActionContext, body: string, offset: number, length: number): TextEdit {
  return withLongerFences(ctx.value, insertBlockApart(ctx.value, sampleOffset(ctx), body, offset, length));
}

/** As `insertBlockAt`; the first occurrence of `select` in the block becomes the selection. */
export function insertBlockAfterSelection(ctx: EditActionContext, body: string, select: string): TextEdit {
  return insertBlockAt(ctx, body, Math.max(0, body.indexOf(select)), select.length);
}
