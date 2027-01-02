/**
 * The field that edits the label of an element of a drawn diagram (CR 771): it takes the place of the
 * label and looks like it. A textarea, so that a long text wraps as Mermaid wraps it, which takes no
 * line break, as the label takes none.
 */

import { MAX_DIAGRAM_TEXT_LENGTH } from "../../core/comments/diagramLabel";
import type { DrawingArea } from "./diagramElements";
import type { Rect, Spot } from "./diagramHit";

/** On the field and its reason: the kind of the element. */
export const FIELD = "data-okf-diagram-text-field";
const REASON = "data-okf-diagram-text-reason";
const MIRROR = "data-okf-diagram-text-mirror";
/** The smallest text of the field, in CSS pixels. */
const SMALLEST = 11;
/** The room beside the text, as the style sheet gives it, and how near the window's sides the field comes. */
const PADDING = 4;
const MARGIN = 4;

export interface TextField {
  box: HTMLElement;
  input: HTMLTextAreaElement;
  /** Laid out out of sight to size the field to its text. */
  mirror: HTMLElement;
  reason: HTMLElement;
}

const LINE_BREAKS = /\r\n|\r|\n/gu;
/** A pasted text as a one-line input takes it. */
const oneLine = (text: string): string => text.replace(/[\r\n]+$/u, "").replace(LINE_BREAKS, " ");

// @implements_req SwRS-MDOKFSTUDIO-EDIT-142
export function createTextField(document: Document, kind: string, shown: string): TextField {
  const box = document.createElement("div");
  box.setAttribute(FIELD, kind);
  const input = document.createElement("textarea");
  input.setAttribute("rows", "1");
  input.setAttribute("aria-label", "Diagram text");
  input.setAttribute("maxlength", String(MAX_DIAGRAM_TEXT_LENGTH));
  input.value = shown.replace(LINE_BREAKS, "");
  const mirror = document.createElement("div");
  mirror.setAttribute(MIRROR, "");
  mirror.setAttribute("aria-hidden", "true");
  const reason = document.createElement("div");
  reason.setAttribute(REASON, "");
  reason.setAttribute("role", "alert");
  reason.setAttribute("hidden", "");
  box.appendChild(input);
  box.appendChild(mirror);
  box.appendChild(reason);
  input.addEventListener("beforeinput", (event) => {
    const type = (event as InputEvent).inputType;
    if (type === "insertLineBreak" || type === "insertParagraph") event.preventDefault();
  });
  input.addEventListener("paste", (event) => {
    const text = event.clipboardData?.getData("text/plain");
    if (!text || !/[\r\n]/u.test(text) || input.readOnly) return;
    event.preventDefault();
    // As a typed text: the undo keys take it back.
    document.execCommand?.("insertText", false, oneLine(text));
  });
  // A dropped text comes with no paste.
  input.addEventListener("input", () => {
    if (!/[\r\n]/u.test(input.value)) return;
    const caret = oneLine(input.value.slice(0, input.selectionEnd)).length;
    input.value = oneLine(input.value);
    input.setSelectionRange(caret, caret);
  });
  return { box, input, mirror, reason };
}

export function sayReason({ reason }: TextField, text: string): void {
  reason.textContent = text;
  if (text) reason.removeAttribute("hidden");
  else reason.setAttribute("hidden", "");
}

/** Where an area of the drawing stands in the window. */
export function windowRect({ drawing, fit }: Spot, area: DrawingArea): Rect {
  const left = fit.left + (area.x - drawing.viewBox.x) * fit.scale;
  const top = fit.top + (area.y - drawing.viewBox.y) * fit.scale;
  return { left, top, right: left + area.width * fit.scale, bottom: top + area.height * fit.scale };
}

/** `color`, as opaque as `opacity`, over the page: the plain colour the reader sees. */
function plain(document: Document, window: Window, color: string, opacity = 1): string {
  const context = document.createElement("canvas").getContext?.("2d");
  if (!context) return color;
  const behind = [document.documentElement, document.body].map((element) => window.getComputedStyle(element).backgroundColor);
  for (const [layer, alpha] of [["#fff", 1], [behind[0], 1], [behind[1], 1], [color, opacity]] as const) {
    context.fillStyle = "transparent";
    context.fillStyle = layer!;
    context.globalAlpha = alpha;
    context.fillRect(0, 0, 1, 1);
  }
  const [red, green, blue] = context.getImageData(0, 0, 1, 1).data;
  return `rgb(${red}, ${green}, ${blue})`;
}

