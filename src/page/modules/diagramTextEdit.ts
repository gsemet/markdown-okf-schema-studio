/**
 * Editing the text of a box or of an arrow of a drawn Mermaid diagram in place: a double-click in
 * reading mode opens a one-line field over the element, Enter writes the text, and Escape or a press
 * outside writes nothing. On a diagram written in the document it works whatever the comment settings
 * are, so it finds the element itself; on a diagram kept in a `.mmd` file a click opens the file, so
 * the field is offered only where a click on an element stays on the page (`fileEdits`). The field stands after the content: the picture, a Markdown copy and an HTML
 * export carry none of it. Its listeners come before those of the frames, of the pick and of the
 * threads: install it first.
 */

import { MAX_DIAGRAM_TEXT_LENGTH } from "../../core/comments/diagramLabel";
import type { DiagramElement } from "../../core/comments/diagramSource";
import { type DiagramTarget, diagramTargetOf } from "../../core/comments/diagramTarget";
import { STALE_REQUEST } from "../../core/protocol/staleRequest";
import { isApplePlatform } from "../pageSettings";
import { type DrawingArea, diagramsIn } from "./diagramElements";
import { type DiagramHits, diagramPlace, diagramUnder, type Rect, type Spot, spotRect } from "./diagramHit";
import { undoKeyInField } from "./fieldUndoKey";
import type { HostResult } from "./hostRequests";
import { CONTENT_ID, DRAG, overlayLayer, watchPictures } from "./imagePictures";

const LAYER = "data-okf-diagram-text";
/** On the field and its reason: the kind of the element. */
const FIELD = "data-okf-diagram-text-field";
const REASON = "data-okf-diagram-text-reason";
/** The narrowest field, what it adds to a wider element, and how near the window's sides it comes. */
const NARROWEST = 160;
const PADDING = 16;
const MARGIN = 4;

/** A press on a label that can be edited: what the double-click it starts opens. */
interface Press {
  x: number;
  y: number;
  spot: Spot;
  line: number;
  endLine: number;
  rank: number;
}

/** The open field. */
interface Field {
  /** The diagram file of its diagram, as the document writes it; none for a written one. */
  file: string | undefined;
  /** Which of the diagrams written with the source of its own it is, and how many there were. */
  at: number;
  copies: number;
  /** The source of its diagram and its element, as the field opened. */
  source: string;
  element: DiagramElement;
  /** The second drawing of a participant was double-clicked: the field stays on it. */
  lower: boolean;
  line: number;
  endLine: number;
  target: DiagramTarget;
  /** The label as the field opened on it. */
  shown: string;
  box: HTMLElement;
  input: HTMLInputElement;
  reason: HTMLElement;
  saving: boolean;
}

export interface DiagramTextEdit {
  /** The field is open, its save in flight included: no comment box opens. */
  isOpen(): boolean;
  /** Nothing is picked: the field is open, or the press that is on closed it. */
  holdsPick(): boolean;
}

/** Where an area of the drawing stands in the window. */
function windowRect({ drawing, fit }: Spot, area: DrawingArea): Rect {
  const left = fit.left + (area.x - drawing.viewBox.x) * fit.scale;
  const top = fit.top + (area.y - drawing.viewBox.y) * fit.scale;
  return { left, top, right: left + area.width * fit.scale, bottom: top + area.height * fit.scale };
}

/** Where the text of the element stands: the label of an arrow, else the element. */
function textRect(spot: Spot): Rect {
  const label = spot.found.line?.label;
  return label ? windowRect(spot, label) : spotRect(spot);
}

/** On a member of a class or an attribute of an entity: their text is not the label of the box. */
const onRow = (spot: Spot, x: number, y: number): boolean => (spot.found.rows ?? []).some((row) => {
  const { left, top, right, bottom } = windowRect(spot, row);
  return x >= left && x <= right && y >= top && y <= bottom;
});

/** The diagram file the diagram names, as the document writes it; none for a written one. */
const fileOf = (diagram: Element): string | undefined => diagram.getAttribute("data-diagram-file") ?? undefined;

