/**
 * Marks the first block of a page that opens with the hidden markers of a review thread, so that it
 * keeps the gap of a first element. A style rule that looked for it by its place among the blocks
 * restyled them all at each insertion (SwRS-MDOKFSTUDIO-REVIEW-043).
 */

/** Set on the first element of the content that is not a marker, when markers come before it. */
export const FIRST_BLOCK_ATTRIBUTE = "data-okf-first-block";

const isMarker = (element: Element): boolean => element.getAttribute("data-okf-comment-start") !== null
  || element.getAttribute("data-okf-comment-end") !== null;

const lastMarkedByContainer = new WeakMap<Element, Element | null>();

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-046
export function markFirstBlock(content: Element): void {
  const first = content.firstElementChild;
  let block = first;
  while (block && isMarker(block)) block = block.nextElementSibling;
  const wanted = block === first ? null : block;
  const previous = lastMarkedByContainer.get(content);
  if (previous !== undefined) {
    if (previous && previous !== wanted && previous.getAttribute(FIRST_BLOCK_ATTRIBUTE) !== null) {
      previous.removeAttribute(FIRST_BLOCK_ATTRIBUTE);
    }
  } else {
    const existing = content.querySelectorAll?.(`[${FIRST_BLOCK_ATTRIBUTE}]`);
    if (existing) {
      for (const marked of Array.from(existing)) {
        if (marked !== wanted) marked.removeAttribute(FIRST_BLOCK_ATTRIBUTE);
      }
    } else {
      for (const marked of Array.from(content.children ?? [])) {
        if (marked !== wanted && marked.getAttribute(FIRST_BLOCK_ATTRIBUTE) !== null) {
          marked.removeAttribute(FIRST_BLOCK_ATTRIBUTE);
        }
      }
    }
  }
  if (wanted && wanted.getAttribute(FIRST_BLOCK_ATTRIBUTE) === null) wanted.setAttribute(FIRST_BLOCK_ATTRIBUTE, "");
  lastMarkedByContainer.set(content, wanted);
}

/** Marks now, and again whenever the content's blocks or insertion bars come, go or move. */
export function installFirstBlockMark(document: Document): void {
  const content = document.getElementById?.("sphinx-myst-preview-content");
  if (!content?.children || typeof MutationObserver === "undefined") return;
  markFirstBlock(content);
  new MutationObserver(() => markFirstBlock(content)).observe(content, { childList: true });
}
