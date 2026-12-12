/**
 * Recognises a new thread (a create, or a thread moved into the document) whose page differs from
 * the page shown only by the thread's marker elements and the numbers of the lines after the edit
 * (CR 602). The proof is the render itself: the placement check already rendered the text before and
 * the text with the thread; the second page, with the thread's marker elements taken out (and the line
 * break the renderer writes after a block marker), must equal the first page byte for byte once the
 * line numbers and the identifiers made from a line follow the line map. Anything else, the
 * whitespace between tags included, is "not thread-only" (`undefined`). Pure module: no host API.
 */

import { applyTextEdits, sourceLines, type TextEdit } from "../edits/textEdit";
import { shownBlankLines } from "../mapping/blankRuns";
import type { PlacedRender } from "./inFilePlacement";
import { IDENTIFIER_ATTRIBUTES, LINE_ATTRIBUTES, NOT_SOURCE_LINE_ATTRIBUTES, renumberIdentifierList, renumberLine } from "./threadChangeLines";
import { MAX_UPDATE_ENTRIES, type LineShift, type MarkerAddition, type ThreadChangeUpdate } from "./threadChangeUpdate";
import { lineAt } from "./threadOnlyChange";
import { placePoints, type ScanPoint } from "./threadHtmlScan";

export interface CreateChangeInput {
  /** The text before the action: the text of the stage the page shows. */
  before: string;
  /** The edits of the action, offsets of `before`: insertions only, in any order, not overlapping. */
  edits: readonly TextEdit[];
  /** What the placement check rendered of that text and of the text with the edits. */
  rendered: PlacedRender;
}

const breaks = (text: string): number => (text.match(/\r\n|\n|\r/gu) ?? []).length;

/**
 * The steps of the line map of insertions. An insertion with line breaks at the end of a line moves
 * the lines after it, and is sticky: an element that stopped at the line after (an end-line attribute
 * of a list, which takes in the blank line that follows it) now stops at the first line it adds. At the
 * start of a line, when it ends with a line break, an insertion moves that line too; inside a line it
 * cannot be mapped: `undefined`.
 */
function insertionLineMap(before: string, edits: readonly TextEdit[]): LineShift[] | undefined {
  const lines = sourceLines(before);
  const steps: LineShift[] = [];
  const ordered = edits.map((edit, index) => ({ edit, index })).sort((left, right) =>
    left.edit.start - right.edit.start || left.index - right.index);
  for (const { edit } of ordered) {
    if (edit.end !== edit.start) return undefined;
    const delta = breaks(edit.text);
    if (delta === 0) continue;
    const line = lineAt(lines, edit.start);
    const atEnd = edit.start === lines.end(line - 1);
    const atStart = edit.start === lines.start(line - 1);
    let from: number;
    if (atEnd && !(atStart && /[\r\n]$/u.test(edit.text) && !/^[\r\n]/u.test(edit.text))) from = line + 1;
    else if (atStart && /[\r\n]$/u.test(edit.text)) from = line;
    else return undefined;
    const sticky = from === line + 1;
    const last = steps[steps.length - 1];
    if (last && last.from === from) {
      last.delta += delta;
      if (sticky) last.sticky = true;
    } else {
      steps.push(sticky ? { from, delta, sticky } : { from, delta });
    }
  }
  return steps.filter((step) => step.delta !== 0);
}

