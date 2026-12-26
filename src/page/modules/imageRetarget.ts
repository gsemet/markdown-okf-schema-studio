/**
 * Changing the frames of a thread on a picture, while its popover is open: moving a frame, resizing it
 * with its eight grips, removing it, and drawing new frames on the pictures the thread can take frames
 * on. Every change sends the thread's whole new target to the host, which writes the document; the page
 * shows it until the host answers. The grips, the remove controls and the rectangle being drawn live in
 * a layer after the content, over the saved frames (imageOverlay.ts).
 */

import type { ImageFrame, ImageRetarget, ImageTarget } from "../../core/comments/imageTarget";
import { MAX_IMAGE_FRAMES, sameFrame } from "../../core/comments/imageTarget";
import { MARK, MARKER_ATTRIBUTES } from "./commentPlan";
import type { PageCommentThread } from "./commentThreadData";
import { FRAME, frameOfBox, OUTLINE, pictureUnder } from "./imageOverlay";
import {
  type Area, CONTENT_ID, countedPictures, DRAG, drawnArea, drawnRectangle, frameLimits, isSvgPicture, nativeFrame,
  nativeSize, overlayLayer, PICTURES, placeIn, round, sameImage, shownVariant, type Size, SMALLEST,
} from "./imagePictures";

const HANDLES_LAYER = "data-okf-comment-handles";
/** Around one frame: it holds the grips and the remove control; its value is the place of the frame. */
const HANDLES = "data-okf-frame-handles";
const FRAME_GRIP = "data-okf-frame-grip";
const FRAME_REMOVE = "data-okf-frame-remove";
/** On the box of a frame that can be changed. */
const EDITED = "data-okf-frame-edited";
/** On `<html>` during a drag: the popover then leaves the picture to be seen. */
const DRAGGING = "data-okf-frame-dragging";
const EDITING = "[data-sphinx-preview-editing], [data-sphinx-preview-block-editor]";
const GRIPS = ["nw", "n", "ne", "e", "se", "s", "sw", "w"] as const;
/** The smallest box the grips go around: a smaller frame keeps a middle the pointer can move it by. */
const HANDLED = 24;
/** The edited boxes go over the frames of the other threads, keeping their own order. */
const RAISED = 100000;
const ANSWER_TIMEOUT_MS = 15000;

type Point = { x: number; y: number };

/** The values of a frame once its picture cut it. */
const cut = ({ x, y, width, height }: ImageFrame, native: Size): ImageFrame => {
  const most = frameLimits(native);
  return { x, y, width: round(Math.min(width, most.width - x)), height: round(Math.min(height, most.height - y)) };
};

const within = (value: number, low: number, high: number): number => Math.max(low, Math.min(value, high));

