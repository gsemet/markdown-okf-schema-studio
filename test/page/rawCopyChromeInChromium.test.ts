/**
 * The HTML of a raw copy in Chromium on the built preview: the line numbers and the copy button of a
 * code block and the hidden MathML of a formula are in the selected page, and none of them is in
 * what lands on the clipboard. The formula is typeset here with the KaTeX package, as the math engine
 * of the preview does it.
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import katex from "katex";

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
