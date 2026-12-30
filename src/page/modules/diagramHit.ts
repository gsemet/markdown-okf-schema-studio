/**
 * The element of a drawn diagram under a point of the window (CR 698, CR 731, CR 733). The source
 * panel of the diagram is read as the host reads the document (core/comments/readDiagram.ts), so that
 * the element the page names is the one the host finds; a drawing is laid out only for a diagram the
 * pointer entered. A box wins over an arrow, an arrow over a group, the innermost group first.
 */

import type { DiagramTarget } from "../../core/comments/diagramTarget";
import { isTargetElement } from "../../core/comments/diagramTarget";
import type { DiagramElement } from "../../core/comments/diagramSource";
import { readDiagram } from "../../core/comments/readDiagram";
import { createDrawings, diagramsIn, type Drawing, type DrawingPoint, type DrawnElement, sidesOf } from "./diagramElements";
import { diagramSourceText } from "./diagramLayout";
import { type Fit, fitDrawing } from "./diagramOverlay";

/** On a highlight of an element (diagramOverlay.ts). */
export const HIGHLIGHT = "[data-okf-comment-element]";
/** How far from the line of an arrow the pointer still names it, in CSS pixels. */
const REACH = 6;
/** How many sources keep what was read of them. */
const KEPT_SOURCES = 16;

/** One element of one drawn diagram, where it stands now. */
export interface Spot {
  diagram: Element;
  /** The address of the drawing the spot was read on. */
  drawn: string;
  /** The source of the diagram the element was read from. */
  source: string;
  image: Element;
  element: DiagramElement;
  drawing: Drawing;
  found: DrawnElement;
  fit: Fit;
  /** The spot is the second drawing of the element: the one below the lifeline of a participant. */
  lower?: boolean;
}

