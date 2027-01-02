/**
 * The diagrams of the shown page a thread can name an element of, and where the boxes, arrows and
 * groups of a drawn diagram stand, in the units of its `viewBox` (CR 696, CR 731, CR 733). A drawing
 * is laid out once more, hidden (diagramLayout.ts), only for a diagram that a thread targets or the
 * pointer entered, and what is read is kept with the drawing.
 */

import type { ElementKind } from "../../core/comments/diagramSource";
import { NOT_DOCUMENT_CODE_ATTRIBUTES, NOT_DOCUMENT_CODE_CLASSES } from "../../core/comments/codeTarget";
import { readPlantUml } from "../../core/comments/plantUmlSource";
import {
  diagramSourceText, type DrawingArea, type DrawnElement, type DrawnFromTexts, keep, labelled, layOut, type Measures,
} from "./diagramLayout";
import { ARROW_WRAP, boxShape, boxTexts, labelLook, NODE_WRAP } from "./diagramLabelLook";
import { type PlantUmlDrawn, readPlantUmlDrawn } from "./plantUmlDrawn";
import { tiePlantUml } from "./plantUmlTie";

export type { DrawingArea, DrawingPoint, DrawnElement } from "./diagramLayout";

/** A diagram of the document: one drawn from a written source or from a file, or a file that is refused. */
const DIAGRAM = ".myst-diagram, [data-diagram-refused]";
/** Elements whose diagrams are not those of the document. */
const NOT_DOCUMENT = [
  ...NOT_DOCUMENT_CODE_ATTRIBUTES.map((name) => `[${name}]`),
  ...NOT_DOCUMENT_CODE_CLASSES.filter((name) => !name.startsWith("myst-")).map((name) => `.${name}`),
].join(", ");
/** How many drawings keep what was read of them. */
const KEPT_DRAWINGS = 16;

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-089
/** The diagrams of the document inside `root`, itself included, in page order: a `diagram` rank counts these. */
export const diagramsIn = (root: Element): Element[] => [
  ...(root.matches(DIAGRAM) ? [root] : []), ...Array.from(root.querySelectorAll(DIAGRAM)),
].filter((diagram) => !diagram.closest(NOT_DOCUMENT));

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-092
/** The diagrams of the document between the two markers of thread `id`, in page order. */
export function diagramsBetween(content: Element, id: string): Element[] {
  const nodes = Array.from(content.querySelectorAll(`${DIAGRAM}, [data-okf-comment-start], [data-okf-comment-end]`));
  const marker = (end: string): number => nodes.findIndex((node) =>
    node.getAttribute(`data-okf-comment-${end}`) === id && !node.closest("[data-okf-sbs-card]"));
  const start = marker("start");
  const end = marker("end");
  if (start < 0 || end < 0) return [];
  const diagrams = new Set(diagramsIn(content));
  return nodes.slice(start + 1, end).filter((node) => diagrams.has(node));
}

export interface Drawing {
  viewBox: DrawingArea;
  /** The element of that name, or `undefined` when the drawing does not hold exactly one. */
  find(kind: ElementKind, name: string): DrawnElement | undefined;
}

/** The element where it is drawn: once, or twice as a participant is. */
export const sidesOf = (found: DrawnElement): DrawnElement[] =>
  found.twin ? [found, {
    ...found, area: found.twin, twin: found.area, ...(found.twinText ? { text: found.twinText } : {}),
  }] : [found];

/** The element of each name; a name that two elements carry ties to none. */
function byName(elements: Iterable<Element>, nameOf: (element: Element) => string | undefined): Map<string, Element | null> {
  const found = new Map<string, Element | null>();
  for (const element of elements) {
    const name = nameOf(element);
    if (name !== undefined) found.set(name, found.has(name) ? null : element);
  }
  return found;
}

const after = (value: string, prefix: string): string | undefined =>
  value.startsWith(prefix) ? value.slice(prefix.length) : undefined;

