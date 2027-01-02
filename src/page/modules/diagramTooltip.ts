/**
 * The tooltip of a picked element of a drawn diagram (CR 771): Comment and, where a double-click would
 * edit the label of the element, Edit with a hint that a double-click does the same. It stands above
 * the element, else below it, so that it covers it only where the window has no room. The floating
 * toolbar of the preview is painted over it, so it keeps clear of the toolbar too.
 */

import type { Rect } from "./diagramHit";
import { ROOM_ON_THE_LEFT } from "./diagramSetTarget";

export const TOOLTIP = "[data-okf-diagram-tooltip]";
export const TOOLTIP_EDIT = "[data-okf-diagram-edit]";
// How high above the element a Comment button sits, how near below it, and how wide and high it is
// while the page has not measured it.
const ABOVE = 32;
const BELOW = 6;
const WIDTH = 90;
const HEIGHT = 22;
// Kept free around the toolbar, and for "Set target" where it stands on the right of the tooltip.
const CLEAR = 4;
const BESIDE = 96;

export interface TooltipPlace {
  left: number;
  top: number;
  right: number;
}

export function createDiagramTooltip(document: Document, window: Window & typeof globalThis): {
  /** Shows the tooltip of the element standing at `rect`; none takes it away. */
  paint(rect: Rect | undefined, editable: boolean): void;
  /** Where the tooltip of an element standing at `rect` sits. */
  place(rect: Rect): TooltipPlace;
} {
  let tooltip: HTMLElement | undefined;
  // As last measured: "Set target" keeps its place beside a tooltip that is gone. `extra` is what
  // stands under the buttons.
  let size = { width: WIDTH, height: HEIGHT, extra: 0 };

  const button = (attribute: string, value: string, label: string, text: string): HTMLElement => {
    const made = document.createElement("button");
    made.setAttribute("type", "button");
    made.setAttribute(attribute, value);
    made.setAttribute("aria-label", label);
    made.textContent = text;
    return made;
  };

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-012
  // @implements_req SwRS-MDOKFSTUDIO-EDIT-142
  const build = (editable: boolean): HTMLElement => {
    const made = document.createElement("div");
    made.setAttribute("data-okf-diagram-tooltip", "");
    const row = document.createElement("div");
    const comment = button("data-okf-comment-create", "element", "Add a comment on this element", "Comment");
    comment.setAttribute("aria-keyshortcuts", "Control+Alt+M Meta+Alt+M");
    row.appendChild(comment);
    made.appendChild(row);
    if (editable) {
      row.appendChild(button("data-okf-diagram-edit", "", "Edit the text of this element", "Edit"));
      const hint = document.createElement("span");
      hint.textContent = "Double-click to edit";
      made.appendChild(hint);
    }
    document.body.appendChild(made);
    return made;
  };

  const place = (rect: Rect): TooltipPlace => {
    const width = window.innerWidth || 800;
    const height = window.innerHeight || 600;
    const left = Math.max(8, Math.min(rect.right - WIDTH / 2, width - Math.max(WIDTH, size.width) - 8));
    const above = rect.top - ABOVE - size.extra;
    const below = rect.bottom + BELOW;
    const noRoomBelow = below + size.height > height - 8 && rect.top - size.height - 4 >= 8;
    const preferred = above >= 8 ? above : noRoomBelow ? rect.top - size.height - 4 : below;
    const top = Math.max(8, Math.min(preferred, height - size.height - 26));
    return clearOfToolbar(rect, left, top, height);
  };

  /**
   * The place of the tooltip, moved where the toolbar would be painted over it: to the other side of
   * the element, else left of the toolbar, else under it. Where none is clear it stays where it was.
   */
  // @implements_req SwRS-MDOKFSTUDIO-EDIT-142
  const clearOfToolbar = (rect: Rect, left: number, top: number, height: number): TooltipPlace => {
    const at = (x: number, y: number): TooltipPlace => ({ left: x, top: y, right: x + size.width });
    const bar = document.querySelector("[data-sphinx-preview-toolbar]")?.getBoundingClientRect();
    if (!bar?.width || !bar.height) return at(left, top);
    const clear = ({ left: x, top: y, right }: TooltipPlace): boolean =>
      y >= bar.bottom + CLEAR || y + size.height <= bar.top - CLEAR || x >= bar.right + CLEAR
      || right + (x < ROOM_ON_THE_LEFT ? BESIDE : 0) <= bar.left - CLEAR;
    const fits = (y: number): boolean => y >= 8 && y + size.height <= height - 8;
    const sides = [rect.bottom + BELOW, rect.top - size.height - 4].filter(fits);
    const shifted = Math.max(8, Math.min(left, bar.left - CLEAR - size.width));
    const under = Math.ceil(bar.bottom + CLEAR);
    const places = [left, shifted].flatMap((x) => [top, ...sides].map((y) => at(x, y)));
    if (fits(under)) places.push(at(left, under), at(shifted, under));
    return places.find(clear) ?? at(left, top);
  };

  return {
    place,
    paint(rect, editable) {
      if (!rect || (tooltip && (tooltip.querySelector(TOOLTIP_EDIT) !== null) !== editable)) {
        tooltip?.remove();
        tooltip = undefined;
      }
      if (!rect) return;
      tooltip ??= build(editable);
      const row = tooltip.querySelector("button")?.offsetHeight || HEIGHT;
      const high = tooltip.offsetHeight || HEIGHT;
      size = { width: tooltip.offsetWidth || WIDTH, height: high, extra: Math.max(0, high - row) };
      const { left, top } = place(rect);
      tooltip.style.setProperty("left", `${left}px`);
      tooltip.style.setProperty("top", `${top}px`);
    },
  };
}
