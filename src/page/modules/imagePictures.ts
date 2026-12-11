/**
 * The pictures of the rendered content that a frame comment counts, and where their native pixels sit
 * on the screen (CR 590). The host counts the same pictures in the source
 * (core/comments/shownPictures.ts): an `<img>` and a drawn inline SVG picture, a themed `<picture>`
 * once, none of the properties table, of included content, of a diagram or of a comment.
 */

import type { ImageFrame } from "../../core/comments/imageTarget";

export const CONTENT_ID = "sphinx-myst-preview-content";
const SVG_PICTURE = "figure.myst-svg-figure > svg[role=\"img\"]";
/** The elements that are pictures. */
export const PICTURES = `img, ${SVG_PICTURE}`;
/** How far a pressed pointer moves, in CSS pixels, before the press is a drag. */
export const DRAG = 3;
/** The shortest side a drawn frame keeps, in CSS pixels. */
export const SMALLEST = 8;
const NOT_COUNTED = "[data-okf-properties], [data-sphinx-preview-included], [data-okf-comment-popover], "
  + "[data-sphinx-preview-block-editor], [data-okf-sbs-card], .myst-mermaid-figure, .myst-plantuml-figure, "
  + ".myst-vega-figure, .myst-diagram-figure";

export interface Size {
  width: number;
  height: number;
}

