/**
 * Where the markers of a new thread go. The rule they all serve: the rendered page of the document
 * with the markers and the thread block is the page without them, except for the hidden elements of
 * the markers. A boundary takes an inline marker at its source offset; where it cannot, the range
 * widens to the whole top-level block that holds that boundary. Every placement is checked by
 * reading and rendering the result before it is returned.
 */

import { applyTextEdits, sourceLines, type TextEdit } from "../edits/textEdit";
import { alignRendered, buildLineTable, renderedCharacters, type LineTable } from "../mapping/rawCopyAlignment";
import { scanSource, type RawScan } from "../mapping/rawCopyScan";
import { renderMyst } from "../render/mystRenderer";
import type { CommentSelection, SelectionEdge, ThreadComment } from "./inFileFormat";
import { readThreadSource, topLevelBlocks, type TopBlock } from "./inFileSource";
import { planCreate, type MarkerPlace } from "./inFileThreads";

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
}

/** The edits of a new thread, and whether both ends of the selection were found in the source. */
export type PlacedThread = { edits: TextEdit[]; exact: boolean } | { refused: string; exact: boolean };

/** The source offset of the first character of the selection (`start`) or just after its last one. */
function edgeOffset(source: string, table: LineTable, edge: SelectionEdge, side: "start" | "end"): number | undefined {
  const rendered = renderedCharacters(edge.text);
  if (rendered.length === 0) return undefined;
  const spans = alignRendered(source, table, edge.line, Math.max(edge.line, edge.endLine), rendered);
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

/** Only indentation and block markers before the offset: a comment there starts an HTML block. */
const LINE_LEAD = /^[ \t]*(?:(?:>|[-+*](?=[ \t])|\d{1,9}[.)](?=[ \t])|#{1,6}(?=[ \t])|:(?=[ \t])|\[[ xX]\](?=[ \t])|\[\^[^\]\s]+\]:)[ \t]*)*$/u;

/** Where the inline marker of a boundary goes, or `undefined` when no inline marker fits. */
function inlineOffset(source: string, scan: RawScan, offset: number, side: "start" | "end"): number | undefined {
  const index = lineOf(scan, offset);
  const line = scan.lines[index]!;
  // Text lines only (a paragraph, a list or quote line, a heading): code, fences, tables and HTML take no marker.
  if (line.kind !== "para" && line.kind !== "atx") return undefined;
  if (side === "end" || !LINE_LEAD.test(source.slice(line.start, offset))) return offset;
  const previous = scan.lines[index - 1];
  // The start of a later line of one paragraph: the soft line break before it joins the range.
  return line.para >= 0 && previous?.para === line.para ? previous.end : undefined;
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

/** Blocks that are anchored as a whole, whatever the selection inside them. */
const WHOLE_BLOCKS = new Set(["table", "code", "math", "directive:math", "directive:mermaid"]);

interface Boundary {
  block: TopBlock;
  inline: number | undefined;
}

interface Attempt {
  start: MarkerPlace;
  end: MarkerPlace;
}

/** The marker places to try, from the narrowest range to the widest. */
function attempts(first: Boundary, last: Boundary): Attempt[] {
  const startBlocks: MarkerPlace[] = [false, true].map((spaced) => ({ kind: "block", line: first.block.line, spaced }));
  const endBlocks: MarkerPlace[] = [false, true].map((spaced) => ({ kind: "block", line: last.block.endLine, spaced }));
  const start: MarkerPlace | undefined = first.inline === undefined ? undefined : { kind: "inline", offset: first.inline };
  const end: MarkerPlace | undefined = last.inline === undefined ? undefined : { kind: "inline", offset: last.inline };
  const list: Attempt[] = [];
  if (start && end && start.kind === "inline" && end.kind === "inline" && start.offset < end.offset) {
    list.push({ start, end });
  }
  // Boundaries of two blocks widen one at a time; those of one block widen it as a whole.
  if (first.block.line !== last.block.line) {
    if (start) for (const wide of endBlocks) list.push({ start, end: wide });
    if (end) for (const wide of startBlocks) list.push({ start: wide, end });
  }
  startBlocks.forEach((wide, index) => list.push({ start: wide, end: endBlocks[index]! }));
  return list;
}

/** The rendered page without the marker elements and without the source line numbers. */
async function comparable(source: string): Promise<string> {
  const { html } = await renderMyst(source);
  return html
    .replace(/<(span|div)\b[^>]*\bdata-okf-comment-(?:start|end)="[^"]*"[^>]*><\/\1>/gu, "")
    .replace(/\sdata-(?:[a-z]+-)*line="[^"]*"/gu, "")
    // The ids of tab sets and radio groups hold their source line.
    .replace(/\bmyst-(tab|tabpanel|radio-group|radio)-\d+/gu, "myst-$1")
    .replace(/>\s+</gu, "><")
    .replace(/\n{2,}/gu, "\n")
    .trim();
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
  if (selection.kind === "block") {
    startLine = selection.line - 1;
    endLine = Math.max(selection.line, selection.endLine) - 1;
  } else {
    startOffset = selection.kind === "offsets" ? selection.start : edgeOffset(source, table, selection.start, "start");
    endOffset = selection.kind === "offsets" ? selection.end : edgeOffset(source, table, selection.end, "end");
    exact = startOffset !== undefined && endOffset !== undefined;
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
    inline: offset === undefined || WHOLE_BLOCKS.has(block.type) ? undefined : inlineOffset(source, scan, offset, side),
  });
  const before = await comparable(source);
  for (const attempt of attempts(boundary(startBlock, startOffset, "start"), boundary(endBlock, endOffset, "end"))) {
    const edits = planCreate(source, seen, { ...attempt, after: endBlock.endLine }, thread);
    const after = applyTextEdits(source, edits);
    const read = await readThreadSource(after);
    const made = read.threads.find((found) => found.id === thread.id);
    if (!made || made.reason || read.threads.length !== threads.length + 1) continue;
    if (await comparable(after) === before) return { edits, exact };
  }
  return { refused: CANNOT_PLACE_COMMENT, exact };
}
