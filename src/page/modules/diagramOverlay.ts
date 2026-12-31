/**
 * The highlights of the threads that name an element of a diagram (CR 696, CR 731), drawn over the drawing
 * in a layer after the content, as the frames of a picture are: the drawing, a copy and an export are
 * untouched. A highlight carries the attribute of a text highlight, so a press, Enter and the popover
 * work on it as on one. A thread whose element the drawing does not give (the drawing failed, or
 * holds no element of that name) gets a badge below the diagram, and so does a second thread on an
 * element that already has a highlight.
 */

import type { ElementKind } from "../../core/comments/diagramSource";
import { BADGE, EDITING, MARK } from "./commentPlan";
import { createDrawings, type Drawing, type DrawnElement, sidesOf } from "./diagramElements";
import { type Area, drawnArea, inSight, intersect, isShown, overlayLayer, placeIn, watchPictures } from "./imagePictures";

const LAYER = "data-okf-comment-elements";
/** On a highlight of an element: its kind. */
const ELEMENT = "data-okf-comment-element";
const RESOLVED = "data-okf-comment-resolved";
const SVG = "http://www.w3.org/2000/svg";
/** Half the width of the stroke of an arrow's highlight, in CSS pixels. */
const HALF_STROKE = 6;

/** One thread on one element of a drawn diagram. */
export interface DiagramThread {
  id: string;
  resolved: boolean;
  comments: number;
  /** The diagram element of the page. */
  diagram: Element;
  element: ElementKind;
  /** The name the element is listed under. */
  name: string;
}

interface Wanted {
  thread: DiagramThread;
  drawing: Drawing;
  found: DrawnElement;
  /** Where the drawing stands in the window; none when it is not shown now. */
  fit?: Fit;
  size: number;
}

