/**
 * The edits that write a new label on a box or an arrow of a Mermaid diagram of the document, or of
 * the `.mmd` file a diagram of the document names: the label alone changes, the diagram is read again
 * to check that it names the same elements, and the threads on the element keep it. Nothing here writes.
 */

import { STALE_REQUEST } from "../protocol/staleRequest";
import { applyTextEdits, type EditRefusal, type TextEdit } from "../edits/textEdit";
import { lfText } from "./codeTarget";
import { writtenLabel } from "./diagramLabel";
import { diagramsAt, offsetOf, placedSource } from "./diagramPassage";
import type { DiagramElement, DiagramListing } from "./diagramSource";
import { type DiagramTarget, diagramTargetOf, findDiagramTarget, isTargetElement } from "./diagramTarget";
import { textLines } from "./followPassage";
import { planRetarget } from "./inFileFormat";
import { readThreadSource, readWrittenDiagrams } from "./inFileSource";
import { type DocumentThread, lineEnding } from "./inFileThreads";
import { withoutByteOrderMark } from "./plantUmlSource";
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

/** A diagram file a new label is written in. */
export interface DiagramFile {
  /** What the document of the file holds now. */
  text: string;
  /** The text of the file the page drew its diagram from. */
  drawn: string;
  /** The other paths the document names that file by. */
  sameAs?: readonly string[];
}

/** Reads the diagram file the document names as `written`; a refusal when it cannot be written. */
export type DiagramFileReader = (written: string) => Promise<DiagramFile | EditRefusal>;