/** Reads every element of a laid out Mermaid drawing. */
function readElements(measures: Measures): Map<string, DrawnElement> {
  const { svg, areaOf, areaOfAll, arrow } = measures;
  const found = new Map<string, DrawnElement>();
  // As Mermaid 13 names them, by `data-id`: a box (a sequence participant is its two drawings), a
  // group, an arrow and its label. The line of an arrow is what is not a marker (of a message, its
  // message line); an invisible link (`~~~`) has none, and is no arrow.
  const idOf = (element: Element): string | undefined => element.getAttribute("data-id") ?? undefined;
  const named = (selector: string) => byName(svg.querySelectorAll(selector), idOf);
  const lineOf = (edge: Element): Element | null =>
    edge.querySelector(":scope > path:not(.marker), :scope > line.messageLine0, :scope > line.messageLine1");
  const boxes = named("g.node[data-id], g.participant > g.actor-top[data-id]");
  const lower = named("g.participant > g.actor-bottom[data-id]");
  const subgraphs = named(
    "g.cluster[data-id], g.statediagram-cluster[data-id]:not(.statediagram-region), g.box[data-id]:not(.node)");
  const arrows = byName(Array.from(svg.querySelectorAll(
    "g.edge[data-id], g.transition[data-id]:not(.node), g.message[data-id]:not(.node)")).filter(lineOf), idOf);
  const labels = named("g.edgeLabel[data-id]");
  /** The label of an arrow: a message holds its own, one line of text each. */
  const messageTexts = (edge: Element): Element[] => Array.from(edge.querySelectorAll(":scope > text.messageText"));
  const labelAreaOf = (edge: Element, name: string): DrawingArea | undefined => areaOfAll(edge.classList.contains("message")
    ? messageTexts(edge) : [labels.get(name)].flatMap((label) => label ?? []));
  /** A box of a flowchart or of a state wraps its label; a name goes as wide as its box before it wraps. */
  const boxLook = (box: Element): ReturnType<typeof labelLook> => {
    const texts = boxTexts(box);
    const wraps = box.matches("g.node") && !texts[0]?.matches(".title, .name");
    const look = labelLook(measures, texts, boxShape(box), wraps ? NODE_WRAP : areaOf(box)?.width);
    return look && !wraps ? { ...look, inShape: true } : look;
  };
  const arrowLook = (edge: Element, name: string, width: number): ReturnType<typeof labelLook> => {
    if (edge.classList.contains("message")) return labelLook(measures, messageTexts(edge), undefined, width);
    const label = labels.get(name);
    return label ? labelLook(measures, Array.from(label.querySelectorAll("text")), label.querySelector("rect") ?? undefined,
      ARROW_WRAP) : undefined;
  };
  /** The rows of a class box or of an entity, each as wide as its box. */
  const rowsOf = (element: Element, box: DrawingArea): DrawingArea[] =>
    Array.from(element.querySelectorAll("text.member, text.annotation, text[class^=\"attribute-\"], g[class^=\"row-rect\"]"))
      .flatMap((row) => {
        const area = areaOf(row);
        return area && area.height > 0 ? [{ x: box.x, y: area.y, width: box.width, height: area.height }] : [];
      });
  for (const [kind, elements] of [["box", boxes], ["subgraph", subgraphs]] as const) {
    for (const [name, element] of elements) {
      const area = element ? areaOf(element) : undefined;
      const second = kind === "box" ? lower.get(name) : undefined;
      const twin = second ? areaOf(second) : undefined;
      const rows = area && kind === "box" ? rowsOf(element!, area) : [];
      const text = area && kind === "box" ? boxLook(element!) : undefined;
      const twinText = twin ? boxLook(second!) : undefined;
      if (area) {
        found.set(`${kind}\n${name}`, {
          area, ...(rows.length > 0 ? { rows } : {}), ...(twin ? { twin } : {}),
          ...(text ? { text } : {}), ...(twinText ? { twinText } : {}),
        });
      }
    }
  }
  for (const [name, element] of arrows) {
    const drawn = element ? arrow(lineOf(element)!) : undefined;
    if (!element || !drawn) continue;
    const text = arrowLook(element, name, drawn.area.width);
    found.set(`arrow\n${name}`, { ...labelled(drawn, labelAreaOf(element, name)), ...(text ? { text } : {}) });
  }
  return found;
}

const drawingOf = (viewBox: DrawingArea, elements: ReadonlyMap<string, DrawnElement>): Drawing => ({
  viewBox, find: (kind, name) => elements.get(`${kind}\n${name}`),
});

interface PlantUmlTied {
  address: string;
  source: string | undefined;
  texts: readonly string[] | undefined;
  doubted: string | undefined;
  drawing: Drawing | undefined;
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-089
/**
 * The elements of a drawn diagram, or `undefined` when its drawing cannot be read. A diagram shown
 * again from the same drawing is not read again.
 */
export function createDrawings(
  document: Document, window: Window & typeof globalThis,
): (diagram: Element, image: Element) => Drawing | undefined {
  const mermaid = new Map<string, Drawing | undefined>();
  const plantUml = new Map<string, { viewBox: DrawingArea; read: PlantUmlDrawn } | undefined>();
  const tied = new WeakMap<Element, PlantUmlTied>();

  /* A PlantUML drawing marks no element with its name: it is tied to the source of its diagram. */
  const tie = (diagram: Element, address: string): Drawing | undefined => {
    const source = diagramSourceText(diagram);
    const texts = (diagram as DrawnFromTexts).okfIncludedTexts;
    const doubted = diagram.getAttribute("data-plantuml-doubted-rows") ?? undefined;
    const last = tied.get(diagram);
    if (last && last.address === address && last.source === source && last.texts === texts && last.doubted === doubted) {
      return last.drawing;
    }
    const laid = keep(plantUml, KEPT_DRAWINGS, address, () => layOut(document, window, address, readPlantUmlDrawn));
    const shape = source === undefined ? undefined : readPlantUml(source)?.shape;
    const builtin = diagram.getAttribute("data-plantuml-engine") === "builtin";
    const drawing = laid && drawingOf(laid.viewBox, shape
      ? tiePlantUml(laid.read, shape, {
        builtin, ...(texts ? { includedTexts: texts } : {}), ...(doubted === undefined ? {} : { doubtedRows: doubted }),
      })
      : new Map());
    tied.set(diagram, { address, source, texts, doubted, drawing });
    return drawing;
  };

  return (diagram, image) => {
    const address = image.getAttribute("src") ?? "";
    if (diagram.getAttribute("data-diagram-kind") === "plantuml") return tie(diagram, address);
    return keep(mermaid, KEPT_DRAWINGS, address, () => {
      const laid = layOut(document, window, address, readElements);
      return laid && drawingOf(laid.viewBox, laid.read);
    });
  };
}
