/**
 * The edits that write a new label on a box or an arrow of a Mermaid diagram of the document (CR 753):
 * the label alone changes, the diagram is read again to check that it names the same elements, and the
 * threads on the element keep it. Nothing here writes.
 */

import { STALE_REQUEST } from "../protocol/staleRequest";
import { applyTextEdits, type EditRefusal, type TextEdit } from "../edits/textEdit";
import { writtenLabel } from "./diagramLabel";
import { diagramsAt, offsetOf, placedSource } from "./diagramPassage";
import type { DiagramElement, DiagramListing } from "./diagramSource";
import { type DiagramTarget, diagramTargetOf, findDiagramTarget, isTargetElement } from "./diagramTarget";
import { textLines } from "./followPassage";
import { planRetarget } from "./inFileFormat";
import { readThreadSource, readWrittenDiagrams } from "./inFileSource";
import { lineEnding } from "./inFileThreads";
import { readDiagram } from "./readDiagram";

export const EMPTY_DIAGRAM_TEXT = "The text cannot be empty.";
export const UNWRITABLE_DIAGRAM_TEXT = "This text cannot be written without changing the diagram. Nothing was changed.";

/** A new text for the element `target` of a diagram in the blocks of the lines `line` to `endLine`. */
export interface DiagramTextRequest {
  line: number;
  endLine: number;
  target: DiagramTarget;
  text: string;
}

/** A diagram source with the label rewritten: what replaces `from` to `to` of the old source. */
interface Rewrite {
  from: number;
  to: number;
  text: string;
  /** A label on a new line: the start of the line whose indent it takes, `text` without it. */
  ownLine?: number;
}

/** Mermaid drops the last `;` of such a line before reading it, which would break an entity. */
const DROPPED = /(?:style|classDef).*:\S*#.*;/;

const lineStart = (source: string, at: number): number => source.lastIndexOf("\n", at - 1) + 1;

function lineEnd(source: string, at: number): number {
  const end = source.indexOf("\n", at);
  return end < 0 ? source.length : end;
}

function rewrite(source: string, element: DiagramElement, text: string): Rewrite {
  const label = element.label!;
  const [from, to] = label.span;
  const written = writtenLabel(source, label, text);
  if (!label.ownLine) return { from, to, text: written };
  const { after } = label.ownLine;
  const end = lineEnd(source, after);
  // After the whole line, unless the rest of it opens or closes a body the label would leave.
  const at = /[{}]/.test(source.slice(after, end)) ? after : end;
  return { from: at, to: at, text: written, ownLine: lineStart(source, from) };
}

/** The source of the diagram as the rewrite leaves it. */
function rewritten(source: string, { from, to, text, ownLine }: Rewrite): string {
  const added = ownLine === undefined ? text : `\n${/^[^\S\n]*/.exec(source.slice(ownLine))![0]}${text}`;
  return source.slice(0, from) + added + source.slice(to);
}

/** Whether `now` draws what `before` drew, but for the label of its element `edited`, which reads `text`. */
function onlyLabel(before: DiagramListing, now: DiagramListing, edited: number, text: string): boolean {
  return before.drawn.length === now.drawn.length && before.drawn.every((old, index) => {
    const found = now.drawn[index]!;
    return old.element === found.element && old.id === found.id && old.from === found.from && old.to === found.to
      && old.name === found.name && (index === edited ? found.label?.shown === text : old.text === found.text
        && old.label?.shown === found.label?.shown);
  });
}

