/**
 * Picking a box, an arrow or a group of a drawn Mermaid diagram to comment it (CR 698, CR 731). The
 * drawing is an image: the element under the pointer comes from diagramHit.ts, and the outline and
 * the buttons are drawn after the content, so the picture, a Markdown copy and an HTML export carry
 * none of them. In reading mode this module decides every click on such a diagram, on a highlight too:
 * the element under the pointer opens its thread, or is picked and shows "Comment" (and "Set target"
 * when the thread of the popover can take it). The drawing of a file is inside a link to it: a pick
 * or a thread keeps the file closed, and Ctrl or Cmd click opens it, through a highlight too. Its
 * listeners come before the ones of the comment box and of the threads: install it first.
 */

import { type DiagramTarget, diagramTargetOf } from "../../core/comments/diagramTarget";
import type { ElementKind } from "../../core/comments/diagramSource";
import type { PictureDraft } from "./commentCompose";
import { BOX } from "./commentBoxView";
import { linesRect, type Rect } from "./commentEditorParts";
import { MARK } from "./commentPlan";
import type { PageCommentThread } from "./commentThreadData";
import { diagramsBetween, diagramsIn, sidesOf } from "./diagramElements";
import { createDiagramHits, elementQuote, type Spot, spotRect } from "./diagramHit";
import { placeOverElement } from "./diagramOverlay";
import { createElementSetTarget, ELEMENT_RETARGET } from "./diagramSetTarget";
import { CONTENT_ID, DRAG, overlayLayer, watchPictures } from "./imagePictures";

const LAYER = "data-okf-comment-pick";
const OUTLINE = "data-okf-comment-pick-outline";
const STATE = "data-okf-comment-pick-state";
const CREATE = "data-okf-comment-create";
const OWN_BUTTON = `[${CREATE}="element"]`;
/** On a highlight of an element (diagramOverlay.ts). */
const HIGHLIGHT = "[data-okf-comment-element]";
// The Comment button: how high above the element it sits, and how wide it is.
const ABOVE = 32;
const WIDTH = 90;

/** An element the reader picked, or the one the open comment box is about. */
interface Picked {
  line: number;
  endLine: number;
  target: DiagramTarget;
  quote: string;
  diagram?: Element;
  /** Where it stands now; none while its diagram is not drawn. */
  spot?: Spot | undefined;
  /** Picked on the second drawing of the element: the button and the box stay beside it. */
  lower?: boolean | undefined;
  revision?: number;
}

export interface DiagramPick {
  /** The box of a kept text on an element, after a reload or once comments show again. */
  restore(
    kept: DiagramTarget, located: DiagramTarget, now: { line: number; endLine: number }, quote: string,
  ): PictureDraft<DiagramTarget>;
  pending(key: string | undefined): boolean;
  /** Feeds a `previewCommentResult` of a retarget; true when it answered "Set target". */
  result(message: { threadId?: unknown; ok?: unknown; reason?: unknown }): boolean;
}

