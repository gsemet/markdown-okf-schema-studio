/**
 * The element of a diagram a new comment is about, followed to a later text of the document (CR 698).
 * The source text of the element is followed as a passage of code is (REVIEW-084); the element found
 * there must still have the id, or the two ends, it was picked with. The source of a diagram file is
 * followed in the text of the file, and the block that names it in the document. Nothing here writes.
 */

import { lfText } from "./codeTarget";
import type { DiagramTarget } from "./diagramTarget";
import { isTargetElement } from "./diagramTarget";
import { withoutByteOrderMark } from "./plantUmlSource";
import { readDiagram } from "./readDiagram";
import type { DiagramElement, DiagramListing } from "./diagramSource";
import { type FollowFailure, followRange, followSelection, type TextLines, textLines } from "./followPassage";
import type { CommentSelection } from "./inFileFormat";
import { readWrittenDiagrams, type WrittenDiagram } from "./inFileSource";

/** A diagram with the place of its source in the text of the document. */
interface PlacedDiagram extends WrittenDiagram {
  chart: DiagramListing;
  /** The 0-based line of the first line of the source. */
  first: number;
  /** For each line of the source, the characters of the document's line before it. */
  indents: number[];
  /** Its rank, from 0, among all the diagrams of its block, those of files included. */
  rank: number;
}

/** What can stand before a line of a diagram in a line of the document: indent and quote marks. */
const CONTAINER = /^[\s>]*$/u;

/** The first line of `text`, from `from` on, where the lines of `source` are written one after another. */
export function placedSource(text: TextLines, source: readonly string[], from: number): { first: number; indents: number[] } | undefined {
  for (let first = from; first + source.length <= text.lines.length; first += 1) {
    const indents: number[] = [];
    const holds = source.every((line, index) => {
      const own = line.trimEnd();
      const around = text.lines[first + index]!.trimEnd();
      const indent = around.length - own.length;
      const found = own === "" ? CONTAINER.test(around) : indent >= 0 && around.endsWith(own) && CONTAINER.test(around.slice(0, indent));
      indents.push(own === "" ? around.length : indent);
      return found;
    });
    if (holds) return { first, indents };
  }
  return undefined;
}

/** The diagrams of `source` whose elements are listed, with their places, in page order. */
async function placedDiagrams(source: string): Promise<{ text: TextLines; diagrams: PlacedDiagram[] }> {
  const text = textLines(source);
  const diagrams: PlacedDiagram[] = [];
  let cursor = 0;
  const all = await readWrittenDiagrams(source);
  for (const diagram of all) {
    // A diagram of a file writes no source in the document.
    if (diagram.file !== undefined) continue;
    const lines = diagram.source.split("\n");
    const at = placedSource(text, lines, Math.max(cursor, diagram.line));
    if (!at) continue;
    cursor = at.first + lines.length;
    const chart = readDiagram(diagram.source, diagram.kind);
    if (chart) diagrams.push({ ...diagram, ...at, chart, rank: all.filter((one) => one.block === diagram.block).indexOf(diagram) });
  }
  return { text, diagrams };
}

/** The offset in the document of the start of the character at `column` (a code point, from 1) of a line of the diagram. */
export function offsetOf(text: TextLines, diagram: Pick<PlacedDiagram, "first" | "indents">, line: number, column: number): number {
  const at = diagram.first + line - 1;
  const own = text.lines[at]!.slice(diagram.indents[line - 1]);
  return text.starts[at]! + diagram.indents[line - 1]! + [...own].slice(0, column - 1).join("").length;
}

/** The position in the source of the diagram of the offset `offset` of the document, as columns of code points. */
function positionOf(text: TextLines, diagram: Pick<PlacedDiagram, "first" | "indents">, offset: number, after: boolean): { line: number; column: number } {
  let at = diagram.first;
  while (at + 1 < text.lines.length && text.starts[at + 1]! <= offset - (after ? 1 : 0)) at += 1;
  const line = at - diagram.first;
  const before = text.lines[at]!.slice(diagram.indents[line], offset - text.starts[at]!);
  return { line: line + 1, column: [...before].length + (after ? 0 : 1) };
}