export interface DiagramTextPlan {
  /** The edits of the document: the label and the targets of the threads; of a diagram file, the targets alone. */
  edits: TextEdit[];
  /** The diagram file the label is written in, for a diagram that names one. */
  file?: { path: string; edits: TextEdit[] };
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

/** The rewrite of one label of a diagram, with the diagram before and after it. */
interface Relabel {
  before: DiagramListing;
  after: DiagramListing;
  /** The place of the element among those drawn. */
  edited: number;
  change: Rewrite;
  /** The source of the diagram as the rewrite leaves it. */
  next: string;
}

/**
 * The rewrite of the diagram `chart` that gives the element of `target` the label `text`:
 * `undefined` when it already reads so.
 */
function relabel(chart: string, target: DiagramTarget, text: string): Relabel | EditRefusal | undefined {
  const before = readDiagram(chart);
  const element = before?.elements.find((candidate) => isTargetElement(candidate, target));
  if (!before || !element) return { refused: STALE_REQUEST };
  if (!element.label) return { refused: UNWRITABLE_DIAGRAM_TEXT };
  if (text === element.label.shown) return undefined;
  const change = rewrite(chart, element, text);
  const next = rewritten(chart, change);
  const after = readDiagram(next);
  const edited = before.drawn.indexOf(element);
  const changedLine = next.slice(lineStart(next, change.from), lineEnd(next, change.from + change.text.length + 1));
  if (!after || !onlyLabel(before, after, edited, text) || DROPPED.test(changedLine)) return { refused: UNWRITABLE_DIAGRAM_TEXT };
  return { before, after, edited, change, next };
}

/**
 * The edits of the targets of the threads of a diagram, for the change of `relabelled`: each thread
 * on the element edited takes its new text and positions, and any other thread the change would move
 * away from its element takes that element's. `elementOf` gives the element a thread of that diagram
 * is about, none for a thread of another one.
 */
async function retargets(
  source: string,
  elementOf: (thread: DocumentThread) => DiagramElement | undefined,
  { before, after, edited }: Relabel,
): Promise<TextEdit[]> {
  const { threads } = await readThreadSource(source);
  return threads.flatMap((thread): TextEdit[] => {
    const { target } = thread;
    if (target?.kind !== "diagram") return [];
    const element = elementOf(thread);
    if (!element) return [];
    const stored = diagramTargetOf(element, 1);
    const index = before.drawn.findIndex((one) => isTargetElement(one, stored));
    const now = after.drawn[index];
    if (!now || (index !== edited && findDiagramTarget(after, target)?.offset === now.offset)) return [];
    return planRetarget(source, thread.block, diagramTargetOf(now, target.diagram));
  });
}

// @implements_req SwRS-MDOKFSTUDIO-EDIT-143
/**
 * The edits of a new label in the diagram file the document names as `written`: the file must still
 * hold the text the page drew, and what changes in it is the label alone, its byte order mark and its
 * line endings kept. The threads of the document on that file keep their element.
 */
async function planFileText(
  source: string,
  written: string,
  target: DiagramTarget,
  text: string,
  readFile: DiagramFileReader,
): Promise<DiagramTextPlan | EditRefusal> {
  const file = await readFile(written);
  if ("refused" in file) return file;
  const held = withoutByteOrderMark(file.text);
  if (lfText(held) !== lfText(withoutByteOrderMark(file.drawn))) return { refused: STALE_REQUEST };
  // The columns of the page count the byte order mark of the drawn text, which a host may not keep.
  const chart = lfText(file.drawn);
  const relabelled = relabel(chart, target, text);
  if (!relabelled) return { edits: [], file: { path: written, edits: [] } };
  if ("refused" in relabelled) return relabelled;
  const mark = chart.slice(0, chart.length - withoutByteOrderMark(chart).length);
  const marked = mark + held;
  const place = { first: 0, indents: textLines(marked).lines.map(() => 0) };
  const change = documentEdit(marked, chart, place, relabelled.change);
  const shift = file.text.length - marked.length;
  const edit = { start: change.start + shift, end: change.end + shift, text: change.text };
  if (lfText(withoutByteOrderMark(applyTextEdits(file.text, [edit]))) !== withoutByteOrderMark(relabelled.next)) {
    return { refused: UNWRITABLE_DIAGRAM_TEXT };
  }
  const names = new Set([written, ...file.sameAs ?? []]);
  const edits = await retargets(source, (thread) => !thread.reason && names.has(thread.diagramFile!)
    ? findDiagramTarget(relabelled.before, thread.target as DiagramTarget) : undefined, relabelled);
  return { edits, file: { path: written, edits: [edit] } };
}

// @implements_req SwRS-MDOKFSTUDIO-EDIT-142
// @implements_req SwRS-MDOKFSTUDIO-EDIT-143
/**
 * The edits that give the element of `request` its new label in `source`, or in the diagram file its
 * diagram names, which `readFile` reads (without it such a diagram is not edited): none when the label
 * already reads so. A refusal when the diagram is not the one the page showed, or when the text cannot
 * be written so that the diagram names the same elements and draws the text as typed.
 */
export async function planDiagramText(
  source: string,
  request: DiagramTextRequest,
  readFile?: DiagramFileReader,
): Promise<DiagramTextPlan | EditRefusal> {
  const text = request.text.trim();
  if (!text) return { refused: EMPTY_DIAGRAM_TEXT };
  if (/[\r\n]/.test(text)) return { refused: UNWRITABLE_DIAGRAM_TEXT };
  const { line, endLine, target } = request;
  const { own, element: around } = diagramsAt(await readWrittenDiagrams(source, true), { kind: "block", line, endLine });
  // A diagram these lines do not write, such as one an include brings, is not edited here.
  const picked = own.length === 1 ? own[0] : around[target.diagram - 1];
  const diagram = picked && own.includes(picked) && picked.kind === "mermaid" ? picked : undefined;
  if (diagram?.file !== undefined && readFile) return planFileText(source, diagram.file, target, text, readFile);
  const place = diagram && diagram.file === undefined
    ? placedSource(textLines(source), diagram.source.split("\n"), diagram.line) : undefined;
  if (!diagram || !place) return { refused: STALE_REQUEST };
  const relabelled = relabel(diagram.source, target, text);
  if (!relabelled) return { edits: [] };
  if ("refused" in relabelled) return relabelled;
  const { change, next } = relabelled;
  const edits = [
    documentEdit(source, diagram.source, place, change),
    ...await retargets(source, (thread) => thread.diagramLine === diagram.line ? thread.element : undefined, relabelled),
  ];
  const written = await readWrittenDiagrams(applyTextEdits(source, edits), true);
  // The document must hold the diagram just checked: a label cannot close its fence.
  return written.some((one) => one.line === diagram.line && one.source === next)
    ? { edits }
    : { refused: UNWRITABLE_DIAGRAM_TEXT };
}