/** One side of a frame after a drag of `by`: where it starts and how long it is. */
function side(
  start: number, length: number, by: number, most: number, shortest: number, near: boolean, far: boolean,
): [number, number] {
  // A side already shorter than the shortest one can only be lengthened.
  const least = Math.min(length, shortest);
  if (near) {
    const end = start + length;
    const from = round(within(start + by, 0, end - least));
    return [from, round(end - from)];
  }
  return far ? [start, round(within(start + length + by, start + least, most) - start)] : [start, length];
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-072
/**
 * The frame `start`, inside a picture of `native` size, after a drag of `by` native pixels: moved when
 * `grip` is empty, else resized on the sides the grip names. It stays inside the picture, and a resize
 * stops at `shortest`.
 */
export function draggedFrame(start: ImageFrame, grip: string, by: Point, native: Size, shortest: Size): ImageFrame {
  const most = frameLimits(native);
  if (grip === "") {
    return {
      x: round(within(start.x + by.x, 0, most.width - start.width)),
      y: round(within(start.y + by.y, 0, most.height - start.height)),
      width: start.width,
      height: start.height,
    };
  }
  const [x, width] = side(start.x, start.width, by.x, most.width, shortest.width, grip.includes("w"), grip.includes("e"));
  const [y, height] = side(start.y, start.height, by.y, most.height, shortest.height, grip.includes("n"), grip.includes("s"));
  return { x, y, width, height };
}

/** A pressed pointer on a frame, on one of its grips, or on a picture to draw on. */
interface Press {
  pointer: number;
  key: string;
  picture: Element;
  native: Size;
  rank: number;
  at: Point;
  /** The pressed point from the corner of the drawn picture (a frame) or of its box (a new frame). */
  from: Point;
  /** The frame being moved or resized; none while a new one is drawn. */
  frame?: { index: number; grip: string; start: ImageFrame };
  dragging: boolean;
}

/** The target the page shows for a thread until the host answers. */
interface Shown {
  key: string;
  /** The stored target it stands for (`signatureOf`). */
  was: string;
  target: ImageTarget;
}

const signatureOf = (thread: PageCommentThread): string =>
  JSON.stringify([thread.target ?? null, thread.targetNotFound === true]);

const framesOf = (thread: PageCommentThread): readonly ImageFrame[] =>
  (thread.target?.kind === "image" && !thread.targetNotFound ? thread.target.frames : []);

const addressOf = (picture: Element): { src: string } | { picture: "svg" } =>
  (isSvgPicture(picture) ? { picture: "svg" } : { src: picture.getAttribute("src") ?? "" });

/** The pictures between the two markers of a thread, as the host counts them. */
function between(document: Document, id: string): Element[] {
  const content = document.getElementById?.(CONTENT_ID);
  if (!content) return [];
  // Compared in code, never put into a selector: the id is file data.
  const [start, end] = MARKER_ATTRIBUTES.map(([, attribute]) => Array.from(content.querySelectorAll(`[${attribute}]`))
    .find((marker) => marker.getAttribute(attribute) === id && !marker.closest("[data-okf-sbs-card]")));
  if (!start || !end) return [];
  // 4: the second follows the first; 2: it precedes it.
  return countedPictures(content).filter((picture) =>
    (start.compareDocumentPosition(picture) & 4) !== 0 && (end.compareDocumentPosition(picture) & 2) !== 0);
}

export function installImageRetarget(
  document: Document,
  window: Window & typeof globalThis,
  deps: {
    /** Absent on a preview that cannot write: nothing is offered. */
    send?: (threadId: string, target: ImageRetarget) => void;
    thread(key: string): PageCommentThread | undefined;
    /** The thread whose popover is open. */
    openId(): string | undefined;
    hidden(): boolean;
    /** Places the threads again, each through `shown`, and keeps the popover. */
    replace(): void;
    /** What a change waits for, or was refused, changed: the popover is painted again. */
    repaint(): void;
  },
): {
  /** The thread as the page shows it: with the changed frames until the host answers. */
  shown(thread: PageCommentThread): PageCommentThread;
  /** Puts the grips and remove controls on the frames of the open thread, or takes them away. */
  paint(): void;
  /** Whether a press or a click on `target` is for the open thread's frames: the popover stays. */
  owns(target: Element): boolean;
  /** Where the open thread's frames are changed: the popover goes beside it. */
  area(): { left: number; top: number; right: number; bottom: number } | undefined;
  /** Drops a drag without sending; false when none was running. */
  cancelDrag(): boolean;
  pending(key: string | undefined): boolean;
  /** Why the last change of the thread was not made. */
  alert(key: string | undefined): string;
  dismiss(): void;
  result(message: { threadId?: unknown; ok?: unknown; reason?: unknown }): boolean;
} {
  let press: Press | undefined;
  let moved: Shown | undefined;
  let pending: { key: string; hostId: string; timer?: number } | undefined;
  let refused: { key: string; reason: string } | undefined;
  let layer: HTMLElement | undefined;
  let rubber: HTMLElement | undefined;
  // The click that ends a drag is not a click.
  let swallow = false;
  const handles = new Map<Element, HTMLElement>();
  const boxOfHandles = new WeakMap<Element, Element>();

  const shown = (thread: PageCommentThread): PageCommentThread => {
    if (!moved || thread.id !== moved.key || signatureOf(thread) !== moved.was) return thread;
    const { targetNotFound: _found, ...rest } = thread;
    return { ...rest, target: moved.target };
  };

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-050
  /** The open thread, as shown, when this preview can change its frames. */
  const editable = (): PageCommentThread | undefined => {
    const key = deps.openId();
    const thread = key === undefined ? undefined : deps.thread(key);
    if (!deps.send || deps.hidden() || !thread || thread.orphaned === true || (thread.target !== undefined && thread.target.kind !== "image")) return undefined;
    return shown(thread);
  };

  const waiting = (): boolean => pending?.timer !== undefined;
  const layerFor = (): HTMLElement => {
    if (!layer || layer.isConnected === false) layer = overlayLayer(document, HANDLES_LAYER);
    return layer;
  };

  /** The box of a frame of the open thread that holds `target`. */
  const ownBox = (target: Element): Element | undefined => {
    const thread = editable();
    const box = thread && framesOf(thread).length > 0 ? target.closest(`[${FRAME}]`) : null;
    return box && box.getAttribute(MARK) === thread!.id ? box : undefined;
  };

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-074
  /** The picture at `target` and its rank, when the open thread can take frames on it. */
  const framable = (target: Element): { picture: Element; rank: number } | undefined => {
    const thread = editable();
    if (!thread) return undefined;
    const outline = target.closest(`[${OUTLINE}]`);
    const picture = outline ? (outline.getAttribute(MARK) === deps.openId() ? pictureUnder(outline) : undefined)
      : target.closest(PICTURES);
    if (!picture || picture.closest(EDITING) || !nativeSize(picture)) return undefined;
    const pictures = between(document, thread.id);
    const rank = pictures.findIndex((one) => sameImage(one, picture)) + 1;
    if (rank < 1) return undefined;
    const stored = thread.target as ImageTarget | undefined;
    if (!stored) return thread.wrapsOnePicture && pictures.length === 1 ? { picture, rank } : undefined;
    // The frames of a found target stay on their picture; one not found is replaced on any of them.
    return thread.targetNotFound || (rank === stored.image && stored.frames.length < MAX_IMAGE_FRAMES)
      ? { picture, rank } : undefined;
  };

  const editing = (): boolean => document.documentElement?.getAttribute("data-sphinx-preview-edit-mode") === "on";

  const owns = (target: Element): boolean => editable() !== undefined
    && (target.closest(`[${HANDLES}]`) !== null || ownBox(target) !== undefined || framable(target) !== undefined);

  const unraise = (box: Element): void => {
    box.removeAttribute(EDITED);
    const style = (box as HTMLElement).style;
    style.setProperty("z-index", String(Number(style.getPropertyValue("z-index")) % RAISED));
  };

  const control = (tag: string, attribute: string, value: string): HTMLElement => {
    const element = document.createElement(tag);
    element.setAttribute(attribute, value);
    return element;
  };

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-072
  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-073
  /** The grips and, unless it is the last frame, the remove control around the box of frame `index`. */
  const putHandles = (box: Element, index: number, count: number): void => {
    const home = layerFor();
    let around = handles.get(box);
    if (!around || around.parentNode !== home) {
      around?.remove();
      around = control("div", HANDLES, String(index));
      for (const grip of GRIPS) around.appendChild(control("span", FRAME_GRIP, grip));
      home.appendChild(around);
      handles.set(box, around);
      boxOfHandles.set(around, box);
    }
    around.setAttribute(HANDLES, String(index));
    let remove = around.querySelector(`[${FRAME_REMOVE}]`);
    if (count < 2) remove?.remove();
    else {
      if (!remove) {
        remove = around.appendChild(control("button", FRAME_REMOVE, "true"));
        remove.setAttribute("type", "button");
        // Pointer only: out of the Tab order.
        remove.setAttribute("tabindex", "-1");
        remove.textContent = "×";
      }
      remove.setAttribute("aria-label", `Remove frame ${index + 1}`);
    }
    const rect = box.getBoundingClientRect();
    const width = Math.max(rect.width, HANDLED);
    const height = Math.max(rect.height, HANDLED);
    placeIn(home, around, {
      left: rect.left - (width - rect.width) / 2, top: rect.top - (height - rect.height) / 2, width, height,
    });
  };

  const paint = (): void => {
    const thread = editable();
    const count = thread ? framesOf(thread).length : 0;
    const wanted = count === 0 ? [] : Array.from(document.querySelectorAll(`[${FRAME}]`)).filter((box) =>
      box.getAttribute(MARK) === deps.openId() && (box as HTMLElement).style.display !== "none"
      && frameOfBox(box) !== undefined && !pictureUnder(box)?.closest(EDITING));
    for (const [box, around] of handles) {
      if (wanted.includes(box)) continue;
      around.remove();
      handles.delete(box);
      unraise(box);
    }
    for (const box of wanted) {
      box.setAttribute(EDITED, "true");
      const style = (box as HTMLElement).style;
      style.setProperty("z-index", String(RAISED + (Number(style.getPropertyValue("z-index")) % RAISED)));
      putHandles(box, frameOfBox(box)!, count);
    }
    if (handles.size === 0 && !rubber) {
      layer?.remove();
      layer = undefined;
    }
  };

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-072
  const area = (): { left: number; top: number; right: number; bottom: number } | undefined => {
    const thread = editable();
    const stored = thread?.target as ImageTarget | undefined;
    if (!thread || (!stored && !thread.wrapsOnePicture)) return undefined;
    const pictures = between(document, thread.id);
    const own = stored && !thread.targetNotFound ? pictures.slice(stored.image - 1, stored.image) : pictures;
    const rects = own.map((picture) => shownVariant(picture).getBoundingClientRect()).filter((rect) => rect.width > 0);
    if (rects.length === 0) return undefined;
    // With room for the remove controls above the picture and a grip below it.
    return {
      left: Math.min(...rects.map((rect) => rect.left)),
      top: Math.min(...rects.map((rect) => rect.top)) - 28,
      right: Math.max(...rects.map((rect) => rect.right)),
      bottom: Math.max(...rects.map((rect) => rect.bottom)) + 8,
    };
  };

  const fail = (reason: string): void => {
    refused = { key: pending!.key, reason };
    moved = undefined;
    deps.replace();
    deps.repaint();
  };

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-072
  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-073
  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-074
  /** Shows the thread with `frames` on `picture`, the picture of rank `rank`, and sends that target. */
  const send = (key: string, picture: Element, native: Size, rank: number, frames: ImageFrame[]): void => {
    const thread = deps.thread(key);
    if (!thread || !deps.send) return;
    const target = { kind: "image" as const, image: rank, ...addressOf(picture), frames };
    const mine = { key, hostId: thread.hostId ?? thread.id, timer: undefined as number | undefined };
    mine.timer = window.setTimeout(() => {
      if (pending !== mine) return;
      mine.timer = undefined;
      fail("No answer from the editor. Nothing changed here: try again.");
    }, ANSWER_TIMEOUT_MS);
    pending = mine;
    refused = undefined;
    moved = { key, was: signatureOf(thread), target };
    deps.send(mine.hostId, { ...target, width: native.width, height: native.height });
    deps.replace();
    deps.repaint();
  };

  /** The click, when one follows a release, comes before this runs. */
  const letClicksThrough = (): void => {
    window.setTimeout(() => { swallow = false; }, 0);
  };

  const clearRubber = (): void => {
    rubber?.remove();
    rubber = undefined;
  };

  const stopDrag = (): void => {
    press = undefined;
    clearRubber();
    document.documentElement?.removeAttribute(DRAGGING);
    // The click that ends a drag is not a click, whether the drag was released or dropped first.
    swallow = true;
  };

  const cancelDrag = (): boolean => {
    if (!press?.dragging) {
      press = undefined;
      return false;
    }
    const changing = press.frame !== undefined;
    stopDrag();
    if (changing) {
      moved = undefined;
      deps.replace();
    } else paint();
    return true;
  };

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-067
  /** The dragged frame where the pointer is now, in the picture's native pixels. */
  const draggedTo = (held: Press, x: number, y: number): ImageFrame | undefined => {
    const drawn = drawnArea(window, held.picture, held.native);
    if (!drawn || drawn.width <= 0 || drawn.height <= 0 || !held.frame) return undefined;
    const scale = { x: held.native.width / drawn.width, y: held.native.height / drawn.height };
    const by = { x: (x - drawn.left - held.from.x) * scale.x, y: (y - drawn.top - held.from.y) * scale.y };
    const shortest = { width: round(SMALLEST * scale.x), height: round(SMALLEST * scale.y) };
    return draggedFrame(held.frame.start, held.frame.grip, by, held.native, shortest);
  };

  /** The rectangle drawn to the pointer, cut to the picture. */
  const drawnTo = (held: Press, x: number, y: number): { drawn: Area; area: Area } | undefined =>
    drawnRectangle(window, held.picture, held.native, held.from, x, y);

  const dragTo = (x: number, y: number): void => {
    const held = press;
    if (!held) return;
    if (!held.dragging) {
      if (Math.abs(x - held.at.x) <= DRAG && Math.abs(y - held.at.y) <= DRAG) return;
      held.dragging = true;
      window.getSelection?.()?.removeAllRanges?.();
      document.documentElement?.setAttribute(DRAGGING, "true");
    }
    if (!held.frame) {
      const found = drawnTo(held, x, y);
      if (!found) return;
      if (!rubber) rubber = layerFor().appendChild(control("div", "data-okf-comment-draft", "true"));
      placeIn(layerFor(), rubber, found.area);
      return;
    }
    const thread = deps.thread(held.key);
    const next = draggedTo(held, x, y);
    const target = thread && shown(thread).target;
    if (!next || target?.kind !== "image") return;
    const frames = target.frames.map((frame, index) => (index === held.frame!.index ? next : frame));
    moved = { key: held.key, was: signatureOf(thread!), target: { ...target, frames } };
    deps.replace();
  };

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-072
  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-074
  const release = (x: number, y: number): void => {
    const held = press;
    if (!held?.dragging) {
      press = undefined;
      return;
    }
    const thread = deps.thread(held.key);
    const found = held.frame ? undefined : drawnTo(held, x, y);
    const last = held.frame ? draggedTo(held, x, y) : undefined;
    stopDrag();
    if (!thread) return;
    if (held.frame) {
      const stored = framesOf(thread);
      moved = undefined;
      // Released where it started: nothing is sent.
      if (!last || sameFrame(last, held.frame.start)) deps.replace();
      else send(held.key, held.picture, held.native, held.rank, stored.map((one, at) => (at === held.frame!.index ? last : one)));
      return;
    }
    const frame = found && found.area.width >= SMALLEST && found.area.height >= SMALLEST
      ? nativeFrame(found, held.native) : undefined;
    // A thread without a found target gets a new one, with this frame alone.
    if (frame) send(held.key, held.picture, held.native, held.rank, [...framesOf(thread), frame]);
    else paint();
  };

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-073
  const remove = (around: Element): void => {
    const box = boxOfHandles.get(around);
    const thread = editable();
    const picture = box && pictureUnder(box);
    const index = box ? frameOfBox(box) : undefined;
    const native = picture && nativeSize(picture);
    if (!thread || !picture || !native || index === undefined || waiting()) return;
    const frames = framesOf(thread);
    if (frames.length < 2 || thread.target?.kind !== "image") return;
    send(thread.id, picture, native, thread.target.image, frames.filter((_frame, at) => at !== index));
  };

  const stop = (event: Event): void => {
    event.preventDefault();
    event.stopImmediatePropagation();
  };

  /** What a press on `target` starts: a change of a frame, a new frame, or nothing. */
  const pressed = (target: Element, event: PointerEvent): Press | undefined => {
    const thread = editable()!;
    const base = { pointer: event.pointerId, key: thread.id, at: { x: event.clientX, y: event.clientY }, dragging: false };
    const around = target.closest(`[${HANDLES}]`);
    const box = around ? boxOfHandles.get(around) : ownBox(target);
    if (box) {
      const picture = pictureUnder(box);
      const index = frameOfBox(box);
      const native = picture && nativeSize(picture);
      const drawn = picture && native ? drawnArea(window, picture, native) : undefined;
      const frame = index === undefined ? undefined : framesOf(thread)[index];
      if (!picture || !native || !drawn || !frame || thread.target?.kind !== "image") return undefined;
      const grip = target.closest(`[${FRAME_GRIP}]`)?.getAttribute(FRAME_GRIP) ?? "";
      return {
        ...base, picture, native, rank: thread.target.image,
        from: { x: event.clientX - drawn.left, y: event.clientY - drawn.top },
        frame: { index: index!, grip, start: cut(frame, native) },
      };
    }
    const found = framable(target)!;
    const rect = found.picture.getBoundingClientRect();
    return {
      ...base, picture: found.picture, native: nativeSize(found.picture)!, rank: found.rank,
      from: { x: event.clientX - rect.left, y: event.clientY - rect.top },
    };
  };

  document.addEventListener("pointerdown", (event: PointerEvent) => {
    swallow = false;
    press = undefined;
    const target = event.target;
    if (!(target instanceof Element) || event.button !== 0 || event.pointerType === "touch"
      || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || !owns(target)) return;
    // Not a press outside the popover, and neither a text selection, a focus change nor an image drag.
    stop(event);
    if (!waiting() && !target.closest(`[${FRAME_REMOVE}]`)) press = pressed(target, event);
  }, true);

  document.addEventListener("pointermove", (event: PointerEvent) => {
    if (!press || event.pointerId !== press.pointer) return;
    // The button was released where the page heard nothing of it.
    if (event.buttons === 0) {
      release(event.clientX, event.clientY);
      letClicksThrough();
    } else {
      event.preventDefault();
      dragTo(event.clientX, event.clientY);
    }
  }, true);

  document.addEventListener("pointerup", (event: PointerEvent) => {
    if (press && event.pointerId === press.pointer) release(event.clientX, event.clientY);
    if (swallow) letClicksThrough();
  }, true);
  document.addEventListener("pointercancel", () => { cancelDrag(); }, true);
  window.addEventListener?.("blur", () => { cancelDrag(); });
  document.addEventListener("dragstart", (event) => { if (press) event.preventDefault(); }, true);

  // A click on a frame of the open thread, or on its own highlighted picture, does not close the
  // popover (Enter and Space still do). A click on a picture that takes frames does nothing; a plain
  // click on a linked one still follows the link in reading mode, and a modified click stays its own.
  const clicked = (event: Event): void => {
    const target = event.target;
    if (swallow) {
      swallow = false;
      stop(event);
      return;
    }
    if (!(target instanceof Element) || !owns(target)) return;
    const around = target.closest(`[${HANDLES}]`);
    const { detail, ctrlKey, metaKey, shiftKey, altKey } = event as MouseEvent;
    // A click of the keyboard counts none: there is no keyboard way to remove a frame.
    if (around && event.type === "click" && detail > 0 && target.closest(`[${FRAME_REMOVE}]`)) remove(around);
    const still = !(ctrlKey || metaKey || shiftKey || altKey) && (editing() || !target.closest("a"));
    if (around || ownBox(target) || target.closest(`[${MARK}]`) || still) stop(event);
  };
  document.addEventListener("click", clicked, true);
  document.addEventListener("dblclick", clicked, true);

  return {
    shown,
    paint,
    owns,
    area,
    cancelDrag,
    pending: (key) => waiting() && pending!.key === key,
    alert: (key) => (refused && refused.key === key ? refused.reason : ""),
    dismiss() {
      refused = undefined;
    },
    result(message) {
      if (!pending || message.threadId !== pending.hostId) return false;
      if (pending.timer !== undefined) window.clearTimeout(pending.timer);
      pending.timer = undefined;
      if (message.ok !== true) {
        fail(typeof message.reason === "string" && message.reason !== ""
          ? message.reason.slice(0, 500) : "The change was not saved.");
        pending = undefined;
        return true;
      }
      // The frames stay as shown until the threads are posted again.
      const thread = deps.thread(pending.key);
      if (thread && moved && signatureOf(thread) === moved.was) {
        thread.target = moved.target;
        delete thread.targetNotFound;
      }
      pending = undefined;
      moved = undefined;
      refused = undefined;
      deps.repaint();
      return true;
    },
  };
}