export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Where the element of the spot stands in the window. */
export function spotRect({ drawing, found, fit }: Spot): Rect {
  const left = fit.left + (found.area.x - drawing.viewBox.x) * fit.scale;
  const top = fit.top + (found.area.y - drawing.viewBox.y) * fit.scale;
  return { left, top, right: left + found.area.width * fit.scale, bottom: top + found.area.height * fit.scale };
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-091
/** The element as its source writes it, which the comment box quotes. */
export function elementQuote({ element, id, from, to, text, quote }: DiagramElement): string {
  // The listers of the other types say what to quote; a flowchart is quoted from the fields.
  if (quote !== undefined) return quote;
  if (element === "arrow") return `${from} ${text} ${to}`;
  if (element === "box") return `${id ?? ""}${text === id ? "" : text}`;
  return `subgraph ${id !== undefined && text !== id ? `${id} ` : ""}${text}`;
}

const inside = (area: { x: number; y: number; width: number; height: number }, { x, y }: DrawingPoint): boolean =>
  x >= area.x && x <= area.x + area.width && y >= area.y && y <= area.y + area.height;

/** The distance from `point` to the segment from `from` to `to`. */
function distance(point: DrawingPoint, from: DrawingPoint, to: DrawingPoint): number {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = dx * dx + dy * dy;
  const along = length === 0 ? 0 : Math.max(0, Math.min(1, ((point.x - from.x) * dx + (point.y - from.y) * dy) / length));
  return Math.hypot(point.x - from.x - along * dx, point.y - from.y - along * dy);
}

/** The diagram of the document the pointer is on: on its picture, or on a highlight over it. */
export function diagramUnder(document: Document, target: Element, x: number, y: number): Element | undefined {
  let image: Element | undefined = target.matches("img") ? target : undefined;
  if (!image && target.closest(HIGHLIGHT)) {
    image = document.elementsFromPoint?.(x, y).find((element) => element.matches(".myst-diagram img"));
  }
  const diagram = image?.closest(".myst-diagram") ?? undefined;
  return diagram && diagramsIn(diagram)[0] === diagram ? diagram : undefined;
}

/** The source line of the block that holds `element`. */
export const lineOf = (element: Element): number => Number(element.closest("[data-line]")?.getAttribute("data-line"));

/** The lines of the block of a diagram, and its rank in the element of `content` that holds it. */
export function diagramPlace(diagram: Element, content: Element): { line: number; endLine: number; rank: number } | undefined {
  const block = diagram.closest("[data-line]");
  if (!block) return undefined;
  let top = diagram;
  while (top.parentElement && top.parentElement !== content) top = top.parentElement;
  const line = lineOf(diagram);
  const endLine = Math.max(line, Number(block.getAttribute("data-end-line")) || line);
  return { line, endLine, rank: diagramsIn(top).indexOf(diagram) + 1 };
}

export interface DiagramHits {
  /** The element of the diagram at that point of the window. */
  at(diagram: Element, x: number, y: number): Spot | undefined;
  /** The element a target of the diagram names, when the diagram is drawn and holds it. */
  named(diagram: Element, target: DiagramTarget, lower?: boolean): Spot | undefined;
  /** The source of a Mermaid diagram written in the document, drawn or not. */
  source(diagram: Element): string | undefined;
}

export function createDiagramHits(document: Document, window: Window & typeof globalThis): DiagramHits {
  const drawings = createDrawings(document, window);
  const sources = new Map<string, readonly DiagramElement[]>();

  // A name the drawing gives two elements of the source ties to none.
  const elementsOf = (source: string, kind: "mermaid" | "plantuml"): readonly DiagramElement[] => {
    const key = `${kind}\n${source}`;
    const kept = sources.get(key);
    if (kept) return kept;
    const all = readDiagram(source, kind)?.elements ?? [];
    const names = new Map<string, number>();
    for (const element of all) {
      const key = `${element.element}\n${element.name}`;
      names.set(key, (names.get(key) ?? 0) + 1);
    }
    const unique = all.filter((element) => names.get(`${element.element}\n${element.name}`) === 1);
    if (sources.size >= KEPT_SOURCES) sources.delete(sources.keys().next().value!);
    sources.set(key, unique);
    return unique;
  };

  const read = (diagram: Element) => {
    const kind = diagram.getAttribute("data-diagram-kind");
    // A PlantUML diagram kept in a file of its own offers no element.
    if (!(kind === "mermaid" || (kind === "plantuml" && !diagram.hasAttribute("data-diagram-file")))
      || diagram.getAttribute("data-render-state") !== "rendered") return undefined;
    const image = diagram.querySelector("img");
    const source = image ? diagramSourceText(diagram) : undefined;
    // Read before the drawing: a diagram of another type has no element, and is not laid out.
    const elements = source === undefined ? [] : elementsOf(source, kind);
    if (!image || source === undefined || elements.length === 0) return undefined;
    const drawn = image.getAttribute("src") ?? "";
    const drawing = drawings(diagram, image);
    const fit = drawing && fitDrawing(window, image, drawing);
    return drawing && fit ? { diagram, drawn, source, image, drawing, fit, elements } : undefined;
  };

  return {
    // @implements_req SwRS-MDOKFSTUDIO-REVIEW-091
    at(diagram, x, y) {
      const shown = read(diagram);
      const sight = shown?.fit.shown;
      if (!shown || !sight || x < sight.left || x > sight.left + sight.width || y < sight.top || y > sight.top + sight.height) {
        return undefined;
      }
      const { drawing, fit } = shown;
      const point = { x: drawing.viewBox.x + (x - fit.left) / fit.scale, y: drawing.viewBox.y + (y - fit.top) / fit.scale };
      type Best = { rank: number; element: DiagramElement; found: DrawnElement; lower: boolean };
      const best: Partial<Record<DiagramElement["element"], Best>> = {};
      for (const element of shown.elements) {
        const drawn = drawing.find(element.element, element.name);
        for (const [side, found] of drawn ? sidesOf(drawn).entries() : []) {
          // The smaller area wins between two boxes or subgraphs, the nearer line between two arrows.
          let rank = found.area.width * found.area.height;
          if (found.line) {
            const { points, label } = found.line;
            const near = Math.min(...points.slice(1).map((to, index) => distance(point, points[index]!, to))) * fit.scale;
            const onLabel = label !== undefined && inside(label, point);
            if (!onLabel && near > REACH) continue;
            rank = onLabel ? 0 : near;
          } else if (!inside(found.area, point)) continue;
          const held = best[element.element];
          if (!held || rank < held.rank) best[element.element] = { rank, element, found, lower: side === 1 };
        }
      }
      const hit = best.box ?? best.arrow ?? best.subgraph;
      return hit ? { ...shown, element: hit.element, found: hit.found, lower: hit.lower } : undefined;
    },
    named(diagram, target, lower = false) {
      const shown = read(diagram);
      if (!shown) return undefined;
      const same = shown.elements.filter((element) => element.element === target.element && element.id === target.id
        && element.from === target.from && element.to === target.to && element.text === target.text);
      const element = same.find((candidate) => isTargetElement(candidate, target)) ?? (same.length === 1 ? same[0] : undefined);
      const drawn = element && shown.drawing.find(element.element, element.name);
      const found = drawn && (lower ? sidesOf(drawn)[1] ?? drawn : drawn);
      return element && found ? { ...shown, element, found, lower } : undefined;
    },
    source: (diagram) => diagram.getAttribute("data-diagram-kind") !== "mermaid" || diagram.hasAttribute("data-diagram-file")
      ? undefined : diagramSourceText(diagram),
  };
}
