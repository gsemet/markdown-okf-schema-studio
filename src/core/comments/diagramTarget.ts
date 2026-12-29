/**
 * The target of a review thread on an element of a diagram: which diagram between the markers of the
 * thread, which box, arrow or subgraph of it, and the source text of that element with where it
 * stands. The positions count the source of the diagram as its "Diagram source" panel shows it:
 * 1-based lines and code point columns, the first and the last character both included. The
 * elements of a Mermaid flowchart, sequence, class, state or ER diagram can be named, and those of a
 * PlantUML sequence, class, state, component, use case or deployment diagram.
 *
 * Pure module with no host API, no DOM and no parser: the thread format, the host and the page share it.
 */

import type { CodePosition } from "./codeTarget";
import { MAX_BODY_LENGTH } from "./commentModel";
import type { DiagramElement, DiagramListing, ElementKind } from "./diagramSource";

/** What the `<target kind="diagram">` element of a thread block holds. */
export interface DiagramTarget {
  kind: "diagram";
  /** The 1-based rank of the diagram among those between the markers of the thread. */
  diagram: number;
  element: ElementKind;
  /** The id the source writes: a box has one, a subgraph and an arrow only when it is written. */
  id?: string;
  /** The ids an arrow goes from and to. */
  from?: string;
  to?: string;
  start: CodePosition;
  end: CodePosition;
  /** The source text of the element, its lines separated by LF. */
  text: string;
}

/**
 * What the page is told of a diagram target: the diagram and the kind of the element, and the name
 * of the element in the listing of the diagram; no name: not found.
 */
export interface PostedDiagramTarget {
  kind: "diagram";
  diagram: number;
  element: ElementKind;
  name?: string;
}

const ELEMENTS: readonly unknown[] = ["box", "arrow", "subgraph"];

const isCount = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 1;

const isPosition = (value: unknown): value is CodePosition => typeof value === "object" && value !== null
  && isCount((value as CodePosition).line) && isCount((value as CodePosition).column);

const isName = (value: unknown): boolean => typeof value === "string" && value.length >= 1 && value.length <= MAX_BODY_LENGTH;

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-087
/** Whether `value` is a target a thread block can hold. */
export function isDiagramTarget(value: unknown): value is DiagramTarget {
  if (typeof value !== "object" || value === null) return false;
  const { kind, diagram, element, id, from, to, start, end, text } = value as DiagramTarget;
  if (kind !== "diagram" || !isCount(diagram) || !ELEMENTS.includes(element)) return false;
  if (element === "arrow" ? !isName(from) || !isName(to) : from !== undefined || to !== undefined) return false;
  if (element === "box" ? !isName(id) : id !== undefined && !isName(id)) return false;
  return isPosition(start) && isPosition(end)
    && (end.line > start.line || (end.line === start.line && end.column >= start.column))
    && typeof text === "string" && text.length >= 1 && text.length <= MAX_BODY_LENGTH;
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-091
/** The target that names `element`, in the diagram of rank `diagram`. */
export function diagramTargetOf({ element, id, from, to, start, end, text }: DiagramElement, diagram: number): DiagramTarget {
  return {
    kind: "diagram",
    diagram,
    element,
    ...(id === undefined ? {} : { id }),
    ...(from === undefined ? {} : { from }),
    ...(to === undefined ? {} : { to }),
    start,
    end,
    text,
  };
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-015
/** Whether `element` is the one `target` names, as it was picked: its id or its ends, its text and its positions. */
export function isTargetElement(element: DiagramElement | undefined, target: DiagramTarget): boolean {
  return element !== undefined && element.element === target.element && element.id === target.id
    && element.from === target.from && element.to === target.to && element.text === target.text
    && element.start.line === target.start.line && element.start.column === target.start.column
    && element.end.line === target.end.line && element.end.column === target.end.column;
}

const NAMES = ["id", "from", "to"] as const;
const KNOWN = new Set(["kind", "diagram", "element", "start", "end", ...NAMES]);

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-087
/**
 * The diagram target of the attributes of an opening `<target>` line and of the text of its body,
 * else `undefined`. `unescape` reads an attribute value back from its written form.
 */
export function readDiagramTarget(
  attributes: ReadonlyMap<string, string>,
  text: string,
  unescape: (value: string) => string,
): DiagramTarget | undefined {
  if (![...attributes.keys()].every((name) => KNOWN.has(name))) return undefined;
  const rank = attributes.get("diagram") ?? "";
  const position = (name: string): CodePosition | undefined => {
    const match = /^([1-9]\d*):([1-9]\d*)$/u.exec(attributes.get(name) ?? "");
    return match ? { line: Number(match[1]), column: Number(match[2]) } : undefined;
  };
  const names = NAMES.flatMap((name) => {
    const value = attributes.get(name);
    return value === undefined ? [] : [[name, unescape(value)] as const];
  });
  const target = {
    kind: attributes.get("kind"),
    diagram: /^[1-9]\d*$/u.test(rank) ? Number(rank) : 0,
    element: attributes.get("element"),
    ...Object.fromEntries(names),
    start: position("start"),
    end: position("end"),
    text,
  };
  return isDiagramTarget(target) ? target : undefined;
}

/** The element nearest to `offset` in code points; of two at the same distance, the one after. */
function nearest(elements: readonly DiagramElement[], offset: number): DiagramElement | undefined {
  let best: DiagramElement | undefined;
  for (const element of elements) {
    if (!best) best = element;
    else {
      const closer = Math.abs(element.offset - offset) - Math.abs(best.offset - offset);
      if (closer < 0 || (closer === 0 && element.offset > best.offset)) best = element;
    }
  }
  return best;
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-088
/**
 * The element of `chart` a target names: the one with its id, or the arrows with its two ends; of
 * several, those with its text; when the id or the ends name none, the elements with its text (an
 * arrow only when that text carries a label); then the nearest to its stored start. Else none.
 */
export function findDiagramTarget(chart: DiagramListing, target: DiagramTarget): DiagramElement | undefined {
  const ofKind = chart.elements.filter((element) => element.element === target.element);
  const withText = (elements: readonly DiagramElement[]): DiagramElement[] => elements.filter(({ text }) => text === target.text);
  let named = target.id === undefined ? [] : ofKind.filter(({ id }) => id === target.id);
  if (named.length === 0 && target.element === "arrow") {
    named = ofKind.filter(({ from, to }) => from === target.from && to === target.to);
  }
  let found: readonly DiagramElement[];
  if (named.length === 1) found = named;
  else if (named.length > 1) found = withText(named);
  else found = target.element !== "arrow" || chart.labelled(target.text) ? withText(ofKind) : [];
  return nearest(found, chart.offsetOf(target.start));
}