export function installDiagramPick(
  document: Document,
  window: Window & typeof globalThis,
  hooks: {
    editing(): boolean;
    /** A block editor, a save in flight, a block selection or a read-only Studio: no new comment then. */
    busy(): boolean;
    revision(): number;
    compose(): { openPicture(draft: PictureDraft<DiagramTarget>): boolean; isOpen(): boolean; reposition(): void } | undefined;
    threads(): {
      threadOn(diagram: Element, element: ElementKind, name: string): string | undefined;
      /** The thread of that key; without one, the thread of the open popover. */
      threadFor(key?: string): PageCommentThread | undefined;
      openThread(id: string): boolean;
    };
    /** Shows the source line of a block, as a click on it does. */
    reveal(block: Element): void;
    send(threadId: string, target: DiagramTarget): void;
  },
): DiagramPick {
  const hits = createDiagramHits(document, window);
  let hover: Spot | undefined;
  let pick: Picked | undefined;
  let boxed: Picked | undefined;
  let pressed: { x: number; y: number; thread: string | undefined } | undefined;
  let moved: { target: Element; x: number; y: number } | undefined;
  let button: HTMLElement | undefined;
  let layer: HTMLElement | undefined;
  let stop: (() => void) | undefined;
  const outlines = new Map<string, HTMLElement>();

  const setTarget = createElementSetTarget(document, window, hooks.send, () => { pick = undefined; paint(); });

  const hidden = (): boolean => {
    const root = document.documentElement;
    return root?.getAttribute("data-sphinx-preview-comments") === "off"
      || root?.getAttribute("data-okf-show-comments") === "false";
  };
  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-091
  const offered = (): boolean => !hooks.editing() && !hooks.busy() && !hidden() && hooks.compose()?.isOpen() === false;
  const content = (): HTMLElement | null => document.getElementById?.(CONTENT_ID) ?? null;
  const lineOf = (element: Element): number => Number(element.closest("[data-line]")?.getAttribute("data-line"));
  const threadOn = (spot: Spot): string | undefined =>
    hooks.threads().threadOn(spot.diagram, spot.element.element, spot.element.name);
  const textSelected = (): boolean => {
    const selection = window.getSelection?.();
    return !!selection && !selection.isCollapsed && selection.toString().trim() !== "";
  };

  /** The diagram of the document the pointer is on: on its picture, or on a highlight over it. */
  const diagramUnder = (target: Element, x: number, y: number): Element | undefined => {
    let image: Element | undefined = target.matches("img") ? target : undefined;
    if (!image && target.closest(HIGHLIGHT)) {
      image = document.elementsFromPoint?.(x, y).find((element) => element.matches(".myst-diagram img"));
    }
    const diagram = image?.closest(".myst-diagram") ?? undefined;
    return diagram && diagramsIn(diagram)[0] === diagram ? diagram : undefined;
  };

  /** Where a picked element stands now, its diagram found again after a patch of the page. */
  const locate = (entry: Picked): Spot | undefined => {
    const root = content();
    const near = entry.diagram?.isConnected ? [entry.diagram] : (root ? diagramsIn(root) : [])
      .filter((diagram) => lineOf(diagram) >= entry.line && lineOf(diagram) <= entry.endLine);
    for (const diagram of near) {
      const spot = hits.named(diagram, entry.target, entry.lower);
      if (!spot) continue;
      entry.diagram = diagram;
      return spot;
    }
    return undefined;
  };

  const rectOf = (entry: Picked, spot: Spot | undefined): Rect =>
    spot ? spotRect(spot) : linesRect(document, entry.line, entry.endLine)();
  const rectNow = (entry: Picked): Rect => {
    entry.spot = locate(entry);
    return rectOf(entry, entry.spot);
  };

  /** Outlines the element of the spot, on both drawings of a participant. */
  const outline = (state: string, spot: Spot | undefined): void => {
    const sides = spot ? sidesOf(spot.found) : [];
    for (const [side, key] of [state, `${state} twin`].entries()) {
      let box = outlines.get(key);
      const found = sides[side];
      if (box && (!found || box.getAttribute(OUTLINE) !== spot!.element.element)) {
        box.remove();
        outlines.delete(key);
        box = undefined;
      }
      if (!spot || !found || !layer) continue;
      if (!box) {
        box = document.createElement("div");
        box.setAttribute(OUTLINE, spot.element.element);
        box.setAttribute(STATE, state);
        layer.appendChild(box);
        outlines.set(key, box);
      }
      placeOverElement(document, layer, box, spot.drawing, found, spot.fit);
    }
  };

  /** Where the Comment button of an element standing at `rect` sits. */
  const buttonPlace = (rect: Rect): { left: number; top: number } => {
    const width = window.innerWidth || 800;
    const height = window.innerHeight || 600;
    const left = Math.max(8, Math.min(rect.right - WIDTH / 2, width - WIDTH - 8));
    const above = rect.top - ABOVE;
    return { left, top: Math.max(8, Math.min(above >= 8 ? above : rect.bottom + 6, height - 48)) };
  };

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-012
  const paintButton = (): void => {
    if (!pick?.spot) {
      button?.remove();
      button = undefined;
      return;
    }
    if (!button) {
      button = document.createElement("button");
      button.setAttribute("type", "button");
      button.setAttribute(CREATE, "element");
      button.setAttribute("aria-label", "Add a comment on this element");
      button.setAttribute("aria-keyshortcuts", "Control+Alt+M Meta+Alt+M");
      button.textContent = "Comment";
      document.body.appendChild(button);
    }
    const { left, top } = buttonPlace(spotRect(pick.spot));
    button.style.setProperty("left", `${left}px`);
    button.style.setProperty("top", `${top}px`);
  };

  const paint = (): void => {
    paintButton();
    setTarget.paint();
    if (!hover && !pick && !boxed && !setTarget.shown()) {
      outlines.clear();
      layer?.remove();
      layer = undefined;
      stop?.();
      stop = undefined;
      window.removeEventListener?.("scroll", repaint);
      return;
    }
    // A patch of the page can have taken the layer away with the container around the content.
    if (!layer || layer.isConnected === false) {
      layer = overlayLayer(document, LAYER);
      outlines.clear();
    }
    if (!stop) {
      stop = watchPictures(document, window, repaint);
      window.addEventListener?.("scroll", repaint, { passive: true });
    }
    outline("hover", hover);
    outline("picked", pick?.spot ?? boxed?.spot);
  };

  const drop = (): void => {
    hover = undefined;
    pick = undefined;
    setTarget.drop();
    paint();
  };

  // Something moved or changed: a new drawing, a new render or the edit mode takes the pick away.
  function repaint(): void {
    if (pick) {
      const before = pick.spot?.drawn;
      pick.spot = locate(pick);
      if (!pick.spot || pick.spot.drawn !== before || pick.revision !== hooks.revision() || !offered()
        || threadOn(pick.spot) !== undefined) {
        pick = undefined;
        setTarget.drop();
      }
    }
    if (hover) {
      hover = offered() && hover.diagram.isConnected
        ? hits.named(hover.diagram, diagramTargetOf(hover.element, 1), hover.lower) : undefined;
    }
    if (boxed) boxed.spot = locate(boxed);
    paint();
    if (boxed) hooks.compose()?.reposition();
  }

  const draftOf = (entry: Picked, kept: DiagramTarget): PictureDraft<DiagramTarget> => ({
    selection: { kind: "block", line: entry.line, endLine: entry.endLine },
    quote: () => entry.quote,
    live: () => rectNow(entry),
    target: () => kept,
    closed: () => {
      if (boxed === entry) boxed = undefined;
      paint();
    },
  });

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-091
  const openBox = (): void => {
    const entry = pick;
    const compose = hooks.compose();
    if (!entry || !compose || !offered() || !compose.openPicture(draftOf(entry, entry.target))) return;
    boxed = entry;
    pick = undefined;
    hover = undefined;
    setTarget.drop();
    paint();
  };

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-092
  /** Offers "Set target" for the picked element to the thread of the popover, when it can take it. */
  const offerTarget = (entry: Picked, diagram: Element, open: string | undefined): void => {
    const thread = hooks.threads().threadFor() ?? (open === undefined ? undefined : hooks.threads().threadFor(open));
    const root = content();
    if (!thread || !root || thread.orphaned === true
      || (thread.target ? thread.target.kind !== "diagram" : !thread.wrapsOneDiagram)) return;
    const hostId = thread.hostId ?? thread.id;
    const rank = diagramsBetween(root, hostId).indexOf(diagram) + 1;
    if (rank <= 0) return;
    // Read apart from the pick's own record, which tells a new drawing from the one that was picked.
    const place = (): { left: number; top: number } => buttonPlace(rectOf(entry, locate(entry)));
    setTarget.offer({ key: thread.id, hostId, target: { ...entry.target, diagram: rank }, place });
  };

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-010
  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-091
  const press = (event: MouseEvent, target: Element): void => {
    const before = pressed;
    drop();
    const diagram = diagramUnder(target, event.clientX, event.clientY);
    const halt = (): void => {
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    const file = diagram?.closest("a.myst-diagram-file");
    // @implements_req SwRS-MDOKFSTUDIO-DIAG-036
    if (file && (event.ctrlKey || event.metaKey)) {
      // A highlight stands above the link: the click is passed on to it.
      if (!target.closest(HIGHLIGHT)) return;
      halt();
      const { ctrlKey, metaKey } = event;
      file.dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true, ctrlKey, metaKey }));
      return;
    }
    // A drag or a Shift click selects text; it picks nothing.
    if (!diagram || !offered() || event.shiftKey
      || (before && Math.hypot(event.clientX - before.x, event.clientY - before.y) > DRAG)) return;
    const spot = hits.at(diagram, event.clientX, event.clientY);
    const block = diagram.closest("[data-line]");
    const root = content();
    if (!spot || !block || !root) return;
    const highlight = target.closest(HIGHLIGHT);
    const thread = threadOn(spot);
    if (thread !== undefined) {
      // Its own highlight opens it, as any highlight does.
      if (highlight?.getAttribute(MARK) === thread) return;
      halt();
      if (hooks.threads().threadFor()?.id !== thread) hooks.threads().openThread(thread);
      return;
    }
    // A press on a picture leaves an earlier selection standing: the pick replaces it.
    if (textSelected()) window.getSelection?.()?.removeAllRanges();
    // On the highlight of another element the click must not open its thread, and on the drawing of a
    // file it must not open the file; it still reveals.
    if (highlight || file) {
      halt();
      hooks.reveal(block);
    }
    let top = diagram;
    while (top.parentElement && top.parentElement !== root) top = top.parentElement;
    const line = lineOf(diagram);
    const endLine = Math.max(line, Number(block.getAttribute("data-end-line")) || line);
    pick = {
      line, endLine, diagram, spot, lower: spot.lower, revision: hooks.revision(), quote: elementQuote(spot.element),
      target: diagramTargetOf(spot.element, diagramsIn(top).indexOf(diagram) + 1),
    };
    offerTarget(pick, diagram, before?.thread);
    paint();
  };

  const move = (): void => {
    const last = moved;
    moved = undefined;
    if (!last) return;
    const diagram = offered() ? diagramUnder(last.target, last.x, last.y) : undefined;
    const spot = diagram ? hits.at(diagram, last.x, last.y) : undefined;
    const same = spot && pick?.spot && spot.diagram === pick.spot.diagram && spot.element.offset === pick.spot.element.offset;
    const next = spot && !same && threadOn(spot) === undefined ? spot : undefined;
    if (!next && !hover) return;
    hover = next;
    paint();
  };

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-091
  document.addEventListener("pointermove", (event) => {
    if (!(event.target instanceof Element)) return;
    const asked = moved !== undefined;
    // A pressed pointer is a drag: it shows no outline.
    moved = event.buttons ? undefined : { target: event.target, x: event.clientX, y: event.clientY };
    if (!moved && hover) {
      hover = undefined;
      paint();
    }
    if (!asked && moved) window.requestAnimationFrame?.(move);
  }, { capture: true, passive: true } as AddEventListenerOptions);
  document.addEventListener("pointerout", (event) => {
    if ((event as PointerEvent).relatedTarget) return;
    moved = undefined;
    if (!hover) return;
    hover = undefined;
    paint();
  }, true);
  document.addEventListener("pointerdown", (event) => {
    const target = event.target;
    pressed = { x: event.clientX, y: event.clientY, thread: hooks.threads().threadFor()?.id };
    if (!(target instanceof Element) || !target.closest(`${ELEMENT_RETARGET}, ${OWN_BUTTON}`)) setTarget.dismiss();
  }, true);
  document.addEventListener("click", (event) => {
    const target = event.target;
    if (!(target instanceof Element) || target.closest(`[${BOX}]`)) return;
    const own = target.closest(`${ELEMENT_RETARGET}, ${OWN_BUTTON}`);
    if (!own) {
      press(event, target);
      return;
    }
    event.preventDefault();
    event.stopImmediatePropagation();
    if (own.matches(OWN_BUTTON)) openBox();
    else if (target.closest("button")) setTarget.press();
  }, true);
  document.addEventListener("selectionchange", () => {
    if ((hover || pick) && textSelected()) drop();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      // The open box answers Escape itself, and keeps its outline until it closes.
      if (hover || pick || setTarget.shown()) drop();
      return;
    }
    const target = event.target;
    const isM = event.key === "m" || event.key === "M" || event.code === "KeyM";
    if (!pick || !isM || !(event.metaKey || event.ctrlKey) || !event.altKey || event.shiftKey
      || (target instanceof Element && target.matches("input, textarea"))) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    openBox();
  }, true);

  return {
    // @implements_req SwRS-MDOKFSTUDIO-REVIEW-085
    restore(kept, located, now, quote) {
      const entry: Picked = { ...now, target: located, quote };
      entry.spot = locate(entry);
      boxed = entry;
      // The box is shown once the caller has it: the outline follows at the next frame.
      window.requestAnimationFrame?.(repaint);
      return draftOf(entry, kept);
    },
    pending: (key) => setTarget.pending(key),
    result: (message) => setTarget.result(message),
  };
}
