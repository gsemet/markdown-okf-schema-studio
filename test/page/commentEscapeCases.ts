/**
 * The document and the checks the two Chromium tests of the MyST comment attack share (the VS Code
 * webview page and the web host): hostile `%` lines between paragraphs, and what the page shown
 * for them may hold.
 */
import * as assert from "node:assert/strict";

import type { Frame, Page } from "playwright-core";

/** The hostile `%` lines of the document, each between a paragraph and the one the page must still show. */
const LINES = [
  "x --><script>alert(1)</script>",
  'x --><img src="pic.png" onerror="alert(1)" alt="a">',
  'x --><iframe src="https://evil.example"></iframe>',
  "x --><textarea>",
  "x --><plaintext>",
];

/** The text of the paragraph after the comment `index`. */
export const afterText = (index: number): string => `Paragraph after the comment ${index}.`;

export const COMMENT_ATTACK_DOCUMENT = [
  "# Comment attack",
  ...LINES.flatMap((line, index) => [`Paragraph before the comment ${index}.`, `% ${line}`, afterText(index)]),
  "Last paragraph.",
  "",
].join("\n\n");

/** The dialogs and page errors a page raises while it loads and shows the document. */
export interface PageEvents {
  readonly dialogs: string[];
  readonly errors: string[];
}

/** Starts recording; call before the page loads. */
export function recordPageEvents(page: Page): PageEvents {
  const events: PageEvents = { dialogs: [], errors: [] };
  page.on("dialog", (dialog) => {
    events.dialogs.push(`${dialog.type()}: ${dialog.message()}`);
    void dialog.dismiss();
  });
  page.on("pageerror", (error) => { events.errors.push(error.message); });
  return events;
}

/** Fails unless the frame shows the paragraphs of the document and nothing from the comments' texts. */
export async function assertCommentAttackHeld(frame: Frame, events: PageEvents, label: string): Promise<void> {
  await frame.waitForFunction((last) => document.querySelector("#sphinx-myst-preview-content")?.textContent?.includes(last) === true,
    "Last paragraph.", { timeout: 30_000 });
  const shown = await frame.evaluate(() => {
    const container = document.querySelector("#sphinx-myst-preview-content")!;
    const everything = [container, ...container.querySelectorAll("*")];
    return {
      tags: everything.map((element) => element.tagName.toLowerCase()),
      attributes: everything.flatMap((element) => element.getAttributeNames()),
      paragraphs: [...container.querySelectorAll("p")].map((paragraph) => paragraph.textContent ?? ""),
      text: container.textContent ?? "",
    };
  });
  // Every check runs, so the failure names each case that got through, not only the first.
  const failures: string[] = [];
  const check = (held: boolean, message: string): void => { if (!held) failures.push(`${label}: ${message}`); };
  for (const tag of ["script", "iframe", "textarea", "plaintext", "img", "object", "embed"]) {
    check(!shown.tags.includes(tag), `a ${tag} element from the comments is in the page`);
  }
  check(!shown.attributes.some((name) => name.startsWith("on")), "an on* attribute is in the page");
  check(!shown.attributes.includes("data-okf-comment-end"), "a forged Studio attribute is in the page");
  check(!shown.text.includes("alert(1)"), "the text of a comment is in the page");
  check(!shown.text.includes("evil.example"), "the address of a comment is in the page");
  for (let index = 0; index < LINES.length; index += 1) {
    check(shown.paragraphs.includes(afterText(index)), `the paragraph after the comment ${index} (${LINES[index]}) is not shown`);
  }
  check(events.dialogs.length === 0, `a dialog opened (${events.dialogs.join("; ")})`);
  check(events.errors.length === 0, `a page error was thrown (${events.errors.join("; ")})`);
  assert.deepEqual(failures, [], `${label}: a comment's text got out`);
}
