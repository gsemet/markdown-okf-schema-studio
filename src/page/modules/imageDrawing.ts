/**
 * Drawing the frames of a comment on a picture (CR 590). A drag on a counted picture of the content,
 * in read and in edit mode, draws a frame and opens the Comment box; further drags on that picture add
 * frames, each with a remove control, up to the most a thread holds. A press without a drag stays what
 * it was: a link, the popover of a commented picture, the editor of edit mode. The frames being drawn
 * live in a layer after the content, like the saved ones (imageOverlay.ts), and go with the box.
 */

import type { ImageFrame, ImageTargetRequest } from "../../core/comments/imageTarget";
import { MAX_IMAGE_FRAMES } from "../../core/comments/imageTarget";
import type { PictureDraft } from "./commentCompose";
import { FRAME, OUTLINE, pictureUnder } from "./imageOverlay";
import {
  type Area, CONTENT_ID, countedPictures, drawnArea, frameArea, inSight, intersect, isSvgPicture, nativeSize,
  onePerPicture, overlayLayer, placeIn, shownVariant, type Size, watchPictures,
} from "./imagePictures";

const DRAFTS_LAYER = "data-okf-comment-drafts";
const DRAFT = "data-okf-comment-draft";
const REMOVE = "data-okf-draft-remove";
const PICTURES = "img, figure.myst-svg-figure > svg[role=\"img\"]";
/** How far a pressed pointer moves, in CSS pixels, before the press is a drag. */
const DRAG = 3;
/** The shortest side a drawn frame keeps, in CSS pixels. */
const SMALLEST = 8;
/** The end line of an element that only says where it starts (a footnote). */
const TO_THE_END = 1_000_000_000;

/** The lines of a picture of a block that is no mapped block (markPictureLines). */
const PICTURE_LINE = "data-okf-picture-line";
const PICTURE_END_LINE = "data-okf-picture-end-line";
const FOOTNOTE_LINE = "data-okf-footnote-line";

interface Anchor {
  attribute: "data-line" | typeof FOOTNOTE_LINE | typeof PICTURE_LINE;
  line: number;
  endLine: number;
}

/** The frames of the comment being written. */
interface Draft {
  picture: Element;
  anchor: Anchor;
  rank: number;
  /** The address the page shows; none for an inline SVG picture. */
  src: string | undefined;
  native: Size;
  frames: ImageFrame[];
}

interface Press {
  pointer: number;
  picture: Element;
  native: Size;
  /** The pressed point, from the corner of the picture, which a scroll moves with it. */
  from: { x: number; y: number };
  at: { x: number; y: number };
  /** The press is on a frame of the open box, not on its picture. */
  onDraft: boolean;
  dragging: boolean;
}

export interface DrawingHooks {
  compose(): {
    openPicture(draft: PictureDraft): boolean;
    pictureChanged(): void;
    dismiss(): void;
    isOpen(): boolean;
  } | undefined;
  /** A thread popover is open. */
  popoverOpen(): boolean;
  busy(): boolean;
}

const round = (value: number): number => Math.round(value * 100) / 100;

const sameImage = (one: Element, other: Element): boolean =>
  (one.closest("picture") ?? one) === (other.closest("picture") ?? other);

/**
 * Whether something stands before the picture on its line of a footnote: the host writes no marker
 * at the start of a footnote's line, so a picture there takes no comment.
 */