/** Gives the field and its mirror the text of the drawn label, at the size it is shown. */
function dress(document: Document, window: Window, { input, mirror }: TextField, spot: Spot): void {
  const look = spot.found.text;
  if (!look) return;
  const size = Math.max(SMALLEST, look.size * spot.fit.scale);
  for (const element of [input, mirror]) {
    element.style.setProperty("font-family", look.family);
    element.style.setProperty("font-size", `${size}px`);
    element.style.setProperty("font-weight", look.weight);
    element.style.setProperty("font-style", look.style);
    element.style.setProperty("line-height", `${(look.step / look.size) * size}px`);
  }
  if (look.color) input.style.setProperty("color", plain(document, window, look.color));
  if (look.fill) input.style.setProperty("background-color", plain(document, window, look.fill, look.opacity));
  else input.style.removeProperty("background-color");
}

const clamp = (value: number, low: number, high: number): number => Math.max(low, Math.min(value, high));

// @implements_req SwRS-MDOKFSTUDIO-EDIT-142
/**
 * Puts the field over the label of the spot: centred on it, never smaller than it, as wide as its text
 * up to where Mermaid wraps, and inside the window while the label is. `origin` is its layer.
 */
export function placeTextField(
  document: Document, window: Window, field: TextField, spot: Spot, origin: { left: number; top: number },
): void {
  const { box, input, mirror, reason } = field;
  dress(document, window, field, spot);
  const look = spot.found.text;
  const label = windowRect(spot, look?.area ?? spot.found.line?.label ?? spot.found.area);
  const width = document.documentElement.clientWidth || window.innerWidth || 800;
  const height = document.documentElement.clientHeight || window.innerHeight || 600;
  const narrowest = label.right - label.left + 2 * PADDING;
  const wrapped = look ? look.wrap * spot.fit.scale + (look.inShape ? 0 : 2 * PADDING) : narrowest;
  mirror.style.setProperty("display", "block");
  mirror.style.setProperty("width", "max-content");
  mirror.style.setProperty("max-width", `${Math.max(narrowest, Math.min(wrapped, width - 2 * MARGIN))}px`);
  // A text of its own keeps the height of a line in an empty field.
  mirror.textContent = `${input.value}\u200b`;
  const fieldWidth = Math.min(Math.max(narrowest, Math.ceil(mirror.getBoundingClientRect().width) + 1), width - 2 * MARGIN);
  mirror.style.setProperty("width", `${fieldWidth}px`);
  mirror.style.setProperty("max-width", `${fieldWidth}px`);
  const textHeight = mirror.getBoundingClientRect().height;
  mirror.style.setProperty("display", "none");
  const said = reason.hasAttribute("hidden") ? 0 : reason.offsetHeight + 2;
  const fieldHeight = Math.min(Math.max(label.bottom - label.top + 2, textHeight), height - 2 * MARGIN - said);
  input.style.setProperty("height", `${fieldHeight}px`);
  input.style.setProperty("padding-top", `${Math.max(0, (fieldHeight - textHeight) / 2)}px`);
  input.style.setProperty("overflow-y", textHeight > fieldHeight + 1 ? "auto" : "hidden");
  const middle = (label.left + label.right) / 2;
  let left = middle - fieldWidth / 2;
  let top = (label.top + label.bottom - fieldHeight) / 2;
  let above = false;
  // A label scrolled out of the window takes its field with it.
  if (label.right > 0 && label.left < width && label.bottom > 0 && label.top < height) {
    // A label cut by a side of the window is covered up to that side.
    const first = Math.min(MARGIN, Math.max(0, label.left));
    const last = Math.max(width - MARGIN, Math.min(width, label.right));
    left = clamp(left, first, last - fieldWidth);
    const highest = Math.min(MARGIN, Math.max(0, label.top));
    const lowest = Math.max(height - MARGIN, Math.min(height, label.bottom));
    top = clamp(top, highest, lowest - fieldHeight);
    if (said && top + fieldHeight + said > height - MARGIN) {
      above = top - said >= MARGIN;
      if (!above) top = Math.max(MARGIN, height - MARGIN - said - fieldHeight);
    }
  }
  box.style.setProperty("left", `${left - origin.left}px`);
  box.style.setProperty("top", `${top - origin.top}px`);
  box.style.setProperty("width", `${fieldWidth}px`);
  if (!said) return;
  reason.style.setProperty("top", above ? `${-said}px` : `${fieldHeight + 2}px`);
  const reasonWidth = reason.offsetWidth;
  reason.style.setProperty("left", `${clamp(middle - reasonWidth / 2, MARGIN, width - MARGIN - reasonWidth) - left}px`);
}
