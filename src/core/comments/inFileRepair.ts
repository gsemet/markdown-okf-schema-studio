/**
 * Repair of an old start marker placement. Before the planner kept a start at the first character of
 * an ATX heading's text after the `#` marks, it wrote that start at the end of the text line before
 * the heading (or before the container that holds it). Such a start marker is moved to the first
 * character of the heading's text; nothing else of the source changes. Pure module: it reads the
 * source only (no render) and returns text edits.
 */

import type { TextEdit } from "../edits/textEdit";
import { scanSource, type RawNode, type RawScan } from "../mapping/rawCopyScan";
import { readThreadSource } from "./inFileSource";

/**
 * What may follow an old start marker on its line: other thread markers written by the same planner
 * (two threads on one heading), the trailing spaces and one backslash.
 */
const AFTER_OLD_START = /^(?:[ \t]*<!--[ \t]*COMMENT:[^\s:]+:(?:start|end)\b[^>]*-->)*[ \t]*\\?[ \t]*$/u;
/** A start marker comment, as the source writes it. */
const START_MARKER = /<!--[ \t]*COMMENT:[^\s:]+:start\b/u;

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

/** The fence, code block or alert whose opening lines (fence line, option lines, alert title) hold `line`. */
function openingAt(scan: RawScan, line: number): RawNode | undefined {
  return scan.nodes.find((node) => (node.kind === "fence" || node.kind === "code" || node.kind === "alert")
    && node.firstLine <= line && line < node.firstLine + node.openLines);
}

/**
 * The 0-based line of the ATX heading that follows `index` with nothing shown in between: only blank
 * lines and the opening lines of the containers that hold the heading. Undefined when something else
 * comes first.
 */
function headingAfter(scan: RawScan, index: number): number | undefined {
  const openings: RawNode[] = [];
  for (let at = index + 1; at < scan.lines.length; at += 1) {
    const line = scan.lines[at]!;
    if (line.kind === "blank") continue;
    if (line.kind === "atx") return openings.every((node) => line.chain.some((part) => part.node === node)) ? at : undefined;
    const opening = openingAt(scan, at);
    if (!opening) return undefined;
    if (!openings.includes(opening)) openings.push(opening);
  }
  return undefined;
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-235
/**
 * The edits that move every misplaced start marker of `source` to the first character of the text of
 * the ATX heading that follows it, or none. A marker moves when it ends a text line, an ATX heading
 * follows with nothing shown in between, and its own thread's end marker is after the first character
 * of that heading's text. The marker text is kept as written; nothing else changes.
 */
export async function planMarkerRepair(source: string): Promise<TextEdit[]> {
  if (!START_MARKER.test(source)) return [];
  const { threads } = await readThreadSource(source);
  const candidates = threads.filter((thread) => !thread.reason && thread.starts.length === 1 && thread.ends.length === 1);
  if (candidates.length === 0) return [];
  const scan = scanSource(source);
  const edits: TextEdit[] = [];
  const inOrder = [...candidates].sort((a, b) => a.starts[0]!.start - b.starts[0]!.start);
  for (const { starts, ends } of inOrder) {
    const marker = starts[0]!;
    const index = lineOf(scan, marker.start);
    const line = scan.lines[index]!;
    // It ends a text line: some text of the line comes before it, and only spaces or a backslash after it.
    if ((line.kind !== "para" && line.kind !== "atx" && line.kind !== "table")
      || marker.start <= line.start + line.textFrom
      || marker.end > line.end
      || !AFTER_OLD_START.test(source.slice(marker.end, line.end))) continue;
    const heading = headingAfter(scan, index);
    if (heading === undefined) continue;
    const target = scan.lines[heading]!;
    const textStart = target.start + target.textFrom;
    if (ends[0]!.start <= textStart || marker.end > textStart) continue;
    edits.push({ start: marker.start, end: marker.end, text: "" });
    edits.push({ start: textStart, end: textStart, text: source.slice(marker.start, marker.end) });
  }
  return edits;
}
