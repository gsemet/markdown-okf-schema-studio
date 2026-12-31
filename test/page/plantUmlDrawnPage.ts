/** Where the browser draws a part of a PlantUML drawing on the preview, for the tests of the elements (CR 733). */
import * as assert from "node:assert/strict";

import type { Frame } from "playwright-core";

import { type Drawn, settle } from "./diagramPickPage";

/** A drawn part: the elements `selector` finds in the drawing whose text holds `text`. */
export interface Part {
  selector: string;
  text?: string;
  /** A line is grown by this, on every side. */
  margin?: number;
  /** A group: its middle is just inside its border, beside what it holds. */
  group?: boolean;
}

export const head = (name: string): Part => ({ selector: `g.participant-head[data-qualified-name="${name}"]` });
export const tail = (name: string): Part => ({ selector: `g.participant-tail[data-qualified-name="${name}"]` });
export const node = (name: string): Part => ({ selector: `g.entity[data-qualified-name="${name}"]` });
export const frame = (name: string): Part => ({ selector: `g.cluster[data-qualified-name="${name}"]`, group: true });
/** The built-in engine draws a composite state as an entity. */
export const composite = (name: string): Part => ({ ...node(name), group: true });
/** The line and label of the message or link whose label holds `text`. */
export const arrow = (text: string): Part => ({ selector: "g.message, g.link", text, margin: 6 });
export const label = (text: string): Part => ({ selector: "g.message > text, g.link > text", text, margin: 6 });

/** Where the browser draws a part of the diagram of rank `rank`: the picture's SVG, laid over the picture. */
export async function measure(frame_: Frame, rank: number, part: Part): Promise<Drawn> {
  const found = await frame_.evaluate(({ at, selector, text, margin, group }) => {
    const image = document.querySelectorAll<HTMLImageElement>(".myst-diagram img")[at]!;
    const source = decodeURIComponent(image.src.slice(image.src.indexOf(",") + 1));
    const root = new DOMParser().parseFromString(source, "image/svg+xml").documentElement;
    const svg = document.importNode(root, true) as unknown as SVGSVGElement;
    for (const styled of Array.from(svg.querySelectorAll("style, script"))) styled.remove();
    for (const styled of [svg, ...Array.from(svg.querySelectorAll("[style]"))]) styled.removeAttribute("style");
    svg.style.setProperty("white-space", "pre");
    const box = image.getBoundingClientRect();
    const host = document.body.appendChild(document.createElement("div"));
    host.style.setProperty("position", "fixed");
    host.style.setProperty("left", `${box.left}px`);
    host.style.setProperty("top", `${box.top}px`);
    svg.setAttribute("width", String(box.width));
    svg.setAttribute("height", String(box.height));
    host.attachShadow({ mode: "open" }).appendChild(svg);
    let chosen = [...svg.querySelectorAll(selector)];
    if (selector === "g > rect") {
      chosen = chosen.filter((rect) => rect.nextElementSibling?.localName === "text" && rect.nextElementSibling.textContent === text);
    } else if (text !== undefined) {
      chosen = chosen.filter((one) => one.textContent?.includes(text));
    }
    // Of a message or a link: its texts and its strokes, but the short slanted ones of its heads.
    const parts = chosen.flatMap((one) => (one.matches("g.message, g.link")
      ? [...one.querySelectorAll("text, path[fill=\"none\"], line")].filter((drawn) => drawn.localName !== "line"
        || drawn.getAttribute("x1") === drawn.getAttribute("x2") || drawn.getAttribute("y1") === drawn.getAttribute("y2"))
      : [one]));
    const rects = parts.map((one) => one.getBoundingClientRect()).filter((rect) => rect.width > 0 || rect.height > 0);
    const line = chosen.flatMap((one) => (one.matches("g.message, g.link")
      ? [...one.querySelectorAll<SVGGeometryElement>("path[fill=\"none\"], line")] : []))[0];
    const half = line?.getPointAtLength(line.getTotalLength() / 2).matrixTransform(line.getScreenCTM()!);
    host.remove();
    if (rects.length === 0) return undefined;
    const left = Math.min(...rects.map((rect) => rect.left)) - margin;
    const top = Math.min(...rects.map((rect) => rect.top)) - margin;
    const width = Math.max(...rects.map((rect) => rect.right)) + margin - left;
    const height = Math.max(...rects.map((rect) => rect.bottom)) + margin - top;
    const middle = group
      ? { x: left + 4, y: top + 4 }
      : half ? { x: half.x, y: half.y } : { x: left + width / 2, y: top + height / 2 };
    return { left, top, width, height, middle };
  }, { at: rank, selector: part.selector, text: part.text, margin: part.margin ?? 0, group: part.group === true });
  assert.ok(found, `the drawing holds ${part.selector} ${part.text ?? ""}`);
  return found;
}

