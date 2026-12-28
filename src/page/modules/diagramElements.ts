/**
 * The diagrams of the shown page a thread can name an element of, and where the boxes, arrows and
 * subgraphs of a drawn flowchart stand, in the units of its `viewBox` (CR 696). A drawing is an
 * `<img>` whose SVG nothing can reach: it is laid out once more, hidden, only for a diagram that a
 * thread targets, and what is read is kept with the drawing.
 */

import type { FlowElementKind } from "../../core/comments/flowchartSource";
import { NOT_DOCUMENT_CODE_ATTRIBUTES, NOT_DOCUMENT_CODE_CLASSES } from "../../core/comments/codeTarget";

/** A diagram drawn from a source written in the document: a diagram of a file has none. */
const DIAGRAM = ".myst-diagram:not([data-diagram-file])";
/** Elements whose diagrams are not those of the document. */
const NOT_DOCUMENT = [
  ...NOT_DOCUMENT_CODE_ATTRIBUTES.map((name) => `[${name}]`),
  ...NOT_DOCUMENT_CODE_CLASSES.filter((name) => !name.startsWith("myst-")).map((name) => `.${name}`),
].join(", ");
/** How many drawings keep what was read of them. */
const KEPT_DRAWINGS = 16;
/** How far apart the points read along an arrow are, in the units of the drawing, and how many at most. */
const POINT_STEP = 4;
const MOST_POINTS = 500;

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-089
/** The diagrams of the document inside `root`, itself included, in page order: a `diagram` rank counts these. */
export const diagramsIn = (root: Element): Element[] => [
  ...(root.matches(DIAGRAM) ? [root] : []), ...Array.from(root.querySelectorAll(DIAGRAM)),
].filter((diagram) => !diagram.closest(NOT_DOCUMENT));

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-092
/** The diagrams of the document between the two markers of thread `id`, in page order. */
export function diagramsBetween(content: Element, id: string): Element[] {
  const nodes = Array.from(content.querySelectorAll(".myst-diagram, [data-okf-comment-start], [data-okf-comment-end]"));
  const marker = (end: string): number => nodes.findIndex((node) =>
    node.getAttribute(`data-okf-comment-${end}`) === id && !node.closest("[data-okf-sbs-card]"));
  const start = marker("start");
  const end = marker("end");
  if (start < 0 || end < 0) return [];
  const diagrams = new Set(diagramsIn(content));
  return nodes.slice(start + 1, end).filter((node) => diagrams.has(node));
}