function followsText(picture: Element): boolean {
  const paragraph = picture.closest("p");
  for (let node: Node = picture; paragraph && node !== paragraph; node = node.parentNode!) {
    for (let before = node.previousSibling; before; before = before.previousSibling) {
      if (before.nodeName === "BR") return false;
      if (before.nodeType === 1) return true;
      const text = before.textContent ?? "";
      if (before.nodeType === 3 && /\n[ \t]*$/u.test(text)) return false;
      if (before.nodeType === 3 && text.trim()) return true;
    }
  }
  return false;
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-246
const takesFrames = (picture: Element): boolean => Boolean(picture.closest(`#${CONTENT_ID}`))
  && !picture.closest("[data-sphinx-preview-editing]") && onePerPicture([picture]).length === 1
  && (!picture.closest(`[${FOOTNOTE_LINE}]`) || followsText(picture))
  // A rectangle is only drawn where a comment on it can be sent.
  && anchorOf(picture) !== undefined;

/**
 * Where the picture says it is written: the lines of its own block when that is no mapped block,
 * else those of the outermost element around it that says them.
 */
function anchorOf(picture: Element): Anchor | undefined {
  const marked = picture.closest(`[${PICTURE_LINE}]`);
  if (marked) {
    const line = Number(marked.getAttribute(PICTURE_LINE));
    return { attribute: PICTURE_LINE, line, endLine: Number(marked.getAttribute(PICTURE_END_LINE)) };
  }
  let found: Anchor | undefined;
  for (let element: Element | null = picture; element && element.id !== CONTENT_ID; element = element.parentElement) {
    const attribute = element.hasAttribute("data-line") ? "data-line"
      : element.hasAttribute(FOOTNOTE_LINE) ? FOOTNOTE_LINE : undefined;
    if (!attribute) continue;
    const line = Number(element.getAttribute(attribute));
    if (!Number.isSafeInteger(line) || line < 1) continue;
    const end = Number(element.getAttribute("data-end-line"));
    const open = attribute === FOOTNOTE_LINE ? TO_THE_END : line;
    found = { attribute, line, endLine: Number.isSafeInteger(end) && end >= line ? end : open };
  }
  return found;
}

/** The pictures the host tells apart from each other for `anchor`, in the order of the page. */
function picturesOf(document: Document, { attribute, line }: Anchor): Element[] {
  const content = document.getElementById(CONTENT_ID);
  if (!content) return [];
  if (attribute === PICTURE_LINE) {
    return countedPictures(content)
      .filter((one) => one.closest(`[${PICTURE_LINE}]`)?.getAttribute(PICTURE_LINE) === String(line));
  }
  const element = content.querySelector(`[${attribute}="${line}"]`);
  if (!element) return [];
  // The element of a bare picture is the picture itself.
  return element.matches(PICTURES) ? [element] : countedPictures(element);
}

function nameOf(picture: Element): string {
  if (isSvgPicture(picture)) return picture.getAttribute("aria-label") || "the SVG picture";
  const alt = picture.getAttribute("alt")?.trim();
  if (alt) return alt;
  const file = (picture.getAttribute("src") ?? "").split(/[?#]/u)[0]!.split("/").at(-1) ?? "";
  try {
    return decodeURIComponent(file) || "the picture";
  } catch {
    return file;
  }
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-249
export function installImageDrawing(document: Document, window: Window & typeof globalThis, hooks: DrawingHooks): void {
  let draft: Draft | undefined;
  let press: Press | undefined;
  let layer: HTMLElement | undefined;
  let rubber: HTMLElement | undefined;
  let stop: (() => void) | undefined;
  // The click that ends a drag is not a click.
  let swallow = false;
  // A drag drew one frame more than a thread holds.
  let full = false;

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-230
  const hidden = (): boolean => document.documentElement.getAttribute("data-okf-show-comments") === "false"
    || document.documentElement.getAttribute("data-sphinx-preview-comments") === "off";

  /** The picture of the open box, found again after a patch of the page. */
  const drafted = (): Element | undefined => {
    if (!draft) return undefined;
    if (draft.picture.isConnected === false) {
      const picture = picturesOf(document, draft.anchor)[draft.rank - 1];
      if (picture) draft.picture = picture;
    }
    return shownVariant(draft.picture);
  };

  const layerFor = (): HTMLElement => {
    if (!layer || layer.isConnected === false) layer = overlayLayer(document, DRAFTS_LAYER);
    return layer;
  };

  const boxFor = (area: Area): HTMLElement => {
    const box = document.createElement("div");
    box.setAttribute(DRAFT, "true");
    layerFor().appendChild(box);
    placeIn(layerFor(), box, area);
    return box;
  };

  const draw = (): void => {
    for (const box of Array.from(layer?.querySelectorAll(`[${DRAFT}]`) ?? [])) {
      if (box !== rubber) box.remove();
    }
    const picture = drafted();
    const area = picture ? drawnArea(window, picture, draft!.native) : undefined;
    if (!picture || !area) return;
    const sight = inSight(window, picture, area);
    draft!.frames.forEach((frame, index) => {
      const shown = intersect(frameArea(area, draft!.native, frame), sight);
      if (shown.width <= 0 || shown.height <= 0) return;
      const remove = document.createElement("button");
      remove.setAttribute("type", "button");
      remove.setAttribute(REMOVE, String(index));
      remove.setAttribute("aria-label", `Remove frame ${index + 1}`);
      remove.textContent = "×";
      boxFor(shown).appendChild(remove);
    });
  };

  /** Takes the layer away when it holds nothing. */
  const tidy = (): void => {
    rubber?.remove();
    rubber = undefined;
    if (draft) return;
    layer?.remove();
    layer = undefined;
  };

  const drop = (): void => {
    draft = undefined;
    full = false;
    stop?.();
    stop = undefined;
    tidy();
  };

  const quote = (): string => {
    const count = draft?.frames.length ?? 0;
    const frames = count === 0 ? "No frame" : `${count} frame${count === 1 ? "" : "s"}`;
    const most = full ? ` (at most ${MAX_IMAGE_FRAMES})` : "";
    return draft ? `${frames} on ${nameOf(draft.picture)}${most}` : "";
  };

  const target = (): ImageTargetRequest | undefined => {
    if (!draft || draft.frames.length === 0) return undefined;
    const { rank, anchor, src, native, frames } = draft;
    return {
      kind: "image",
      image: rank,
      line: anchor.line,
      endLine: anchor.endLine,
      ...(src === undefined ? { picture: "svg" as const } : { src }),
      width: native.width,
      height: native.height,
      frames: frames.map((frame) => ({ ...frame })),
    };
  };

  let last = { left: 0, top: 0, right: 0, bottom: 0 };
  const live = (): typeof last => {
    const picture = drafted();
    if (picture && picture.isConnected !== false) {
      const { left, top, right, bottom } = picture.getBoundingClientRect();
      last = { left, top, right, bottom };
    }
    return last;
  };

  const add = (from: Press, frame: ImageFrame): void => {
    const compose = hooks.compose();
    if (!compose) return;
    if (draft && compose.isOpen()) {
      full = draft.frames.length >= MAX_IMAGE_FRAMES;
      if (!full) draft.frames.push(frame);
      draw();
      compose.pictureChanged();
      return;
    }
    const anchor = anchorOf(from.picture);
    const rank = anchor ? picturesOf(document, anchor).findIndex((one) => sameImage(one, from.picture)) + 1 : 0;
    if (!anchor || rank < 1) return;
    const svg = isSvgPicture(from.picture);
    draft = {
      picture: from.picture, anchor, rank, native: from.native, frames: [frame],
      src: svg ? undefined : from.picture.getAttribute("src") ?? "",
    };
    const opened = compose.openPicture({
      selection: { kind: "block", line: anchor.line, endLine: anchor.endLine },
      quote, live, target, closed: drop,
    });
    if (!opened) {
      draft = undefined;
      return;
    }
    stop = watchPictures(document, window, draw);
    draw();
  };

  /** The dragged rectangle, cut to what of the picture is drawn and in sight. */
  const dragged = (from: Press, x: number, y: number): { drawn: Area; area: Area } | undefined => {
    const drawn = drawnArea(window, from.picture, from.native);
    if (!drawn || drawn.width <= 0 || drawn.height <= 0) return undefined;
    const rect = from.picture.getBoundingClientRect();
    const start = { x: rect.left + from.from.x, y: rect.top + from.from.y };
    const area = intersect(
      { left: Math.min(start.x, x), top: Math.min(start.y, y), width: Math.abs(x - start.x), height: Math.abs(y - start.y) },
      intersect(inSight(window, from.picture, drawn), rect),
    );
    return { drawn, area };
  };

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-247
  const toNative = ({ drawn, area }: { drawn: Area; area: Area }, native: Size): ImageFrame | undefined => {
    const clamp = (value: number, most: number): number => Math.max(0, Math.min(round(value), most));
    const x = clamp(((area.left - drawn.left) * native.width) / drawn.width, native.width);
    const y = clamp(((area.top - drawn.top) * native.height) / drawn.height, native.height);
    const right = clamp(((area.left + area.width - drawn.left) * native.width) / drawn.width, native.width);
    const bottom = clamp(((area.top + area.height - drawn.top) * native.height) / drawn.height, native.height);
    const frame = { x, y, width: round(right - x), height: round(bottom - y) };
    return frame.width > 0 && frame.height > 0 ? frame : undefined;
  };

  document.addEventListener("pointerdown", (event: PointerEvent) => {
    swallow = false;
    press = undefined;
    const pressed = event.target;
    if (!(pressed instanceof Element) || event.button !== 0 || event.pointerType === "touch"
      || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || hidden()) return;
    if (pressed.closest(`[${REMOVE}]`)) {
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    const compose = hooks.compose();
    if (!compose) return;
    const onDraft = pressed.closest(`[${DRAFT}]`) !== null;
    const saved = pressed.closest(`[${FRAME}], [${OUTLINE}]`);
    const picture = onDraft ? drafted()
      : saved ? (hooks.popoverOpen() ? undefined : pictureUnder(saved))
        : pressed.closest(PICTURES) ?? undefined;
    if (!picture || !takesFrames(picture)) return;
    const composing = compose.isOpen();
    // While the box is open, only its own picture takes another frame.
    if (composing && !(draft && sameImage(picture, draft.picture))) {
      event.preventDefault();
      return;
    }
    if (!composing && hooks.busy()) return;
    const native = nativeSize(picture);
    if (!native) return;
    // Not a press outside the box, and neither a text selection nor the drag of the image.
    if (composing) event.stopImmediatePropagation();
    event.preventDefault();
    const rect = picture.getBoundingClientRect();
    press = {
      pointer: event.pointerId, picture, native, onDraft, dragging: false,
      from: { x: event.clientX - rect.left, y: event.clientY - rect.top },
      at: { x: event.clientX, y: event.clientY },
    };
  }, true);

  document.addEventListener("pointermove", (event: PointerEvent) => {
    if (!press || event.pointerId !== press.pointer) return;
    if (event.buttons === 0) {
      press = undefined;
      tidy();
      return;
    }
    if (!press.dragging) {
      if (Math.abs(event.clientX - press.at.x) <= DRAG && Math.abs(event.clientY - press.at.y) <= DRAG) return;
      // A popover that asks about its draft stayed open under the press: no frame then.
      if (hooks.popoverOpen() && !hooks.compose()?.isOpen()) {
        press = undefined;
        return;
      }
      press.dragging = true;
      swallow = true;
      window.getSelection?.()?.removeAllRanges?.();
    }
    event.preventDefault();
    const found = dragged(press, event.clientX, event.clientY);
    if (!found) return;
    if (!rubber) rubber = boxFor(found.area);
    else placeIn(layerFor(), rubber, found.area);
  }, true);

  document.addEventListener("pointerup", (event: PointerEvent) => {
    // The click, when there is one, comes before this runs.
    if (swallow) window.setTimeout(() => { swallow = false; }, 0);
    const from = press;
    if (!from || event.pointerId !== from.pointer) return;
    press = undefined;
    const found = from.dragging ? dragged(from, event.clientX, event.clientY) : undefined;
    tidy();
    if (!from.dragging) {
      // A click on the picture of the open box is a press outside it, as anywhere else.
      if (!from.onDraft && hooks.compose()?.isOpen()) hooks.compose()!.dismiss();
      return;
    }
    if (!found || found.area.width < SMALLEST || found.area.height < SMALLEST) return;
    const frame = toNative(found, from.native);
    if (frame) add(from, frame);
  }, true);

  document.addEventListener("pointercancel", () => {
    press = undefined;
    tidy();
  }, true);

  document.addEventListener("dragstart", (event) => {
    if (press) event.preventDefault();
  }, true);

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !press?.dragging) return;
    press = undefined;
    tidy();
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);

  document.addEventListener("click", (event) => {
    const remove = draft && event.target instanceof Element ? event.target.closest(`[${REMOVE}]`) : null;
    if (remove) {
      event.preventDefault();
      event.stopImmediatePropagation();
      draft!.frames.splice(Number(remove.getAttribute(REMOVE)), 1);
      full = false;
      draw();
      hooks.compose()?.pictureChanged();
      return;
    }
    if (!swallow) return;
    swallow = false;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);
}
