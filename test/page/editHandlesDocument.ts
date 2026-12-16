/** Documents and page helpers of the near-viewport edit handles tests. */
import type { Page } from "playwright-core";

import { drawn } from "./chromiumPage";

/** One group is four blocks: a paragraph, a table, a list and a quote. No link, no blank line run. */
export function groupedDocument(groups: number): string {
  const parts: string[] = [];
  for (let index = 0; index < groups; index += 1) {
    parts.push(`Paragraph ${index} of the document.`);
    parts.push(`| a${index} | b${index} | c${index} |\n| --- | --- | --- |\n| 1 | 2 | 3 |\n| 4 | 5 | 6 |`);
    parts.push(`- first ${index}\n- second ${index}\n- third ${index}`);
    parts.push(`> quote ${index}`);
  }
  return `${parts.join("\n\n")}\n`;
}

/** Turns edit mode on with the toggle of the toolbar. */
export async function editOn(page: Page): Promise<void> {
  await page.click("[data-sphinx-preview-edit-toggle]");
  await drawn(page);
}

/** Scrolls the page down one viewport at a time, then back to the top, so every block has been near the view. */
export async function sweep(page: Page): Promise<void> {
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let top = 0; top < height; top += 500) {
    await page.evaluate((y) => window.scrollTo(0, y), top);
    await drawn(page);
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  await drawn(page);
}

/** The descriptor of a focusable element, in the words a Tab list is recorded in. */
export const DESCRIBE_ACTIVE = `(() => {
  const el = document.activeElement;
  if (!el || el === document.body) return "body";
  const names = ["aria-label", "data-sphinx-insert-after-line", "data-okf-row-handle", "data-okf-col-handle",
    "data-okf-list-item-line", "data-sphinx-preview-edit-toggle"];
  return el.tagName.toLowerCase() + names.map((name) => el.hasAttribute(name) ? "|" + name + "=" + el.getAttribute(name) : "").join("");
})()`;

/** The Tab list of a page in edit mode: what each Tab reaches, until the focus leaves the document or repeats. */
export async function tabList(page: Page, limit = 400): Promise<string[]> {
  await page.evaluate(() => { (document.activeElement as HTMLElement | null)?.blur?.(); window.scrollTo(0, 0); });
  const seen: string[] = [];
  for (let index = 0; index < limit; index += 1) {
    await page.keyboard.press("Tab");
    const described = await page.evaluate(DESCRIBE_ACTIVE) as string;
    if (described === "body") break;
    seen.push(described);
  }
  return seen;
}
