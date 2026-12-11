/** The space kept between a revealed range and the edge of the scroll box it was brought into. */
const INLINE_REVEAL_MARGIN = 16;

const isScrollable = (value: string | undefined): boolean => value === "auto" || value === "scroll";

/**
 * Brings `range` into view horizontally inside every box between `target` and `root` that scrolls
 * sideways (a wide table or its wrapper, a code block), innermost first. A range already inside the
 * box (less a margin on each side) moves nothing; a range wider than the box is aligned on its
 * start. In a code block the margin is at least its 1em right margin, which covers the text under
 * it. Only the boxes' `scrollLeft` is written: the page itself never scrolls sideways for this.
 * @implements_req SwRS-MDOKFSTUDIO-TOOLBAR-010
 */
export function revealRangeInline(
  range: Pick<Range, "getBoundingClientRect">,
  target: Element,
  root: Element | null,
  window: Pick<Window, "getComputedStyle">,
): void {
  for (let box: Element | null = target; box && box !== root; box = box.parentElement) {
    const style = window.getComputedStyle?.(box);
    if (!isScrollable(style?.overflowX)) continue;
    const boxWidth = box.clientWidth;
    const maxScroll = box.scrollWidth - boxWidth;
    if (!(boxWidth > 0) || !(maxScroll > 0)) continue;
    const rect = range.getBoundingClientRect();
    const left = rect.left ?? 0;
    const right = rect.right ?? left + (rect.width ?? 0);
    if (left === 0 && right === 0) continue;
    const boxLeft = (box.getBoundingClientRect().left ?? 0) + (box.clientLeft || 0);
    const boxRight = boxLeft + boxWidth;
    const margin = box.tagName === "PRE" ? Math.max(INLINE_REVEAL_MARGIN, parseFloat(style!.fontSize) || 0) : INLINE_REVEAL_MARGIN;
    if (left >= boxLeft + margin && right <= boxRight - margin) continue;
    const startAligned = right - left > boxWidth - 2 * margin || left < boxLeft + margin;
    const delta = startAligned ? left - (boxLeft + margin) : right - (boxRight - margin);
    const current = box.scrollLeft || 0;
    const next = Math.max(0, Math.min(maxScroll, current + delta));
    if (next !== current) box.scrollLeft = next;
  }
}
