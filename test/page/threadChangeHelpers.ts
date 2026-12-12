/** What the Chromium tests of a thread-only change share: talking to the page and reading its content. */
import type { Page } from "playwright-core";

/** The identity the page reports, to address a message to it. */
export const identityOf = (page: Page): Promise<{ documentId: string; revision: number; requestId: number }> => page.evaluate(() => {
  const ready = (window as unknown as { __posted: Array<Record<string, unknown>> }).__posted.find((entry) => entry.type === "previewReady")!;
  return { documentId: ready.documentId as string, revision: ready.revision as number, requestId: ready.requestId as number };
});

export const send = (page: Page, data: Record<string, unknown>): Promise<void> =>
  page.evaluate((payload) => { window.dispatchEvent(new MessageEvent("message", { data: payload })); }, data);

export const posted = (page: Page, type: string): Promise<Array<Record<string, unknown>>> => page.evaluate((wanted) =>
  (window as unknown as { __posted: Array<Record<string, unknown>> }).__posted.filter((entry) => entry.type === wanted), type);

/**
 * The content as markup with the attributes of each element in name order (their order is no content),
 * followed by its text node boundaries: the markup of two text nodes side by side is that of one.
 * The insert hover mark is left out: it follows the pointer, which no content change moves, and the
 * frame that places it after a change is no part of the content.
 */
export const contentOf = (page: Page): Promise<string> => page.evaluate(() => {
  const copy = document.getElementById("sphinx-myst-preview-content")!.cloneNode(true) as HTMLElement;
  for (const element of [copy, ...copy.querySelectorAll("*")]) {
    element.removeAttribute("data-sphinx-insert-hover");
    const attributes = [...element.attributes].sort((one, two) => (one.name < two.name ? -1 : 1));
    for (const attribute of attributes) element.removeAttribute(attribute.name);
    for (const attribute of attributes) element.setAttribute(attribute.name, attribute.value);
  }
  const shape: string[] = [];
  const walk = (parent: Node): void => {
    for (const child of Array.from(parent.childNodes)) {
      if (child.nodeType === 3) shape.push(`#${JSON.stringify((child as Text).data)}`);
      else if (child.nodeType === 1) { shape.push(`<${(child as Element).localName}`); walk(child); shape.push(">"); }
      else shape.push("?");
    }
  };
  walk(copy);
  return `${copy.innerHTML}\n<!-- nodes\n${shape.join("\n")}\n-->`;
});

/** The first place two serialized contents differ, for the message of a failed comparison. */
export function firstDifference(left: string, right: string): string {
  const one = left.split(/(?=<)/u);
  const two = right.split(/(?=<)/u);
  const index = one.findIndex((token, at) => token !== two[at]);
  return index < 0 ? "same tokens" : `token ${index}: ${JSON.stringify(one.slice(index - 1, index + 2))} <> ${JSON.stringify(two.slice(index - 1, index + 2))}`;
}
