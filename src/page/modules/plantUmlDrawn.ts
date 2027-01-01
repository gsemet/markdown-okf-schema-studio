/**
 * What a PlantUML drawing says of itself (CR 733): the participants, messages and frames of a sequence
 * diagram, or the boxes, frames and links of the other types, as the engine marks them in its SVG, with
 * where each stands. A drawing without these marks (another engine, an error picture) gives nothing.
 */

import { unnumbered } from "../../core/comments/plantUmlShape";
import type { DrawingArea, DrawnElement, Measures } from "./diagramLayout";

/** A participant as drawn above or below its lifeline. */
export interface DrawnHead {
  uid: string;
  name: string;
  row: number;
  area: DrawingArea;
  tail: boolean;
}

export interface DrawnText {
  text: string;
  area: DrawingArea;
  bold: boolean;
}

export interface DrawnMessage {
  /** The ids of the participants it joins. */
  ends: readonly [string, string];
  row: number;
  arrow: DrawnElement;
  texts: readonly DrawnText[];
}

/** A `box` of a sequence diagram: its rectangle and its title. */
export interface DrawnFrame {
  area: DrawingArea;
  title: string;
}

/** A box, a frame or a pseudo state of a diagram of boxes and links. */
export interface DrawnNode {
  id: string;
  /** Its qualified name, or `start:<frame>` / `end:<frame>` for `[*]`. */
  name: string;
  row: number;
  area: DrawingArea;
}

export interface DrawnLink {
  ends: readonly [string, string];
  /** The links are drawn in the order of their ids, which is that of the source. */
  order: number;
  /** The line it is drawn from; none with an engine that writes none on a link. */
  row: number;
  arrow: DrawnElement;
  texts: readonly DrawnText[];
}

export interface PlantUmlDrawn {
  family: "sequence" | "graph" | undefined;
  heads: DrawnHead[];
  messages: DrawnMessage[];
  frames: DrawnFrame[];
  nodes: DrawnNode[];
  links: DrawnLink[];
}

const SVG = "http://www.w3.org/2000/svg";
/** The longest a diagonal stroke of an arrow head is. */
const HEAD_STROKE = 16;
const PSEUDO = /^(?:(.+?)\.)?\.(start|end)\./u;

/** The line of the source it is drawn from, counted from 0; none matches no line. */
const rowOf = (element: Element): number => Number(element.getAttribute("data-source-line") ?? Number.NaN);
const attribute = (element: Element, name: string): string => element.getAttribute(name) ?? "";
/** Concurrent regions of a state are no frame of the source. */
const unregioned = (name: string): string => name.split(".").filter((part) => !/^CONC\d+$/u.test(part)).join(".");

function textsOf(drawn: Measures, elements: Iterable<Element>): DrawnText[] {
  return Array.from(elements).flatMap((element) => {
    const area = drawn.areaOf(element);
    return area ? [{ text: element.textContent ?? "", area, bold: element.getAttribute("font-weight") === "bold" }] : [];
  });
}

/** One arrow along all of `parts`, path data of the drawing, put beside `beside`. */
function arrowAlong(drawn: Measures, beside: Element, parts: readonly string[]): DrawnElement | undefined {
  if (parts.length === 0) return undefined;
  const path = beside.ownerDocument.createElementNS(SVG, "path");
  path.setAttribute("d", parts.join(""));
  beside.parentNode!.appendChild(path);
  const arrow = drawn.arrow(path);
  path.remove();
  return arrow;
}

/** The line of a message: its `<line>`s, without the short slanted strokes of its heads. */
function messageArrow(drawn: Measures, message: Element): DrawnElement | undefined {
  const lines = Array.from(message.querySelectorAll(":scope > line, :scope > a > line")).filter((line) => {
    const dx = Number(attribute(line, "x2")) - Number(attribute(line, "x1"));
    const dy = Number(attribute(line, "y2")) - Number(attribute(line, "y1"));
    return dx === 0 || dy === 0 || Math.hypot(dx, dy) > HEAD_STROKE;
  });
  return lines.length === 0 ? undefined : arrowAlong(drawn, lines[0]!, lines.map((line) =>
    `M${attribute(line, "x1")} ${attribute(line, "y1")}L${attribute(line, "x2")} ${attribute(line, "y2")}`));
}

