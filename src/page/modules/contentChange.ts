/**
 * What a content patch changed, so that a feature of the page looks only at that (CR 633). A patch of a
 * delta knows the top-level blocks it made, removed and moved; every other patch (the first load, a whole
 * content) is `whole`, and a feature then looks at the whole document, as it did before.
 *
 * A feature takes the change as an optional last argument: absent or `whole`, it does what it did;
 * otherwise it reads the added blocks, the removed ones (detached, still readable), the kept blocks whose
 * position moved, and their neighbours, and nothing more.
 */

// @implements_req SwRS-MDOKFSTUDIO-WORK-015
/** A patch that made, removed or moved some top-level blocks and left the others as they were. */
export interface ContentDelta {
  readonly whole: false;
  /** The top-level elements the patch made. */
  readonly added: readonly Element[];
  /** The top-level elements the patch took out (detached, their subtree intact). */
  readonly removed: readonly Element[];
  /** The kept top-level elements of the changed range whose source position changed. */
  readonly moved: readonly Element[];
  /** The kept top-level elements after the changed range, when their positions moved (none when no line moved). */
  readonly suffix: readonly Element[];
  /** The top-level elements of the changed range, in order: the kept ones and the added ones. */
  readonly range: readonly Element[];
  /** The top-level elements around the change: the last kept one before it, the range, the first one after. */
  readonly neighbours: readonly Element[];
  /** The last kept top-level element before the changed range, when there is one. */
  readonly before?: Element;
  /** The first top-level element after the changed range, when there is one. */
  readonly after?: Element;
  /** The lines the blocks below the change moved by. */
  readonly lineDelta: number;
  /** The height of the page before the patch, when the patch read it (a feature that keeps geometry compares it). */
  readonly heightBefore?: number;
}

export type ContentChange = { readonly whole: true } | ContentDelta;

/** A patch that changed the page as a whole. */
export const WHOLE_CHANGE: ContentChange = { whole: true };

/** The elements of `selector` in the added blocks of `change` (the blocks themselves and what they hold). */
export function inAdded(change: ContentDelta, selector: string): Element[] {
  const found: Element[] = [];
  for (const root of change.added) {
    if (root.matches?.(selector)) found.push(root);
    found.push(...Array.from(root.querySelectorAll?.(selector) ?? []));
  }
  return found;
}

/** Whether `change` made or removed at least one element of `selector`. */
export function addsOrRemoves(change: ContentChange, selector: string): boolean {
  if (change.whole) return true;
  for (const root of [...change.added, ...change.removed]) {
    if (root.matches?.(selector) || root.querySelector?.(selector)) return true;
  }
  return false;
}

/**
 * The source lines the change touches: from the first line of a block it made, removed or moved, or of a
 * neighbour, to the last line of one. Undefined when one of them has no source line (the caller then looks
 * at the whole document). Read for a change that moved no line.
 */
export function changedLines(change: ContentDelta): { from: number; to: number } | undefined {
  let from = Number.POSITIVE_INFINITY;
  let to = 0;
  for (const root of [...change.added, ...change.removed, ...change.moved, ...change.neighbours]) {
    const line = Number(root.getAttribute?.("data-sphinx-source-line"));
    if (!Number.isSafeInteger(line) || line < 1) return undefined;
    const end = Number(root.getAttribute("data-sphinx-source-end-line") || line);
    from = Math.min(from, line);
    to = Math.max(to, Number.isSafeInteger(end) && end >= line ? end : line);
  }
  return to === 0 ? undefined : { from, to };
}

/** Whether `change` made, removed or moved a top-level block (a change that did none touched only what is inside kept blocks). */
export function touchesBlocks(change: ContentChange): boolean {
  return change.whole || change.added.length > 0 || change.removed.length > 0 || change.moved.length > 0;
}