// @implements_req SwRS-MDOKFSTUDIO-EDIT-142
// @implements_req SwRS-MDOKFSTUDIO-EDIT-143
export function installDiagramTextEdit(
  document: Document,
  window: Window & typeof globalThis,
  hooks: {
    hits: DiagramHits;
    editing(): boolean;
    /** A block editor, a save in flight, a block selection or a read-only Studio: no field then. */
    busy(): boolean;
    /** Closes the popover of a thread; false while it holds a reply that is not sent. */
    makeWay(): boolean;
    /** Takes away the pick and its buttons. */
    dropPick(): void;
    /** The revision of the document the page shows. */
    revision(): number;
    /** Whether the text of a diagram kept in a file is edited from this page now. */
    fileEdits(): boolean;
    ask(payload: { line: number; endLine: number; target: DiagramTarget; text: string }, done: (result: HostResult) => void): void;
  },
): DiagramTextEdit {
  const { hits } = hooks;
  let pressed: Press | undefined;
  /** Where the pointer last went down: the pick measures a drag from there. */
  let down: { x: number; y: number } | undefined;
  let closedByPress = false;
  /** The revision a text was written on: until the page shows a later one, its diagrams are out of date. */
  let outdated: number | undefined;
  /**
   * The diagram files a text was written in, with the source written over: until the page draws the
   * new text, the diagrams of files that show that source are out of date, under any path the document
   * gives the file (a write in a file does not move the revision).
   */
  const rewritten = new Map<string, { source: string; stop: () => void }>();
  let field: Field | undefined;
  let layer: HTMLElement | undefined;
  let stop: (() => void) | undefined;

  const content = (): HTMLElement | null => document.getElementById?.(CONTENT_ID) ?? null;
  const near = (press: Press, event: MouseEvent): boolean =>
    Math.hypot(event.clientX - press.x, event.clientY - press.y) <= 2 * DRAG;

  /**
   * The press at that point, when it is on the label of a box or an arrow that can be edited. With a
   * Ctrl or Cmd key it is the click that opens a diagram file.
   */
  const pressAt = (target: Element, x: number, y: number, modified: boolean): Press | undefined => {
    // A field opened on the source before the last write could never be saved.
    if (hooks.editing() || hooks.busy() || hooks.revision() === outdated) return undefined;
    const diagram = diagramUnder(document, target, x, y);
    const root = content();
    // Only a Mermaid diagram is edited here, written in the document or kept in a `.mmd` file.
    const source = diagram && hits.source(diagram);
    if (!diagram || !root || source === undefined) return undefined;
    const file = fileOf(diagram);
    if (file !== undefined && (modified || !/\.mmd$/iu.test(file) || !hooks.fileEdits()
      || [...rewritten.values()].some((written) => written.source === source))) {
      return undefined;
    }
    const spot = hits.at(diagram, x, y);
    const label = spot?.element.element === "subgraph" ? undefined : spot?.element.label;
    const place = diagramPlace(diagram, root);
    if (!spot || !label || !place || onRow(spot, x, y) || label.shown.length > MAX_DIAGRAM_TEXT_LENGTH) return undefined;
    return { x, y, spot, ...place };
  };

  /** The diagrams of the document with that source, drawn or not: written in it, or of that file. */
  const writtenAs = (root: Element, file: string | undefined, source: string): Element[] =>
    diagramsIn(root).filter((diagram) => fileOf(diagram) === file && hits.source(diagram) === source);

  /** Refuses a field on the diagrams showing `source` for as long as one of those named `file` does. */
  const awaitDrawing = (file: string, source: string): void => {
    rewritten.get(file)?.stop();
    const check = (): void => {
      const root = content();
      if (root && writtenAs(root, file, source).length > 0) return;
      rewritten.get(file)?.stop();
      rewritten.delete(file);
    };
    rewritten.set(file, { source, stop: watchPictures(document, window, check) });
    check();
  };

  /**
   * The diagram of the field as the page stands now, drawn or not, with its lines and its rank brought up to
   * date. None unless its source is the one the field opened on, and as many diagrams are written so: an
   * element of a changed source, or of another diagram, must not be written in its place.
   */
  const follow = (open: Field): Element | undefined => {
    const root = content();
    const same = root ? writtenAs(root, open.file, open.source) : [];
    const diagram = same.length === open.copies ? same[open.at] : undefined;
    const place = root && diagram ? diagramPlace(diagram, root) : undefined;
    if (!place) return undefined;
    open.line = place.line;
    open.endLine = place.endLine;
    open.target = diagramTargetOf(open.element, place.rank);
    return diagram;
  };

  const close = (): void => {
    if (!field) return;
    field = undefined;
    stop?.();
    stop = undefined;
    window.removeEventListener?.("scroll", place);
    layer?.remove();
    layer = undefined;
  };

  /** Keeps the field over its element; an element no longer found leaves it, and the text, where they are. */
  function place(): void {
    const open = field;
    if (!open || !layer) return;
    if (hooks.editing() && !open.saving) {
      close();
      return;
    }
    // A patch of the page can have taken the layer away with the container around the content.
    if (layer.isConnected === false) {
      const next = overlayLayer(document, LAYER);
      next.appendChild(open.box);
      layer = next;
      open.input.focus({ preventScroll: true });
    }
    const diagram = follow(open);
    // A diagram that is being drawn again gives no spot: the field waits where it is.
    const spot = diagram && hits.named(diagram, open.target, open.lower);
    if (!spot) return;
    const rect = textRect(spot);
    const width = Math.max(NARROWEST, rect.right - rect.left + PADDING);
    const widest = (window.innerWidth || 800) - width - MARGIN;
    const left = Math.max(MARGIN, Math.min((rect.left + rect.right - width) / 2, widest));
    const top = (rect.top + rect.bottom - (open.input.offsetHeight || 24)) / 2;
    const origin = layer.getBoundingClientRect();
    open.box.style.setProperty("left", `${left - origin.left}px`);
    open.box.style.setProperty("top", `${top - origin.top}px`);
    open.box.style.setProperty("width", `${width}px`);
  }

  const say = (open: Field, reason: string): void => {
    open.reason.textContent = reason;
    if (reason) open.reason.removeAttribute("hidden");
    else open.reason.setAttribute("hidden", "");
  };

  const save = (): void => {
    const open = field;
    if (!open || open.saving) return;
    const text = open.input.value;
    if (text.trim() === open.shown.trim()) {
      close();
      return;
    }
    if (!follow(open)) {
      say(open, STALE_REQUEST);
      return;
    }
    open.saving = true;
    // Read-only, not disabled: the field keeps the focus, and the keys stay in it.
    open.input.readOnly = true;
    say(open, "");
    const revision = hooks.revision();
    hooks.ask({ line: open.line, endLine: open.endLine, target: open.target, text }, (result) => {
      if (result.ok === true && result.unchanged !== true) {
        if (open.file === undefined) outdated = revision;
        else awaitDrawing(open.file, open.source);
      }
      if (field !== open) return;
      if (result.ok === true) {
        close();
        return;
      }
      open.saving = false;
      open.input.readOnly = false;
      say(open, typeof result.reason === "string" ? result.reason : "The diagram text could not be edited.");
      open.input.focus({ preventScroll: true });
    });
  };

  const onKey = (event: KeyboardEvent): void => {
    if (undoKeyInField(event, isApplePlatform(), document)) return;
    // Enter and Escape of a composition belong to the input method.
    if (event.isComposing || event.keyCode === 229 || (event.key !== "Enter" && event.key !== "Escape")) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.key === "Enter") save();
    else if (!field?.saving) close();
  };

  const open = ({ spot, line, endLine, rank }: Press): void => {
    if (field || hooks.editing() || hooks.busy() || !hooks.makeWay()) return;
    hooks.dropPick();
    const box = document.createElement("div");
    box.setAttribute(FIELD, spot.element.element);
    const input = document.createElement("input");
    input.setAttribute("type", "text");
    input.setAttribute("aria-label", "Diagram text");
    input.setAttribute("maxlength", String(MAX_DIAGRAM_TEXT_LENGTH));
    const reason = document.createElement("div");
    reason.setAttribute(REASON, "");
    reason.setAttribute("role", "alert");
    reason.setAttribute("hidden", "");
    box.appendChild(input);
    box.appendChild(reason);
    layer = overlayLayer(document, LAYER);
    layer.appendChild(box);
    const shown = spot.element.label!.shown;
    input.value = shown;
    const { element, source } = spot;
    const root = content();
    const file = fileOf(spot.diagram);
    const same = root ? writtenAs(root, file, source) : [];
    const opened: Field = {
      file, at: same.indexOf(spot.diagram), copies: same.length, source, element,
      lower: spot.lower === true, line, endLine, target: diagramTargetOf(element, rank), shown, box, input, reason,
      saving: false,
    };
    field = opened;
    input.addEventListener("keydown", onKey);
    input.addEventListener("input", () => say(opened, ""));
    stop = watchPictures(document, window, place);
    window.addEventListener?.("scroll", place, { passive: true });
    place();
    input.focus({ preventScroll: true });
    input.select();
  };

  // The press is remembered: the popover its first click opens can take the second one.
  document.addEventListener("mousedown", (event) => {
    closedByPress = false;
    const target = event.target;
    if (!(target instanceof Element) || target.closest(`[${LAYER}]`)) return;
    if (field) {
      if (field.saving) return;
      close();
      closedByPress = true;
    }
    if (event.button !== 0) pressed = undefined;
    else if (event.detail <= 1) pressed = pressAt(target, event.clientX, event.clientY, event.ctrlKey || event.metaKey);
    // The second press of a double-click selects no word.
    else if (pressed && near(pressed, event)) event.preventDefault();
    else pressed = undefined;
  }, true);
  // The click of the press that closed the field is over once the pointer moves with no button down.
  document.addEventListener("pointermove", (event) => {
    if (!event.buttons) closedByPress = false;
  }, true);
  document.addEventListener("pointerdown", (event) => {
    down = { x: event.clientX, y: event.clientY };
  }, true);
  document.addEventListener("click", (event) => {
    if (!pressed) return;
    if (event.detail < 2) {
      // A Shift click, or one the pointer moved in, picks nothing: on a diagram file it opens the file.
      const moved = down !== undefined && Math.hypot(event.clientX - down.x, event.clientY - down.y) > DRAG;
      if (fileOf(pressed.spot.diagram) !== undefined && (event.shiftKey || moved)) pressed = undefined;
      return;
    }
    if (!near(pressed, event)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);
  document.addEventListener("dblclick", (event) => {
    const press = pressed;
    pressed = undefined;
    if (!press || !near(press, event)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    open(press);
  }, true);

  return {
    isOpen: () => field !== undefined,
    holdsPick: () => field !== undefined || closedByPress,
  };
}
