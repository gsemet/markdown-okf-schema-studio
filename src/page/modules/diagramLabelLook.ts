/**
 * How the drawing shows the label of a box or of an arrow (CR 771): read on the copy laid out to
 * measure the drawing, so that the field that edits the label can look like it. Colours are the
 * computed fills as the browser writes them; diagramTextField.ts turns them into plain ones.
 */

import type { LabelLook, Measures } from "./diagramLayout";

/** The wrap widths of Mermaid 13, in the units of the drawing: of a node of a flowchart or a state, and of an arrow. */
export const NODE_WRAP = 120;
export const ARROW_WRAP = 200;
/** The line step of Mermaid, over the size of its text, for a label of one line. */
const LINE_STEP = 1.0625;

const SHAPES = "rect, polygon, path, circle, ellipse";
const FILLED = "[fill]:not([fill=\"none\"])";

/** The texts of the label of a box: a class and an entity hold more texts than their name. */
export function boxTexts(box: Element): Element[] {
  for (const selector of [":scope > text.title", ":scope > text.name", ":scope > text"]) {
    const texts = Array.from(box.querySelectorAll(selector));
    if (texts.length > 0) return texts;
  }
  return [];
}

/** The shape behind the label of a box; a stick figure has its label under it, on the page. */
export function boxShape(box: Element): Element | undefined {
  if (box.classList.contains("actor-man")) return undefined;
  return Array.from(box.querySelectorAll(
    `:scope > :is(${SHAPES})${FILLED}, :scope > g > :is(${SHAPES})${FILLED}, :scope > g${FILLED} > :is(${SHAPES})`))[0];
}

/** Where the lines of the label are, from one to the next. */
function stepOf(texts: readonly Element[], size: number): number {
  const lines = texts.length > 1 ? texts : Array.from(texts[0]!.querySelectorAll("tspan"));
  const heights = lines.map((line) => Number(line.getAttribute("y") ?? Number.NaN));
  const step = heights.map((height) => height - heights[0]!).find((distance) => distance > 0);
  return step ?? size * LINE_STEP;
}

export function labelLook(
  { areaOfAll, styleOf }: Measures, texts: readonly Element[], shape: Element | undefined, wrap?: number,
): LabelLook | undefined {
  const first = texts[0];
  const area = first && areaOfAll(texts);
  const style = first && styleOf(first.querySelector("tspan") ?? first);
  if (!area || !style) return undefined;
  const size = Number.parseFloat(style.fontSize) || 16;
  const behind = shape && styleOf(shape);
  const fill = behind?.fill && behind.fill !== "none" && !behind.fill.includes("url(") ? behind.fill : undefined;
  const opacity = Number(behind?.fillOpacity || 1) * Number(behind?.opacity || 1);
  return {
    area,
    family: style.fontFamily,
    size,
    weight: style.fontWeight,
    style: style.fontStyle,
    step: stepOf(texts, size),
    color: style.fill && style.fill !== "none" ? style.fill : undefined,
    ...(fill ? { fill, opacity: Number.isFinite(opacity) ? opacity : 1 } : {}),
    wrap: Math.max(area.width, wrap ?? 0),
  };
}