/** The link: its line, and its texts but those of a note written on it. */
function linkOf(drawn: Measures, link: Element): DrawnLink | undefined {
  const lines = Array.from(link.querySelectorAll(':scope > path[fill="none"], :scope > a > path[fill="none"]'));
  const arrow = lines.length === 0 ? undefined : arrowAlong(drawn, lines[0]!, lines.map((line) => attribute(line, "d")));
  if (!arrow) return undefined;
  const notes = Array.from(link.querySelectorAll(":scope > path, :scope > a > path"))
    .filter((path) => path.getAttribute("fill") !== "none")
    .flatMap((path) => drawn.areaOf(path) ?? []);
  const noted = ({ x, y, width, height }: DrawingArea): boolean => notes.some((note) => x + width / 2 > note.x
    && x + width / 2 < note.x + note.width && y + height / 2 > note.y && y + height / 2 < note.y + note.height);
  return {
    ends: [attribute(link, "data-entity-1"), attribute(link, "data-entity-2")],
    order: Number(/(?<!\d)\d+$/u.exec(link.id)?.[0] ?? Number.NaN),
    row: rowOf(link),
    arrow,
    texts: textsOf(drawn, link.querySelectorAll(":scope > text, :scope > a > text")).filter((text) => !noted(text.area)),
  };
}

/**
 * The frames of a sequence diagram: the rectangles drawn before its participants, above them, but that
 * of a `mainframe`, which a shape of its title follows.
 */
function framesOf(drawn: Measures, top: number): DrawnFrame[] {
  const rects = Array.from(drawn.svg.querySelectorAll(":scope > g > rect"));
  return rects.flatMap((rect) => {
    const area = drawn.areaOf(rect);
    if (!area || !(area.y < top) || rect.nextElementSibling?.localName === "path") return [];
    let title = "";
    for (let next = rect.nextElementSibling; next?.localName === "text"; next = next.nextElementSibling) {
      title += next.textContent ?? "";
    }
    return [{ area, title }];
  });
}

export function readPlantUmlDrawn(drawn: Measures): PlantUmlDrawn {
  const { svg } = drawn;
  // What the drawing hides keeps an empty mark, which shows nothing to pick.
  const areaOf = (element: Element): DrawingArea | undefined => {
    const area = drawn.areaOf(element);
    return area && area.width > 0 && area.height > 0 ? area : undefined;
  };
  // As the drawing is shown: a text keeps its spaces.
  svg.style.setProperty("white-space", "pre");
  const all = (selector: string): Element[] => Array.from(svg.querySelectorAll(selector));
  const heads = all("g.participant-head, g.participant-tail").flatMap((head) => {
    const area = areaOf(head);
    return area ? [{ uid: attribute(head, "data-entity-uid"), name: attribute(head, "data-qualified-name"),
      row: rowOf(head), area, tail: head.classList.contains("participant-tail") }] : [];
  });
  // A message is marked twice: an empty mark where it starts, then what is drawn.
  const messages = all("g.message").filter((message) => message.firstElementChild).flatMap((message): DrawnMessage[] => {
    const arrow = messageArrow(drawn, message);
    return arrow ? [{ ends: [attribute(message, "data-entity-1"), attribute(message, "data-entity-2")], row: rowOf(message),
      arrow, texts: textsOf(drawn, message.querySelectorAll(":scope > text, :scope > a > text")) }] : [];
  });
  const nodes = all("g.entity, g.cluster, g.start_entity, g.end_entity").flatMap((node): DrawnNode[] => {
    const area = areaOf(node);
    const qualified = attribute(node, "data-qualified-name");
    const pseudo = PSEUDO.exec(qualified);
    const name = unnumbered(pseudo ? `${pseudo[2]}:${unregioned(pseudo[1] ?? "")}` : unregioned(qualified));
    return area && qualified !== "" ? [{ id: node.id, name, row: rowOf(node), area }] : [];
  });
  const links = all("g.link").flatMap((link) => linkOf(drawn, link) ?? []).sort((a, b) => a.order - b.order);
  const family = heads.length > 0 ? "sequence" : nodes.length > 0 ? "graph" : undefined;
  const top = Math.min(...heads.map((head) => head.area.y));
  return { family, heads, messages, frames: heads.length > 0 ? framesOf(drawn, top) : [], nodes, links };
}
