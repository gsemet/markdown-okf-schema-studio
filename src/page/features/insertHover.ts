/**
 * The block actions bar that follows the pointer. The plus and move buttons of an insert point show
 * while the pointer is over the block before it; a style rule that reads that from the `:hover` of
 * the block through a sibling combinator makes the browser check the siblings of every mapped block
 * whenever the content changes. The page marks the hovered bar itself instead, with an attribute the
 * stylesheet selects, so a content patch restyles only what it changed.
 *
 * The pointer is tracked even while edit mode is off (the key E turns it on with the pointer resting
 * on a block); the mark exists only while edit mode is on, on at most one bar.
 */

import type { InsertHover, PageRuntime } from "./pageRuntime";

/** The attribute of the bar whose block is under the pointer (`editModeStyles.ts` selects it). */
const HOVER_ATTRIBUTE = "data-sphinx-insert-hover";
const BAR_CLASS = "sphinx-preview-insert-point";

/** The pointer tracking of the insertion bars of a page. */
export function installInsertHover(rt: PageRuntime): InsertHover {
  const { document, state } = rt;
  let marked: Element | undefined;
  // Where the pointer last was in the window, or undefined when it left or never came.
  let pointer: { x: number; y: number } | undefined;
  let frame = false;

  // @implements_req SwRS-MDOKFSTUDIO-BLOCK-290
  // The bar the old `[data-sphinx-source-file]:hover + .sphinx-preview-insert-point` rules showed for a
  // pointer at `node`: the bar right after the nearest mapped block that contains `node` and has one.
  function barOf(node: EventTarget | null): Element | undefined {
    for (let element = node instanceof Element ? node : null; element; element = element.parentElement) {
      if (element.getAttribute("data-sphinx-source-file") === null) continue;
      const next = element.nextElementSibling;
      if (next && typeof next.className === "string" && next.className.split(" ").includes(BAR_CLASS)) return next;
    }
    return undefined;
  }

  // @implements_req SwRS-MDOKFSTUDIO-BLOCK-290
  function mark(bar: Element | undefined): void {
    if (bar === marked) return;
    marked?.removeAttribute?.(HOVER_ATTRIBUTE);
    marked = bar;
    bar?.setAttribute?.(HOVER_ATTRIBUTE, "true");
  }

  return {
    pointerAt(x: number, y: number): void {
      if (Number.isFinite(x) && Number.isFinite(y)) pointer = { x, y };
    },
    over(target: EventTarget | null): void {
      mark(state.editMode ? barOf(target) : undefined);
    },
    leave(): void {
      pointer = undefined;
      mark(undefined);
    },
    clear(): void {
      mark(undefined);
    },
    // @implements_req SwRS-MDOKFSTUDIO-BLOCK-290
    // One hit test in the next frame, at the last known pointer position: after a patch, a render or
    // a rebuild of the bars, the bar of the block under a pointer that did not move shows again, as
    // `:hover` did. Never synchronously: a hit test inside the patch would force its layout.
    refresh(): void {
      if (frame || !state.editMode || !pointer) return;
      frame = true;
      rt.window.requestAnimationFrame(() => {
        frame = false;
        if (!state.editMode || !pointer) return;
        mark(barOf(document.elementFromPoint?.(pointer.x, pointer.y) ?? null));
      });
    },
  };
}
