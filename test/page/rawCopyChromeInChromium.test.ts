/**
 * The HTML of a raw copy in Chromium on the built preview: the line numbers and the copy button of a
 * code block and the hidden MathML of a formula are in the selected page, and none of them is in
 * what lands on the clipboard. The formula is typeset here with the KaTeX package, as the math engine
 * of the preview does it.
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import katex from "katex";
import type { Page } from "playwright-core";

import { buildPage, drawn, launch, openPage, TIMEOUT_MS } from "./chromiumPage";
import { hostSays } from "./textGripsPage";

const SOURCE = "Start words.\n\n```{code-block} python\n:linenos:\n\nx = 1\ny = 2\n```\n\nMath $a^2$ here.\n\nEnd words.\n";

// @tests_req SwRS-MDOKFSTUDIO-EDIT-059#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-060#S1
test("a copy across a code block and a formula puts no line number, button or hidden math on the clipboard",
  { timeout: 120_000 }, async (t) => {
    const pagePath = await buildPage(SOURCE);
    const browser = await launch(t);
    if (!browser) return;
    try {
      const page = await openPage(browser, pagePath);
      const content = "#sphinx-myst-preview-content";
      await page.waitForSelector(`${content} [data-line-number]`, { state: "attached", timeout: TIMEOUT_MS });
      await page.locator(`${content} .math-inline`).evaluate((element, html) => { element.innerHTML = html; },
        katex.renderToString("a^2"));
      await page.waitForSelector(`${content} .katex-mathml`, { state: "attached", timeout: TIMEOUT_MS });
      // The copy button of the code block, shown by the pointer over it, sits in the page body.
      await page.hover(`${content} pre`, { timeout: TIMEOUT_MS });
      await page.waitForSelector("button[data-sphinx-preview-code-copy]", { state: "visible", timeout: TIMEOUT_MS });
      await hostSays(page, { type: "previewSourceText", text: SOURCE });
      await drawn(page);
      const copied = await page.evaluate((selector) => {
        const range = document.createRange();
        range.selectNodeContents(document.querySelector(selector)!);
        const selection = window.getSelection()!;
        selection.removeAllRanges();
        selection.addRange(range);
        const data = new DataTransfer();
        const event = new ClipboardEvent("copy", { clipboardData: data, bubbles: true, cancelable: true });
        document.dispatchEvent(event);
        return { taken: event.defaultPrevented, text: data.getData("text/plain"), html: data.getData("text/html") };
      }, "body");
      assert.equal(copied.taken, true);
      assert.equal(copied.text, SOURCE, "the plain text is the source, which holds no chrome");
      assert.match(copied.html, /Start words\./u, "the rendered selection is there");
      assert.match(copied.html, /End words\./u);
      assert.doesNotMatch(copied.html, /data-line-number/u, "no line number");
      assert.doesNotMatch(copied.html, /<button/u, "no copy button");
      assert.doesNotMatch(copied.html, /katex-mathml/u, "no hidden math");
    } finally {
      await browser.close();
    }
  });

const CARD_SOURCE = "Opening words.\n\nThe quick **brown** fox jumps $a^2$ high.\n\nClosing words.\n";

/**
 * One end of a selection, in the first element a selector matches: an offset in its rendered text, or,
 * with no offset, the point of its parent before it (a start) or after it (an end, and `"before"`: before it).
 */
type End = [selector: string, offset?: number | "before"];

/** Selects from one end to the other, then copies: what the page put on the clipboard. */
const copyBetween = (page: Page, from: End, to: End): Promise<{ taken: boolean; text: string; html: string }> =>
  page.evaluate(([first, last]) => {
    const point = ([selector, offset]: [string, (number | "before")?], end: boolean): [Node, number] => {
      const element = document.querySelector(selector)!;
      if (typeof offset !== "number") {
        const index = Array.prototype.indexOf.call(element.parentNode!.childNodes, element) as number;
        return [element.parentNode!, end && offset !== "before" ? index + 1 : index];
      }
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
      let rest: number = offset;
      let node = walker.nextNode() as Text;
      while (rest > node.length) {
        rest -= node.length;
        node = walker.nextNode() as Text;
      }
      return [node, rest];
    };
    const range = document.createRange();
    range.setStart(...point(first, false));
    range.setEnd(...point(last, true));
    const selection = window.getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);
    const data = new DataTransfer();
    const event = new ClipboardEvent("copy", { clipboardData: data, bubbles: true, cancelable: true });
    document.dispatchEvent(event);
    return { taken: event.defaultPrevented, text: data.getData("text/plain"), html: data.getData("text/html") };
  }, [from, to] as const);

// @tests_req SwRS-MDOKFSTUDIO-EDIT-055#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-059#S1
test("a selection inside, from or to the current side of a side-by-side card copies the Markdown, as of any block",
  { timeout: 120_000 }, async (t) => {
    const pagePath = await buildPage(CARD_SOURCE);
    const browser = await launch(t);
    if (!browser) return;
    try {
      const page = await openPage(browser, pagePath);
      await hostSays(page, { type: "previewSourceText", text: CARD_SOURCE });
      await page.dispatchEvent("[data-sphinx-preview-sbs-toggle]", "click");
      await hostSays(page, {
        type: "previewBaselineDiff",
        html: "<p data-line=\"3\" data-end-line=\"3\">The slow <strong>brown</strong> fox sleeps low.</p>",
        hunks: [{ baseStart: 3, baseEnd: 3, start: 3, end: 3 }],
        available: true,
      });
      // The changed words of the current side are wrapped: its text is cut in other places than the page block's.
      await page.waitForSelector("[data-okf-sbs-side=current] [data-okf-sbs-word=added]", { timeout: TIMEOUT_MS });
      const content = "#sphinx-myst-preview-content";
      const card = "[data-okf-sbs-side=current] p";
      const opening = `${content} > p[data-line="1"]`;
      const closing = `${content} > p[data-line="5"]`;
      // "The quick brown fox jumps a^2 high.": "fox" starts at 16, "jumps" at 20, the formula at 26.
      const cases: Array<[string, End, End, string]> = [
        ["inside, after the changed words", [card, 16], [card, 22], "fox ju"],
        ["inside, across the bold word", [card, 5], [card, 18], "uick **brown** fo"],
        ["inside, across a formula", [card, 20], [card, 35], "jumps $a^2$ high."],
        ["the whole text of the current side", [card, 0], [card, 35], "The quick **brown** fox jumps $a^2$ high."],
        ["the block of the current side", [card], [card], "The quick **brown** fox jumps $a^2$ high."],
        ["starting in the current side", [card, 16], [closing, 7], "fox jumps $a^2$ high.\n\nClosing"],
        ["ending in the current side", [opening, 8], [card, 9], "words.\n\nThe quick"],
        ["ending after the hidden page block", [opening, 8], [closing, "before"],
          "words.\n\nThe quick **brown** fox jumps $a^2$ high."],
      ];
      for (const [name, from, to, markdown] of cases) {
        const copied = await copyBetween(page, from, to);
        assert.deepEqual([copied.taken, copied.text], [true, markdown], name);
        assert.doesNotMatch(copied.html, /slow|sleeps|Last commit/u, `${name}: nothing of the old side`);
      }
    } finally {
      await browser.close();
    }
  });
