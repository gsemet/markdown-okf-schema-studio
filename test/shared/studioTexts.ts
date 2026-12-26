/**
 * The texts Studio itself shows in a preview page: everything outside the document's content. The
 * walk of "work without Sphinx knowledge" reads them on the bench and in the installed window.
 */

/**
 * Evaluated in the page (it closes over nothing): the visible text, and every `title`, `aria-label`,
 * `data-tooltip` and `placeholder`, of the elements outside the document's content.
 */
export function readStudioTexts(): string[] {
  const outside = (element: Element): boolean => element.closest("#sphinx-myst-preview-content") === null;
  const texts: string[] = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    const parent = node.parentElement;
    const text = node.textContent?.trim();
    if (!text || !parent || !outside(parent) || parent.closest("script, style, template")) continue;
    if (parent.checkVisibility({ visibilityProperty: true })) texts.push(text);
  }
  for (const element of Array.from(document.querySelectorAll("*")).filter(outside)) {
    for (const name of ["title", "aria-label", "data-tooltip", "placeholder"]) {
      const value = element.getAttribute(name)?.trim();
      if (value) texts.push(value);
    }
  }
  return texts;
}