export interface Area extends Size {
  left: number;
  top: number;
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-246
export const isSvgPicture = (element: Element): boolean => element.tagName.toLowerCase() === "svg"
  && element.matches(SVG_PICTURE);

/** The `<picture>` an image is one variant of. */
const themedGroup = (element: Element): Element | undefined => {
  const parent = element.parentNode as Element | null;
  return parent?.nodeType === 1 && parent.tagName.toUpperCase() === "PICTURE" ? parent : undefined;
};

/** Whether two elements are one picture: the variants of a `<picture>` are. */
export const sameImage = (one: Element, other: Element): boolean =>
  (one.closest("picture") ?? one) === (other.closest("picture") ?? other);

/** One entry for each picture: the variants of a `<picture>` count once, as their first one. */
export function onePerPicture(elements: Iterable<Element>): Element[] {
  const groups = new Set<Element>();
  return Array.from(elements).filter((element) => {
    if (element.closest(NOT_COUNTED)) return false;
    const group = themedGroup(element);
    if (!group) return true;
    if (groups.has(group)) return false;
    groups.add(group);
    return true;
  });
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-246
export const countedPictures = (root: Element): Element[] =>
  onePerPicture(root.querySelectorAll(PICTURES));

const isVisible = (element: Element): boolean => typeof element.checkVisibility === "function"
  ? element.checkVisibility() : (element.getClientRects?.().length ?? 1) > 0;

/** The element that shows the picture now: the displayed variant of a themed `<picture>`. */
export function shownVariant(picture: Element): Element {
  const group = themedGroup(picture);
  if (!group || isVisible(picture)) return picture;
  return Array.from(group.querySelectorAll("img")).find(isVisible) ?? picture;
}

export const isShown = isVisible;

// A plain number or a `px` length; a percentage or another unit gives no native size.
const lengthOf = (value: string | null): number => {
  const match = /^\s*(\d+(?:\.\d+)?|\.\d+)(?:px)?\s*$/u.exec(value ?? "");
  return match ? Number(match[1]) : 0;
};

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-247
/** The size of the picture in its own pixels as the page measures it, else `undefined`. */
export function nativeSize(element: Element): Size | undefined {
  let size: Size;
  if (isSvgPicture(element)) {
    const box = element.hasAttribute("viewBox") ? (element as SVGSVGElement).viewBox?.baseVal : undefined;
    size = box ? { width: box.width, height: box.height }
      : { width: lengthOf(element.getAttribute("width")), height: lengthOf(element.getAttribute("height")) };
  } else {
    const image = element as HTMLImageElement;
    if (!image.complete) return undefined;
    size = { width: image.naturalWidth, height: image.naturalHeight };
  }
  return size.width > 0 && size.height > 0 ? size : undefined;
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-247
/**
 * Where the native size is drawn in the window: the content box of an image; for an inline SVG
 * picture the box its `viewBox` is fitted into, as the browser maps its units.
 */
export function drawnArea(window: Window, element: Element, native: Size): Area | undefined {
  if (isSvgPicture(element)) {
    const svg = element as SVGSVGElement;
    const matrix = svg.getScreenCTM?.();
    if (!matrix) return undefined;
    const box = element.hasAttribute("viewBox") ? svg.viewBox?.baseVal : undefined;
    const x = box?.x ?? 0;
    const y = box?.y ?? 0;
    return {
      left: matrix.a * x + matrix.e,
      top: matrix.d * y + matrix.f,
      width: native.width * matrix.a,
      height: native.height * matrix.d,
    };
  }
  const rect = element.getBoundingClientRect();
  const style = window.getComputedStyle(element);
  const px = (value: string): number => Number.parseFloat(value) || 0;
  const left = px(style.borderLeftWidth) + px(style.paddingLeft);
  const top = px(style.borderTopWidth) + px(style.paddingTop);
  return {
    left: rect.left + left,
    top: rect.top + top,
    width: rect.width - left - px(style.borderRightWidth) - px(style.paddingRight),
    height: rect.height - top - px(style.borderBottomWidth) - px(style.paddingBottom),
  };
}

export const intersect = (one: Area, other: { left: number; top: number; width: number; height: number }): Area => {
  const left = Math.max(one.left, other.left);
  const top = Math.max(one.top, other.top);
  return {
    left,
    top,
    width: Math.max(0, Math.min(one.left + one.width, other.left + other.width) - left),
    height: Math.max(0, Math.min(one.top + one.height, other.top + other.height) - top),
  };
};

/** The part of `area` that the scrolling or clipping boxes around the picture leave in sight. */
export function inSight(window: Window, element: Element, area: Area): Area {
  let seen = area;
  for (let parent = element.parentElement; parent && parent.id !== CONTENT_ID && parent.tagName !== "BODY";
    parent = parent.parentElement) {
    const style = window.getComputedStyle(parent);
    if (style.overflowX !== "visible" || style.overflowY !== "visible") {
      seen = intersect(seen, parent.getBoundingClientRect());
    }
  }
  return seen;
}

/** Where a frame of the picture's native pixels falls in its drawn area. */
export const frameArea = (area: Area, native: Size, frame: { x: number; y: number; width: number; height: number }): Area => ({
  left: area.left + (frame.x * area.width) / native.width,
  top: area.top + (frame.y * area.height) / native.height,
  width: (frame.width * area.width) / native.width,
  height: (frame.height * area.height) / native.height,
});

/** A native value as a frame holds it: at most two decimals. */
export const round = (value: number): number => Math.round(value * 100) / 100;

/** How far a frame of the picture reaches: its native size cut to two decimals, never rounded up. */
export const frameLimits = ({ width, height }: Size): Size => {
  const down = (value: number): number => Math.floor(value * 100 + 1e-6) / 100;
  return { width: down(width), height: down(height) };
};

/**
 * The rectangle from the point `from` of the picture's box, which a scroll moves with it, to the
 * point of the window, cut to what of the picture is drawn and in sight.
 */
export function drawnRectangle(
  window: Window, picture: Element, native: Size, from: { x: number; y: number }, x: number, y: number,
): { drawn: Area; area: Area } | undefined {
  const drawn = drawnArea(window, picture, native);
  if (!drawn || drawn.width <= 0 || drawn.height <= 0) return undefined;
  const rect = picture.getBoundingClientRect();
  const start = { x: rect.left + from.x, y: rect.top + from.y };
  const area = intersect(
    { left: Math.min(start.x, x), top: Math.min(start.y, y), width: Math.abs(x - start.x), height: Math.abs(y - start.y) },
    intersect(inSight(window, picture, drawn), rect),
  );
  return { drawn, area };
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-247
/** That rectangle in the picture's native pixels; none when nothing of it is left. */
export function nativeFrame({ drawn, area }: { drawn: Area; area: Area }, native: Size): ImageFrame | undefined {
  const clamp = (value: number, most: number): number => Math.max(0, Math.min(round(value), most));
  const most = frameLimits(native);
  const x = clamp(((area.left - drawn.left) * native.width) / drawn.width, most.width);
  const y = clamp(((area.top - drawn.top) * native.height) / drawn.height, most.height);
  const right = clamp(((area.left + area.width - drawn.left) * native.width) / drawn.width, most.width);
  const bottom = clamp(((area.top + area.height - drawn.top) * native.height) / drawn.height, most.height);
  const frame = { x, y, width: round(right - x), height: round(bottom - y) };
  return frame.width > 0 && frame.height > 0 ? frame : undefined;
}

/** A layer after the content, outside the HTML that a patch, a copy or an export reads. */
export function overlayLayer(document: Document, attribute: string): HTMLElement {
  const layer = document.createElement("div");
  layer.setAttribute(attribute, "true");
  const content = document.getElementById?.(CONTENT_ID);
  ((content?.parentNode ?? document.body) as Node).appendChild(layer);
  return layer;
}

/** Writes the place of a box of a layer, given in window coordinates. */
export function placeIn(layer: Element, box: HTMLElement, area: Area): void {
  const origin = layer.getBoundingClientRect();
  box.style.setProperty("left", `${area.left - origin.left}px`);
  box.style.setProperty("top", `${area.top - origin.top}px`);
  box.style.setProperty("width", `${area.width}px`);
  box.style.setProperty("height", `${area.height}px`);
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-250
/**
 * Calls `changed`, at most once a frame, after anything that can move or resize a picture: the window,
 * the content's size and attributes (zoom, width, folding), an image that loaded, an inner scroll.
 * Returns the function that stops it.
 */
export function watchPictures(document: Document, window: Window & typeof globalThis, changed: () => void): () => void {
  let asked = false;
  const later = (): void => {
    if (asked) return;
    asked = true;
    window.requestAnimationFrame?.(() => {
      asked = false;
      changed();
    });
  };
  // The page's own scroll moves the layer with the content.
  const scrolled = (event: Event): void => {
    if (event.target !== document && event.target !== document.documentElement) later();
  };
  const events = ["load", "error", "toggle", "transitionend", "animationend"];
  for (const type of events) document.addEventListener(type, later, true);
  document.addEventListener("scroll", scrolled, true);
  window.addEventListener?.("resize", later);
  const content = document.getElementById?.(CONTENT_ID);
  const resized = content && window.ResizeObserver ? new window.ResizeObserver(later) : undefined;
  const mutated = content && window.MutationObserver ? new window.MutationObserver(later) : undefined;
  if (content) {
    resized?.observe(content);
    resized?.observe(document.documentElement);
    mutated?.observe(content, { childList: true, subtree: true, attributes: true });
    mutated?.observe(document.documentElement, { attributes: true });
  }
  return () => {
    for (const type of events) document.removeEventListener?.(type, later, true);
    document.removeEventListener?.("scroll", scrolled, true);
    window.removeEventListener?.("resize", later);
    resized?.disconnect();
    mutated?.disconnect();
  };
}