/** A selection of whole blocks and the element of a diagram in them. */
export interface DiagramPassage {
  selection: Extract<CommentSelection, { kind: "block" }>;
  target: DiagramTarget;
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-084
/**
 * Where the element `target` names, picked in the blocks of `selection` of `oldText`, is in
 * `newText`: its source text is followed, then the element that stands there must be the same
 * element. A renamed box, or an arrow with a renamed end, is a passage that changed.
 */
export async function followDiagramPassage(
  oldText: string,
  newText: string,
  selection: DiagramPassage["selection"],
  target: DiagramTarget,
): Promise<DiagramPassage | FollowFailure> {
  const before = await placedDiagrams(oldText);
  // The page names the lines of the figure it picked in, so its diagram is the first from there on.
  const picked = before.diagrams.find((diagram) => diagram.first >= selection.line - 1);
  const element = picked?.chart.elements.find((candidate) => isTargetElement(candidate, target));
  if (!picked || !element) return "doubtful";
  const moved = followRange(oldText, newText, {
    start: offsetOf(before.text, picked, element.start.line, element.start.column),
    end: offsetOf(before.text, picked, element.end.line, element.end.column + 1),
  });
  if (typeof moved === "string") return moved;
  const after = await placedDiagrams(newText);
  const holds = (diagram: PlacedDiagram): boolean => {
    const end = diagram.first + diagram.indents.length;
    return after.text.starts[diagram.first]! <= moved.start && (end >= after.text.lines.length || moved.start < after.text.starts[end]!);
  };
  const found = after.diagrams.find(holds);
  if (!found) return "doubtful";
  const start = positionOf(after.text, found, moved.start, false);
  const end = positionOf(after.text, found, moved.end, true);
  const same = (candidate: DiagramElement): boolean => isTargetElement(candidate, { ...target, start, end });
  if (!found.chart.elements.some(same)) return "changed";
  const shift = found.first - picked.first;
  const grown = found.indents.length - picked.indents.length;
  return {
    selection: { kind: "block", line: selection.line + shift, endLine: selection.endLine + shift + grown },
    target: { ...target, diagram: target.diagram + found.rank - picked.rank, start, end },
  };
}

/**
 * The diagrams whose start the lines of `selection` hold (`own`), and those of the element of the
 * content that holds its first line (`element`), the one the page counts its rank in.
 */
export function diagramsAt(diagrams: readonly WrittenDiagram[], { line, endLine }: DiagramPassage["selection"]) {
  const block = Math.max(...diagrams.filter((diagram) => diagram.block < line).map((diagram) => diagram.block));
  return {
    own: diagrams.filter((diagram) => diagram.line >= line - 1 && diagram.line < endLine),
    element: diagrams.filter((diagram) => diagram.block === block),
  };
}

/** The whole text of a diagram file, placed as a diagram is in a document. */
const fileSource = (text: TextLines): Pick<PlacedDiagram, "first" | "indents"> => ({ first: 0, indents: text.lines.map(() => 0) });

/** The file of a diagram: what the box was drawn from, and what it holds today. */
export interface DiagramFileTexts {
  /** The texts of the diagram files the shown page was drawn from, by their path as written. */
  held?: Readonly<Record<string, string>>;
  /** The text of the file today, with LF lines; undefined when the render does not read it. */
  read: (path: string) => Promise<string | undefined>;
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-084
/**
 * Where the element of a diagram file picked in the blocks of `selection` of `oldText` is: the block
 * that names the file is followed in the document, the element in the file. Undefined: the picked
 * diagram is no file, or nothing is known to have changed, and the passage is planned as picked.
 */
export async function followFileDiagram(
  oldText: string,
  newText: string,
  selection: DiagramPassage["selection"],
  target: DiagramTarget,
  files: DiagramFileTexts,
): Promise<DiagramPassage | FollowFailure | undefined> {
  const before = diagramsAt(await readWrittenDiagrams(oldText, true), selection);
  // The page names the lines of the figure it picked in, so its diagram is the one they hold. Where
  // they hold several, or none (a figure in a note has the note's line), its rank tells it.
  const by = before.own.length === 1 ? "own" : "element";
  const picked = by === "own" ? before.own[0] : before.element[target.diagram - 1];
  if (picked?.file === undefined) return undefined;
  const held = files.held?.[picked.file];
  // A target has LF lines, as the render reads a file: a file with CRLF lines is compared so.
  const oldFile = held === undefined ? undefined : lfText(held);
  if (oldFile === undefined && oldText === newText) return undefined;
  const newFile = await files.read(picked.file);
  if (newFile === oldFile && oldText === newText) return undefined;
  if (newFile === undefined) return "changed";
  const moved = oldText === newText ? { selection } : followSelection(oldText, newText, selection);
  if (typeof moved === "string") return moved;
  if (moved.selection.kind !== "block") return "doubtful";
  const now = diagramsAt(await readWrittenDiagrams(newText, true), moved.selection);
  const sameFile = (diagram: WrittenDiagram): boolean => diagram.file === picked.file;
  const found = now[by].filter(sameFile)[before[by].filter(sameFile).indexOf(picked)];
  if (!found) return "doubtful";
  const diagram = target.diagram + now.element.indexOf(found) - before.element.indexOf(picked);
  if (oldFile === undefined || oldFile === newFile) return { selection: moved.selection, target: { ...target, diagram } };
  // The positions of a PlantUML element count without a byte order mark, as its reading does.
  const read = (text: string): string => (picked.kind === "plantuml" ? withoutByteOrderMark(text) : text);
  const [was, is] = [read(oldFile), read(newFile)];
  const element = readDiagram(was, picked.kind)?.elements.find((candidate) => isTargetElement(candidate, target));
  if (!element) return "doubtful";
  const old = textLines(was);
  const range = followRange(was, is, {
    start: offsetOf(old, fileSource(old), element.start.line, element.start.column),
    end: offsetOf(old, fileSource(old), element.end.line, element.end.column + 1),
  });
  if (typeof range === "string") return range;
  const current = textLines(is);
  const start = positionOf(current, fileSource(current), range.start, false);
  const end = positionOf(current, fileSource(current), range.end, true);
  const same = (candidate: DiagramElement): boolean => isTargetElement(candidate, { ...target, start, end });
  if (!readDiagram(is, picked.kind)?.elements.some(same)) return "changed";
  return { selection: moved.selection, target: { ...target, diagram, start, end } };
}