const OPEN_TAG = /<[A-Za-z][^\s/>]*(?:"[^"]*"|'[^']*'|[^>"'])*>/gu;
const ATTRIBUTE = /(\s)([^\s"'<>/=]+)(\s*=\s*)(?:"([^"]*)"|'([^']*)')/gu;
/** An attribute name that speaks of a line and that the table of the page's renumbering does not know. */
const LINE_NAME = /(?:^|-)lines?(?:-|$)/u;

/** `html` with the line numbers and the identifiers made from a line as the new text builds them. */
function renumberHtml(html: string, lineMap: readonly LineShift[]): string | undefined {
  let unknown = false;
  const done = html.replace(OPEN_TAG, (tag) => tag.replace(
    ATTRIBUTE,
    (whole: string, space: string, name: string, equals: string, double: string | undefined, single: string | undefined) => {
      const value = double ?? single ?? "";
      const quote = double !== undefined ? '"' : "'";
      const lower = name.toLowerCase();
      let moved: string | undefined;
      if (LINE_ATTRIBUTES.includes(lower)) {
        moved = renumberLine(value, lineMap, lower);
        if (moved === undefined) unknown = true;
      } else if (IDENTIFIER_ATTRIBUTES.includes(lower)) {
        moved = renumberIdentifierList(value, lineMap);
      } else if (LINE_NAME.test(lower) && lower.startsWith("data-") && !NOT_SOURCE_LINE_ATTRIBUTES.includes(lower)) {
        unknown = true;
      }
      return moved === undefined ? whole : `${space}${name}${equals}${quote}${moved}${quote}`;
    },
  ));
  return unknown ? undefined : done;
}

interface FoundMarker {
  side: "start" | "end";
  tag: "span" | "div";
  /** Whether the line break the renderer writes after a block marker went with it. */
  gap: boolean;
  /** A block marker that ends the page: the line break the renderer wrote before it went with it. */
  last: boolean;
  /** Its index in the page without the marker elements. */
  at: number;
}

/** The page without the marker elements of the thread `id`, and where each of them was. */
function withoutMarkers(html: string, id: string): { page: string; found: FoundMarker[] } | undefined {
  if (!/^[A-Za-z0-9_-]{1,64}$/u.test(id)) return undefined;
  const marker = new RegExp(`<(span|div) hidden data-okf-comment-(start|end)="${id}"></\\1>`, "gu");
  const found: FoundMarker[] = [];
  let page = "";
  let from = 0;
  for (const match of html.matchAll(marker)) {
    const tag = match[1] as "span" | "div";
    const end = match.index + match[0].length;
    const gap = tag === "div" && html[end] === "\n";
    page += html.slice(from, match.index);
    const last = tag === "div" && end === html.length && page.endsWith("\n");
    if (last) page = page.slice(0, -1);
    found.push({ side: match[2] as "start" | "end", tag, gap, last, at: page.length });
    from = end + (gap ? 1 : 0);
  }
  page += html.slice(from);
  const sides = new Set(found.map((one) => one.side));
  return found.length !== 2 || sides.size !== 2 ? undefined : { page, found };
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-257
/**
 * The update of the page for the edits that write a new thread, or `undefined` when its page is not
 * shown to be the page shown plus the marker elements of the thread.
 */
export function classifyCreate(input: CreateChangeInput): ThreadChangeUpdate | undefined {
  const { before, edits, rendered } = input;
  if (edits.length === 0 || edits.some((edit) => edit.start < 0 || edit.start > before.length)) return undefined;
  const lineMap = insertionLineMap(before, edits);
  if (!lineMap || lineMap.length > MAX_UPDATE_ENTRIES) return undefined;
  const stripped = withoutMarkers(rendered.after, rendered.id);
  const renumbered = renumberHtml(rendered.before, lineMap);
  if (!stripped || renumbered === undefined || renumbered !== stripped.page) return undefined;
  const points: ScanPoint[] = stripped.found.map((one) => ({ at: one.at, block: one.tag === "div", last: one.last }));
  const places = placePoints(stripped.page, points);
  if (!places) return undefined;
  const add: MarkerAddition[] = stripped.found.map((one, index) => ({
    id: rendered.id, side: one.side, tag: one.tag, gap: one.gap, ...places[index]!,
  }));
  const after = applyTextEdits(before, edits);
  const blankRuns = shownBlankLines(after).map((run) => `${run.line}-${run.endLine}`).join(" ");
  return { lineMap, blankRuns, remove: [], add };
}
