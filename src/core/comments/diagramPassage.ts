/**
 * The element of a diagram a new comment is about, followed to a later text of the document (CR 698).
 * The source text of the element is followed as a passage of code is (REVIEW-084); the element found
 * there must still have the id, or the two ends, it was picked with. Nothing here writes.
 */

import type { DiagramTarget } from "./diagramTarget";
import { isTargetElement } from "./diagramTarget";
import { readDiagram } from "./readDiagram";
import type { DiagramElement, DiagramListing } from "./diagramSource";
import { type FollowFailure, followRange, type TextLines, textLines } from "./followPassage";
import type { CommentSelection } from "./inFileFormat";
import { readWrittenDiagrams, type WrittenDiagram } from "./inFileSource";

/** A diagram with the place of its source in the text of the document. */
interface PlacedDiagram extends WrittenDiagram {
  chart: DiagramListing;
  /** The 0-based line of the first line of the source. */
  first: number;
  /** For each line of the source, the characters of the document's line before it. */
  indents: number[];
}

/** What can stand before a line of a diagram in a line of the document: indent and quote marks. */
const CONTAINER = /^[\s>]*$/u;

/** The first line of `text`, from `from` on, where the lines of `source` are written one after another. */
function written(text: TextLines, source: readonly string[], from: number): { first: number; indents: number[] } | undefined {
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

/** The Mermaid diagrams of `source` with their places, in page order. */
async function placedDiagrams(source: string): Promise<{ text: TextLines; diagrams: PlacedDiagram[] }> {
  const text = textLines(source);
  const diagrams: PlacedDiagram[] = [];
  let cursor = 0;
  for (const diagram of await readWrittenDiagrams(source)) {
    const lines = diagram.source.split("\n");
    const at = written(text, lines, Math.max(cursor, diagram.line));
    if (!at) continue;
    cursor = at.first + lines.length;
    const chart = diagram.kind === "mermaid" ? readDiagram(diagram.source) : undefined;
    if (chart) diagrams.push({ ...diagram, ...at, chart });
  }
  return { text, diagrams };
}

/** The offset in the document of the start of the character at `column` (a code point, from 1) of a line of the diagram. */
function offsetOf(text: TextLines, diagram: PlacedDiagram, line: number, column: number): number {
  const at = diagram.first + line - 1;
  const own = text.lines[at]!.slice(diagram.indents[line - 1]);
  return text.starts[at]! + diagram.indents[line - 1]! + [...own].slice(0, column - 1).join("").length;
}

/** The position in the source of the diagram of the offset `offset` of the document, as columns of code points. */
function positionOf(text: TextLines, diagram: PlacedDiagram, offset: number, after: boolean): { line: number; column: number } {
  let at = diagram.first;
  while (at + 1 < text.lines.length && text.starts[at + 1]! <= offset - (after ? 1 : 0)) at += 1;
  const line = at - diagram.first;
  const before = text.lines[at]!.slice(diagram.indents[line], offset - text.starts[at]!);
  return { line: line + 1, column: [...before].length + (after ? 0 : 1) };
}

/** The diagrams of the block of `diagram`, in page order: the rank of a new target counts among them. */
const rankInBlock = (diagrams: readonly PlacedDiagram[], diagram: PlacedDiagram): number =>
  diagrams.filter((one) => one.block === diagram.block).indexOf(diagram);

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
    target: { ...target, diagram: target.diagram + rankInBlock(after.diagrams, found) - rankInBlock(before.diagrams, picked), start, end },
  };
}
