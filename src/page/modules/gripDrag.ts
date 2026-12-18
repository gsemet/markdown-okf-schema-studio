/**
 * What the drag of a grip of a comment has in common wherever it is: on a code block (`codeRetarget.ts`)
 * and on text (`textRetarget.ts`). The pointer plumbing (a press on a grip starts no text selection,
 * the release ends the drag where the page heard nothing of it, the click that follows a release is not
 * a click on the highlight), the wait for the host's answer and the whole-character offsets.
 */

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-082
/** How long a grip waits for the host's answer before the page gives up. */
export const ANSWER_TIMEOUT_MS = 15000;

/** An offset between the two halves of a character outside the BMP moves out of it. */
const insidePair = (text: string, at: number): boolean =>
  /[\udc00-\udfff]/u.test(text.charAt(at)) && /[\ud800-\udbff]/u.test(text.charAt(at - 1));
export const before = (text: string, at: number): number => (insidePair(text, at) ? at - 1 : at);
export const after = (text: string, at: number): number => (insidePair(text, at) ? at + 1 : at);
export const within = (value: number, low: number, high: number): number => Math.max(low, Math.min(value, high));

const stop = (event: Event): void => {
  event.preventDefault();
  event.stopImmediatePropagation();
};

/** The handlers of the drag of one kind of grip. */
export interface GripDragHandlers {
  /** The attribute that marks a grip of this kind. */
  attribute: string;
  /** The `<html>` attribute set while a grip is dragged. */
  dragging: string;
  /** A press with the main button on `grip`. */
  press(grip: Element): void;
  /** The pointer moved with the button down. */
  move(x: number, y: number): void;
  /** The button was released (or was found released). */
  release(): void;
  /** Pointer cancelled or the window lost the focus. */
  cancel(): void;
}

/** Installs the listeners; returns what the owner calls when its drag begins and ends. */
export function installGripDrag(
  document: Document,
  window: Window & typeof globalThis,
  handlers: GripDragHandlers,
): { begin(): void; end(): void } {
  const { attribute, dragging } = handlers;
  const onGrip = (event: Event): Element | null => (event.target instanceof Element ? event.target.closest(`[${attribute}]`) : null);
  let swallow = false;
  document.addEventListener("pointerdown", (event) => {
    const grip = onGrip(event);
    if (!grip || ((event as PointerEvent).button ?? 0) !== 0) return;
    // No text selection starts, and no other handler of the page takes the press.
    stop(event);
    handlers.press(grip);
  }, true);
  document.addEventListener("mousedown", (event) => { if (onGrip(event)) event.preventDefault(); }, true);
  document.addEventListener("pointermove", (event) => {
    const { clientX, clientY, buttons } = event as PointerEvent;
    // The button was released where the page heard nothing of it.
    if (buttons === 0) handlers.release();
    else handlers.move(clientX, clientY);
  }, true);
  for (const type of ["pointerup", "mouseup", "dragend"]) document.addEventListener(type, () => handlers.release(), true);
  document.addEventListener("pointercancel", () => handlers.cancel(), true);
  window.addEventListener?.("blur", () => handlers.cancel());
  document.addEventListener("click", (event) => {
    if (!swallow && !onGrip(event)) return;
    swallow = false;
    stop(event);
  }, true);
  document.addEventListener("dblclick", (event) => { if (onGrip(event)) stop(event); }, true);
  return {
    begin: () => document.documentElement?.setAttribute(dragging, "true"),
    end() {
      document.documentElement?.removeAttribute(dragging);
      // The click that follows a release is not a click on the highlight under the pointer.
      swallow = true;
      window.setTimeout(() => { swallow = false; }, 0);
    },
  };
}