export interface DrawingArea {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface DrawnElement {
  /** The area of the element; of an arrow, its line and its label. */
  area: DrawingArea;
  /**
   * Of an arrow: its line, how it is moved into the drawing, how long it is, the area of its label and
   * points along it, in the units of the drawing.
   */
  line?: { path: string; transform: string; length: number; label?: DrawingArea; points: ReadonlyArray<DrawingPoint> };
}

export interface DrawingPoint {
  x: number;
  y: number;
}

export interface Drawing {
  viewBox: DrawingArea;
  /** The element of that name, or `undefined` when the drawing does not hold exactly one. */
  find(kind: FlowElementKind, name: string): DrawnElement | undefined;
}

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

const union = (one: DrawingArea, other: DrawingArea): DrawingArea => {
  const x = Math.min(one.x, other.x);
  const y = Math.min(one.y, other.y);
  return {
    x,
    y,
    width: Math.max(one.x + one.width, other.x + other.width) - x,
    height: Math.max(one.y + one.height, other.y + other.height) - y,
  };
};

/** Reads every element of a laid out SVG, in the units of its root. */
function readElements(svg: SVGSVGElement): Map<string, DrawnElement> {
  const root = svg.getScreenCTM();
  const found = new Map<string, DrawnElement>();
  if (!root) return found;
  const back = root.inverse();
  const matrixOf = (element: SVGGraphicsElement): DOMMatrix | undefined => {
    const own = element.getScreenCTM();
    return own ? back.multiply(own) : undefined;
  };
  const areaOf = (element: Element): DrawingArea | undefined => {
    const graphics = element as SVGGraphicsElement;
    const matrix = matrixOf(graphics);
    if (!matrix) return undefined;
    const box = graphics.getBBox();
    const corners = [[box.x, box.y], [box.x + box.width, box.y], [box.x, box.y + box.height], [box.x + box.width, box.y + box.height]]
      .map(([x, y]) => ({ x: matrix.a * x! + matrix.c * y! + matrix.e, y: matrix.b * x! + matrix.d * y! + matrix.f }));
    const x = Math.min(...corners.map((point) => point.x));
    const y = Math.min(...corners.map((point) => point.y));
    return { x, y, width: Math.max(...corners.map((point) => point.x)) - x, height: Math.max(...corners.map((point) => point.y)) - y };
  };
  // As Mermaid 13 names them: a box, a subgraph, an arrow and its label by `data-id`. The line of an
  // arrow is the path that is not a marker; an invisible link (`~~~`) has none, and is no arrow.
  const idOf = (element: Element): string | undefined => element.getAttribute("data-id") ?? undefined;
  const lineOf = (edge: Element): Element | null => edge.querySelector(":scope > path:not(.marker)");
  const boxes = byName(svg.querySelectorAll("g.node[data-id]"), idOf);
  const subgraphs = byName(svg.querySelectorAll("g.cluster[data-id]"), idOf);
  const arrows = byName(Array.from(svg.querySelectorAll("g.edge[data-id]")).filter(lineOf), idOf);
  const labels = byName(svg.querySelectorAll("g.edgeLabel[data-id]"), idOf);
  for (const [kind, elements] of [["box", boxes], ["subgraph", subgraphs]] as const) {
    for (const [name, element] of elements) {
      const area = element ? areaOf(element) : undefined;
      if (area) found.set(`${kind}\n${name}`, { area });
    }
  }
  for (const [name, element] of arrows) {
    const path = element ? (lineOf(element) as SVGPathElement) : null;
    const matrix = path ? matrixOf(path) : undefined;
    const area = path ? areaOf(path) : undefined;
    if (!path || !matrix || !area) continue;
    const written = labels.get(name);
    const measured = written ? areaOf(written) : undefined;
    const label = measured && measured.width > 0 && measured.height > 0 ? measured : undefined;
    const length = path.getTotalLength();
    const steps = Math.max(1, Math.min(MOST_POINTS, Math.ceil(length / POINT_STEP)));
    const points = Array.from({ length: steps + 1 }, (_unused, step) => {
      const { x, y } = path.getPointAtLength((length * step) / steps);
      return { x: matrix.a * x + matrix.c * y + matrix.e, y: matrix.b * x + matrix.d * y + matrix.f };
    });
    found.set(`arrow\n${name}`, {
      area: label ? union(area, label) : area,
      line: {
        path: path.getAttribute("d") ?? "",
        transform: `matrix(${matrix.a},${matrix.b},${matrix.c},${matrix.d},${matrix.e},${matrix.f})`,
        length,
        points,
        ...(label ? { label } : {}),
      },
    });
  }
  return found;
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-089
/** Lays the drawing at `address` out once, out of sight, and reads where its elements stand. */
function layOut(document: Document, window: Window & typeof globalThis, address: string): Drawing | undefined {
  if (!address.startsWith("data:image/svg+xml")) return undefined;
  const parsed = new window.DOMParser().parseFromString(
    decodeURIComponent(address.slice(address.indexOf(",") + 1)), "image/svg+xml");
  const root = parsed.documentElement;
  const [x, y, width, height] = (root.getAttribute("viewBox") ?? "").split(/[\s,]+/u).map(Number);
  if (root.localName !== "svg" || !(width! > 0) || !(height! > 0)) return undefined;
  // No style moves a shape, and the page's policy refuses a style written in markup. The style of the
  // root declares the fonts Mermaid draws its text in: it is given back below.
  const fonts = root.getAttribute("style");
  for (const style of Array.from(parsed.querySelectorAll("style, script"))) style.remove();
  for (const styled of Array.from(parsed.querySelectorAll("[style]"))) styled.removeAttribute("style");
  // The drawing shown as a picture loads nothing: its copy in the page must load nothing either.
  for (const picture of Array.from(parsed.querySelectorAll("image, feImage, img"))) {
    for (const name of ["href", "xlink:href", "src", "srcset"]) picture.removeAttribute(name);
  }
  const host = document.createElement("div");
  host.setAttribute("aria-hidden", "true");
  host.style.setProperty("position", "absolute");
  host.style.setProperty("left", "-100000px");
  host.style.setProperty("top", "0");
  host.style.setProperty("visibility", "hidden");
  // A tree of its own: the ids of the drawing are not ids of the page.
  const tree = host.attachShadow({ mode: "open" });
  document.body.appendChild(host);
  try {
    const svg = tree.appendChild(document.importNode(root, true)) as unknown as SVGSVGElement;
    // Through the CSSOM, which the page's policy allows.
    if (fonts) svg.style.cssText = fonts;
    const elements = readElements(svg);
    return {
      viewBox: { x: x!, y: y!, width: width!, height: height! },
      find: (kind, name) => elements.get(`${kind}\n${name}`),
    };
  } finally {
    host.remove();
  }
}

/** The drawings read, by their address: a diagram shown again from the same drawing is not read again. */
export function createDrawings(document: Document, window: Window & typeof globalThis): (address: string) => Drawing | undefined {
  const kept = new Map<string, Drawing | undefined>();
  return (address) => {
    if (kept.has(address)) return kept.get(address);
    const drawing = layOut(document, window, address);
    if (kept.size >= KEPT_DRAWINGS) kept.delete(kept.keys().next().value!);
    kept.set(address, drawing);
    return drawing;
  };
}
