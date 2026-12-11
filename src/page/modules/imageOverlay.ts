/**
 * The frames of the saved threads, drawn over their pictures (CR 590). The boxes live in a layer after
 * the content: no picture changes size or place, and a copy or an export of the content sees none.
 * A box carries the attribute of a highlight, so a press, Enter and the popover work on it as on one.
 * A picture whose thread has no frame to show (target not found, no native size, a frame wholly
 * outside a smaller picture) gets a box around it, drawn as the outline of a commented image.
 */

import type { ImageFrame } from "../../core/comments/imageTarget";
import { MARK } from "./commentPlan";
import {
  type Area, drawnArea, frameArea, inSight, intersect, isShown, nativeSize, overlayLayer, placeIn,
  shownVariant, watchPictures,
} from "./imagePictures";

const FRAMES_LAYER = "data-okf-comment-frames";
export const FRAME = "data-okf-comment-frame";
export const OUTLINE = "data-okf-comment-outline";
const RESOLVED = "data-okf-comment-resolved";

/** One thread's frames on its picture; no frame: each picture is only outlined. */
export interface FramedThread {
  id: string;
  resolved: boolean;
  comments: number;
  pictures: readonly Element[];
  frames: readonly ImageFrame[];
}

const pictureOfBox = new WeakMap<Element, Element>();
const frameOfBoxes = new WeakMap<Element, number>();
/** The picture a box of the layer is drawn over. */
export const pictureUnder = (box: Element): Element | undefined => pictureOfBox.get(box);
/** The place, among the frames of its thread, of the frame a box draws; none for an outline. */
export const frameOfBox = (box: Element): number | undefined => frameOfBoxes.get(box);

interface Wanted {
  key: string;
  thread: FramedThread;
  picture: Element;
  /** `undefined`: the picture is not shown now. */
  area: Area | undefined;
  outline: boolean;
  frame?: number;
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-250
export function createImageOverlay(
  document: Document,
  window: Window & typeof globalThis,
  paintBox: (box: Element) => void,
  /** Hears that the boxes were drawn again. */
  drawn: () => void = () => {},
): { update(threads: readonly FramedThread[]): void; boxes(): Element[] } {
  let shown: readonly FramedThread[] = [];
  let layer: HTMLElement | undefined;
  let stop: (() => void) | undefined;
  const boxes = new Map<string, HTMLElement>();

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-251
  /** The boxes of one thread on one picture: its frames in sight, and the outline when one is due. */
  const boxesOf = (thread: FramedThread, original: Element, index: number): Wanted[] => {
    const picture = shownVariant(original);
    const out: Wanted[] = [];
    const add = (name: string, area: Area | undefined, outline: boolean, frame?: number): void => {
      const key = `${thread.id}\n${index}\n${name}`;
      out.push({ key, thread, picture, area, outline, ...(frame === undefined ? {} : { frame }) });
    };
    const visible = isShown(picture);
    const border = (): Area | undefined => {
      if (!visible) return undefined;
      const rect = picture.getBoundingClientRect();
      return inSight(window, picture, { left: rect.left, top: rect.top, width: rect.width, height: rect.height });
    };
    if (thread.frames.length === 0) {
      add("outline", border(), true);
      return out;
    }
    const native = nativeSize(picture);
    // A picture still loading shows nothing yet; one that failed keeps the outline.
    if (!native) {
      if ((picture as HTMLImageElement).complete !== false) add("outline", border(), true);
      return out;
    }
    const area = visible ? drawnArea(window, picture, native) : undefined;
    const sight = area ? inSight(window, picture, area) : undefined;
    let outside = false;
    thread.frames.forEach((frame, at) => {
      // A frame is cut to a picture that became smaller; wholly outside it, it is not drawn.
      if (frame.x >= native.width || frame.y >= native.height) {
        outside = true;
        return;
      }
      const shownPart = area && sight ? intersect(frameArea(area, native, frame), sight) : undefined;
      add(String(at), shownPart && shownPart.width > 0 && shownPart.height > 0 ? shownPart : undefined, false, at);
    });
    if (outside) add("outline", border(), true);
    return out;
  };

  const draw = (): void => {
    const wanted = shown.flatMap((thread) => thread.pictures.flatMap((picture, index) => boxesOf(thread, picture, index)));
    const kept = new Set(wanted.map((entry) => entry.key));
    for (const [key, box] of boxes) {
      if (kept.has(key)) continue;
      box.remove();
      boxes.delete(key);
    }
    if (wanted.length === 0) {
      layer?.remove();
      layer = undefined;
      drawn();
      return;
    }
    // A patch of the page can have taken the layer away with the container around the content.
    if (!layer || layer.isConnected === false) {
      layer = overlayLayer(document, FRAMES_LAYER);
      boxes.clear();
    }
    // The smaller of two frames that overlap is on top, so a press there opens its thread.
    const size = (entry: Wanted): number => entry.outline ? Infinity : (entry.area?.width ?? 0) * (entry.area?.height ?? 0);
    const rank = new Map([...wanted].sort((a, b) => size(b) - size(a)).map((entry, index) => [entry.key, index + 1]));
    for (const entry of wanted) {
      let box = boxes.get(entry.key);
      if (!box) {
        box = document.createElement("div");
        box.setAttribute(entry.outline ? OUTLINE : FRAME, "true");
        layer.appendChild(box);
        boxes.set(entry.key, box);
      }
      pictureOfBox.set(box, entry.picture);
      if (entry.frame !== undefined) frameOfBoxes.set(box, entry.frame);
      const { id, resolved, comments } = entry.thread;
      if (box.getAttribute(MARK) !== id) box.setAttribute(MARK, id);
      if (resolved) box.setAttribute(RESOLVED, "true");
      else box.removeAttribute(RESOLVED);
      box.setAttribute("aria-label", `Comment thread, ${comments} comment${comments === 1 ? "" : "s"}`);
      box.style.setProperty("z-index", String(rank.get(entry.key)));
      if (entry.area) {
        box.style.removeProperty("display");
        placeIn(layer, box, entry.area);
      } else {
        box.style.setProperty("display", "none");
      }
      paintBox(box);
    }
    drawn();
  };

  return {
    update(threads) {
      shown = threads;
      if (threads.length > 0) stop ??= watchPictures(document, window, draw);
      else {
        stop?.();
        stop = undefined;
      }
      draw();
    },
    boxes: () => [...boxes.values()],
  };
}