/** The part, its middle brought into the window. */
export async function drawn(frame_: Frame, rank: number, part: Part): Promise<Drawn> {
  await frame_.evaluate((at) => document.querySelectorAll(".myst-diagram img")[at]!.scrollIntoView({ block: "center" }), rank);
  await settle(frame_);
  const first = await measure(frame_, rank, part);
  const outside = await frame_.evaluate(({ y }) => y < 80 || y > window.innerHeight - 40, first.middle);
  if (!outside) return first;
  await frame_.evaluate(({ y }) => window.scrollBy(0, y - window.innerHeight / 2), first.middle);
  await settle(frame_);
  return measure(frame_, rank, part);
}

const uml = (...all: string[]): string => ["@startuml", ...all, "@enduml"].join("\n");

export type Kind = "box" | "arrow" | "subgraph";
/** Of each diagram: a box, a labelled arrow and a group, with the source a comment on each quotes. */
export interface Case {
  source: string;
  box: [part: Part, quote: string];
  arrow: [text: string, quote: string];
  subgraph: [part: Part, quote: string];
}

export const CASES: readonly Case[] = [
  {
    source: uml("box \"Team\"", "participant Alice", "participant Bob", "end box", "participant Carol", "participant Dan",
      "Alice -> Bob : Hello", "alt ok", "  Carol -> Dan : Ship it", "end", "note over Dan : a note"),
    box: [head("Alice"), "Alice"], arrow: ["Hello", ": Hello"],
    // The frame of a `box` is the rectangle before its title.
    subgraph: [{ selector: "g > rect", text: "Team", group: true }, "\"Team\""],
  },
  {
    source: uml("package Shapes {", "  class Square", "  class Circle", "}", "Square --> Circle : turns", "note right of Circle : round"),
    box: [node("Shapes.Square"), "Square"], arrow: ["turns", ": turns"], subgraph: [frame("Shapes"), "Shapes"],
  },
  {
    source: uml("[*] --> Idle", "state Working {", "  Busy --> Waiting : wait", "}", "Idle --> Working : start",
      "note right of Idle : hi"),
    box: [node("Idle"), "Idle"], arrow: ["wait", ": wait"], subgraph: [composite("Working"), "Working"],
  },
  {
    source: uml("package Front {", "  [Web]", "}", "[Web] --> [Api] : calls"),
    box: [node("Api"), "Api"], arrow: ["calls", ": calls"], subgraph: [frame("Front"), "Front"],
  },
  {
    source: uml("left to right direction", "actor Reader", "rectangle Shop {", "  usecase Pay", "}", "Reader --> Pay : buys"),
    box: [node("Reader"), "Reader"], arrow: ["buys", ": buys"], subgraph: [frame("Shop"), "Shop"],
  },
  {
    source: uml("node Server {", "  artifact app", "}", "database Store", "app --> Store : writes"),
    box: [node("Store"), "Store"], arrow: ["writes", ": writes"], subgraph: [frame("Server"), "Server"],
  },
];
