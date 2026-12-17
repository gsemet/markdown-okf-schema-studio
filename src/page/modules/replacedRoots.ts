import { elementsWithin } from "./elementsWithin";

/**
 * The blocks a content patch made, carried by the `studio:content-replaced` event of a patch of a delta
 * (CR 633); undefined for any other patch, which replaced the content as a whole.
 */
export function replacedRoots(event: Event | undefined): readonly Element[] | undefined {
  const detail = (event as CustomEvent<{ roots?: readonly Element[] } | null> | undefined)?.detail;
  return detail?.roots;
}

/** The elements of `selector` the patch made, or every one of the page when it replaced the content as a whole. */
export function replacedElements<T extends Element>(document: Document, event: Event | undefined, selector: string): T[] {
  const roots = replacedRoots(event);
  return roots ? elementsWithin<T>(roots, selector) : Array.from(document.querySelectorAll<T>(selector));
}