/** Where a drawing stands in the window: its corner, the CSS pixels of one of its units, what is in sight. */
export interface Fit {
  left: number;
  top: number;
  scale: number;
  shown: Area | undefined;
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-089
/** Where the drawing is fitted into the box of its image, and what of it is in sight. */
export function fitDrawing(window: Window & typeof globalThis, image: Element, drawing: Drawing): Fit | undefined {
  if (!isShown(image)) return undefined;
  const { width, height } = drawing.viewBox;
  const area = drawnArea(window, image, { width, height });
  if (!area || area.width <= 0 || area.height <= 0) return undefined;
  const scale = Math.min(area.width / width, area.height / height);
  const left = area.left + (area.width - width * scale) / 2;
  const top = area.top + (area.height - height * scale) / 2;
  return { left, top, scale, shown: inSight(window, image, area) };
}

const lineOf = (document: Document, box: HTMLElement): SVGSVGElement => {
  const svg = document.createElementNS(SVG, "svg") as SVGSVGElement;
  svg.setAttribute("preserveAspectRatio", "none");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(SVG, "path");
  path.setAttribute("vector-effect", "non-scaling-stroke");
  svg.appendChild(path);
  svg.appendChild(document.createElementNS(SVG, "rect"));
  box.appendChild(svg);
  return svg;
};

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-089
/**
 * Puts `box`, in `layer`, over an element of a drawing: its area, or the line and the label of an
 * arrow, cut to what of the drawing is in sight.
 */
export function placeOverElement(
  document: Document, layer: Element, box: HTMLElement, drawing: Drawing, found: DrawnElement, fit: Fit | undefined,
): void {
  const view = drawing.viewBox;
  const margin = found.line ? HALF_STROKE : 0;
  const area = fit && {
    left: fit.left + (found.area.x - view.x) * fit.scale - margin,
    top: fit.top + (found.area.y - view.y) * fit.scale - margin,
    width: found.area.width * fit.scale + 2 * margin,
    height: found.area.height * fit.scale + 2 * margin,
  };
  const sight = fit?.shown;
  const visible = area && sight ? intersect(area, {
    left: sight.left - margin, top: sight.top - margin, width: sight.width + 2 * margin, height: sight.height + 2 * margin,
  }) : undefined;
  if (!visible || visible.width <= 0 || visible.height <= 0) {
    box.style.setProperty("display", "none");
    return;
  }
  box.style.removeProperty("display");
  placeIn(layer, box, visible);
  if (!found.line) return;
  // The whole drawing, moved so that its line falls on the arrow.
  const svg = (box.querySelector("svg") as SVGSVGElement | null) ?? lineOf(document, box);
  setAttribute(svg, "viewBox", `${view.x} ${view.y} ${view.width} ${view.height}`);
  svg.style.setProperty("left", `${fit!.left - visible.left}px`);
  svg.style.setProperty("top", `${fit!.top - visible.top}px`);
  svg.style.setProperty("width", `${view.width * fit!.scale}px`);
  svg.style.setProperty("height", `${view.height * fit!.scale}px`);
  const path = svg.querySelector("path")!;
  setAttribute(path, "d", found.line.path);
  setAttribute(path, "transform", found.line.transform);
  const label = found.line.label ?? { x: 0, y: 0, width: 0, height: 0 };
  const rect = svg.querySelector("rect")!;
  for (const name of ["x", "y", "width", "height"] as const) setAttribute(rect, name, String(label[name]));
}

const labelOf = (comments: number): string => `Comment thread, ${comments} comment${comments === 1 ? "" : "s"}`;
const setAttribute = (element: Element, name: string, value: string): void => {
  if (element.getAttribute(name) !== value) element.setAttribute(name, value);
};
const paintResolved = (element: Element, resolved: boolean): void => {
  if (resolved) setAttribute(element, RESOLVED, "true");
  else if (element.hasAttribute(RESOLVED)) element.removeAttribute(RESOLVED);
};

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-089
// @implements_req SwRS-MDOKFSTUDIO-REVIEW-090
export function createDiagramOverlay(
  document: Document,
  window: Window & typeof globalThis,
  paintBox: (box: Element) => void,
  /** Hears that the boxes were drawn again. */
  drawn: () => void = () => {},
): {
  update(threads: readonly DiagramThread[]): void;
  boxes(): Element[];
  badges(): Element[];
  /** Whether the drawing of the thread's diagram gives no element for it. */
  lost(id: string): boolean;
  /** The thread shown on that element of the diagram, when one is. */
  threadOn(diagram: Element, element: ElementKind, name: string): string | undefined;
} {
  let shown: readonly DiagramThread[] = [];
  let layer: HTMLElement | undefined;
  let stop: (() => void) | undefined;
  const boxes = new Map<string, HTMLElement>();
  const badges = new Map<string, HTMLElement>();
  const lost = new Set<string>();
  const drawings = createDrawings(document, window);

  /** The drawing of a diagram and its image; `failed`: it could not be drawn; undefined: not drawn yet. */
  const drawingOf = (diagram: Element): { drawing: Drawing; image: Element } | "failed" | undefined => {
    const state = diagram.getAttribute("data-render-state");
    if (state === "error" || state === "unavailable") return "failed";
    const image = state === "rendered" ? diagram.querySelector("img") : null;
    if (!image) return undefined;
    const drawing = drawings(diagram, image);
    return drawing ? { drawing, image } : "failed";
  };

  const drawBoxes = (wanted: readonly Wanted[]): void => {
    if (wanted.length === 0) {
      for (const box of boxes.values()) box.remove();
      boxes.clear();
      layer?.remove();
      layer = undefined;
      return;
    }
    // A patch of the page can have taken the layer away with the container around the content.
    if (!layer || layer.isConnected === false) {
      layer = overlayLayer(document, LAYER);
      boxes.clear();
    }
    // The smaller of two elements that overlap is on top, so a press there opens its thread.
    const rank = new Map([...wanted].sort((a, b) => b.size - a.size).map((entry, index) => [entry.thread.id, index + 1]));
    // A participant is highlighted on both its drawings, and each opens the thread.
    const sides = wanted.flatMap((entry) => sidesOf(entry.found).map((found, side) => (
      { ...entry, found, key: side === 0 ? entry.thread.id : `${entry.thread.id}\n` })));
    for (const [key, box] of boxes) {
      if (sides.some((side) => side.key === key)) continue;
      box.remove();
      boxes.delete(key);
    }
    for (const entry of sides) {
      const { id, element, resolved, comments } = entry.thread;
      let box = boxes.get(entry.key);
      if (box && box.getAttribute(ELEMENT) !== element) {
        box.remove();
        box = undefined;
      }
      if (!box) {
        box = document.createElement("div");
        box.setAttribute(ELEMENT, element);
        box.setAttribute(MARK, id);
        layer.appendChild(box);
        boxes.set(entry.key, box);
      }
      paintResolved(box, resolved);
      setAttribute(box, "aria-label", labelOf(comments));
      box.style.setProperty("z-index", String(rank.get(id)));
      placeOverElement(document, layer, box, entry.drawing, entry.found, entry.fit);
      paintBox(box);
    }
  };

  /** Below each diagram, after the badges already there, the badge of each thread that has no highlight. */
  const drawBadges = (wanted: readonly DiagramThread[]): void => {
    const kept = new Set(wanted.map((thread) => thread.id));
    for (const [id, button] of badges) {
      if (kept.has(id)) continue;
      button.remove();
      badges.delete(id);
    }
    for (const thread of wanted) {
      let button = badges.get(thread.id);
      if (!button) {
        button = document.createElement("button");
        button.setAttribute("type", "button");
        button.setAttribute(BADGE, thread.id);
        button.setAttribute("data-okf-comment-badge-after", "true");
        button.setAttribute("aria-haspopup", "dialog");
        badges.set(thread.id, button);
      }
      paintResolved(button, thread.resolved);
      setAttribute(button, "aria-label", labelOf(thread.comments));
      const figure = thread.diagram.closest(".myst-diagram-figure") ?? thread.diagram;
      let last: ChildNode = figure;
      let there = false;
      for (let next = figure.nextElementSibling; next?.hasAttribute(BADGE); next = next.nextElementSibling) {
        there ||= next === button;
        last = next;
      }
      if (!there) figure.parentNode?.insertBefore(button, last.nextSibling);
    }
  };

  const draw = (): void => {
    const wanted: Wanted[] = [];
    const badged: DiagramThread[] = [];
    const taken: Array<{ diagram: Element; key: string }> = [];
    lost.clear();
    for (const thread of shown) {
      if (thread.diagram.isConnected === false || thread.diagram.closest(EDITING)) continue;
      const read = drawingOf(thread.diagram);
      if (!read) continue;
      const found = read === "failed" ? undefined : read.drawing.find(thread.element, thread.name);
      if (read === "failed" || !found) {
        lost.add(thread.id);
        badged.push(thread);
        continue;
      }
      const key = `${thread.element}\n${thread.name}`;
      if (taken.some((other) => other.diagram === thread.diagram && other.key === key)) {
        badged.push(thread);
        continue;
      }
      taken.push({ diagram: thread.diagram, key });
      const fit = fitDrawing(window, read.image, read.drawing);
      const size = found.line ? found.line.length * 2 * HALF_STROKE : found.area.width * found.area.height;
      wanted.push({ thread, drawing: read.drawing, found, ...(fit ? { fit } : {}), size });
    }
    drawBoxes(wanted);
    drawBadges(badged);
    drawn();
  };

  return {
    update(threads) {
      const had = shown.length > 0;
      shown = threads;
      if (threads.length > 0) stop ??= watchPictures(document, window, draw);
      else {
        stop?.();
        stop = undefined;
        if (!had) return;
      }
      draw();
    },
    boxes: () => [...boxes.values()],
    badges: () => [...badges.values()],
    lost: (id) => lost.has(id),
    threadOn: (diagram, element, name) => shown.find((thread) => thread.diagram === diagram
      && thread.element === element && thread.name === name && !lost.has(thread.id))?.id,
  };
}