/** The edit of the document that does `change` to the diagram whose source starts where `place` says. */
function documentEdit(document: string, diagram: string, place: { first: number; indents: number[] }, change: Rewrite): TextEdit {
  const lines = textLines(document);
  const offset = (at: number): number => {
    const before = diagram.slice(0, at).split("\n");
    return offsetOf(lines, place, before.length, [...before[before.length - 1]!].length + 1);
  };
  const start = offset(change.from);
  if (change.ownLine === undefined) return { start, end: offset(change.to), text: change.text };
  const line = diagram.slice(0, change.ownLine).split("\n").length - 1;
  const container = lines.lines[place.first + line]!.slice(0, place.indents[line]);
  const indent = /^[^\S\n]*/.exec(diagram.slice(change.ownLine))![0];
  return { start, end: start, text: `${lineEnding(document)}${container}${indent}${change.text}` };
}

/**
 * The edits of the targets of the threads of the diagram at `diagramLine`, for the change from
 * `before` to `after`: each thread on the element `edited` takes its new text and positions, and any
 * other thread the change would move away from its element takes that element's.
 */
async function retargets(source: string, diagramLine: number, before: DiagramListing, after: DiagramListing, edited: number): Promise<TextEdit[]> {
  const { threads } = await readThreadSource(source);
  return threads.flatMap((thread): TextEdit[] => {
    const { target, element } = thread;
    if (target?.kind !== "diagram" || !element || thread.diagramLine !== diagramLine) return [];
    const stored = diagramTargetOf(element, 1);
    const index = before.drawn.findIndex((one) => isTargetElement(one, stored));
    const now = after.drawn[index];
    if (!now || (index !== edited && findDiagramTarget(after, target)?.offset === now.offset)) return [];
    return planRetarget(source, thread.block, diagramTargetOf(now, target.diagram));
  });
}

// @implements_req SwRS-MDOKFSTUDIO-EDIT-142
/**
 * The edits that give the element of `request` its new label in `source`: none when the label already
 * reads so. A refusal when the diagram is not the one the page showed, or when the text cannot be
 * written so that the diagram names the same elements and draws the text as typed.
 */
export async function planDiagramText(source: string, request: DiagramTextRequest): Promise<{ edits: TextEdit[] } | EditRefusal> {
  const text = request.text.trim();
  if (!text) return { refused: EMPTY_DIAGRAM_TEXT };
  if (/[\r\n]/.test(text)) return { refused: UNWRITABLE_DIAGRAM_TEXT };
  const { line, endLine, target } = request;
  const { own, element: around } = diagramsAt(await readWrittenDiagrams(source, true), { kind: "block", line, endLine });
  // A diagram these lines do not write, such as one an include brings, is not edited here.
  const picked = own.length === 1 ? own[0] : around[target.diagram - 1];
  const diagram = picked && own.includes(picked) && picked.kind === "mermaid" && picked.file === undefined ? picked : undefined;
  const chart = diagram && readDiagram(diagram.source);
  const element = chart?.elements.find((candidate) => isTargetElement(candidate, target));
  const place = element && placedSource(textLines(source), diagram!.source.split("\n"), diagram!.line);
  if (!diagram || !chart || !element || !place) return { refused: STALE_REQUEST };
  if (!element.label) return { refused: UNWRITABLE_DIAGRAM_TEXT };
  if (text === element.label.shown) return { edits: [] };
  const change = rewrite(diagram.source, element, text);
  const next = rewritten(diagram.source, change);
  const now = readDiagram(next);
  const edited = chart.drawn.indexOf(element);
  const changedLine = next.slice(lineStart(next, change.from), lineEnd(next, change.from + change.text.length + 1));
  if (!now || !onlyLabel(chart, now, edited, text) || DROPPED.test(changedLine)) return { refused: UNWRITABLE_DIAGRAM_TEXT };
  const edits = [documentEdit(source, diagram.source, place, change), ...await retargets(source, diagram.line, chart, now, edited)];
  const written = await readWrittenDiagrams(applyTextEdits(source, edits), true);
  // The document must hold the diagram just checked: a label cannot close its fence.
  return written.some((one) => one.line === diagram.line && one.source === next)
    ? { edits }
    : { refused: UNWRITABLE_DIAGRAM_TEXT };
}
