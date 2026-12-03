/**
 * A content patch of a text with lines added above, in Chromium on the real preview (CR 543): the
 * blocks below stay in the page, and every line number they carry is the one a full load of the new
 * text gives. An edit writes at those numbers, so a stale one would write at the wrong line. The
 * document holds each construct whose elements carry a line number.
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import { test } from "node:test";

import type { Page } from "playwright-core";

import { planContentPatch } from "../../src/core/preview/contentPatch";
import { buildPage, drawn, launch, openPage, TIMEOUT_MS } from "./chromiumPage";

const BODY = [
  "# Title", "",
  "A paragraph with a footnote.[^note]", "",
  "- [ ] open task", "- [x] done task", "  - nested item", "",
  "- ( ) first choice", "- (x) second choice", "",
  "| Name | Value |", "| --- | --- |", "| a | 1 |", "| b | 2 |", "",
  "Term", ": Its definition.", "",
  "Other term", ": Another one.", "",
  "> A quote.", ">", "> - an item in a quote", "",
  ":::{note}", "A note with a table.", "", "| x |", "| - |", "| 1 |", ":::", "",
  "```{code-block} js", ":caption: Code", ":linenos:", "x();", "```", "",
  "(label)=", "## Labelled section", "",
  "$$", "x = 1", "$$", "",
  "<!-- a comment -->", "",
  "[^note]: The note itself.", "",
  "The last paragraph.", "",
].join("\n");
const ADDED = "A new first paragraph.\n\nAnd a second one.\n\n";

/** Every element of the content that carries a line number, with those numbers (the insertion bars too). */
const lineNumbers = (page: Page): Promise<string[]> => page.evaluate(() =>
  [...document.querySelectorAll("#sphinx-myst-preview-content *")].flatMap((element) => {
    const lines = [...element.attributes]
      .filter((attribute) => /^data-.*line$|^data-sphinx-preview-block$/u.test(attribute.name))
      .map((attribute) => `${attribute.name}=${attribute.value}`).sort();
    return lines.length > 0 ? [`${element.tagName.toLowerCase()} ${lines.join(" ")}`] : [];
  }));

// @tests_req SwRS-MDOKFSTUDIO-LIFE-069#S9
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-223#S1
for (const editMode of [false, true]) {
  test(`a patch with lines added above keeps the blocks and gives them the new line numbers (edit mode ${editMode})`,
    { timeout: 120_000 }, async (t) => {
      for (const frontmatter of ["", "---\ntitle: Sample\nstatus: draft\n---\n\n"]) {
        const [head, ...rest] = BODY.split("\n\n");
        const properties = frontmatter
          ? { data: { title: "Sample", status: "draft" }, raw: "title: Sample\nstatus: draft\n", startLine: 1, endLine: 4 }
          : undefined;
        const oldPath = await buildPage(frontmatter + BODY, properties as never);
        const oldHtml = fs.readFileSync(oldPath, "utf8");
        const newPath = await buildPage(`${frontmatter}${head}\n\n${ADDED}${rest.join("\n\n")}`, properties as never, oldPath);
        const patch = planContentPatch(oldHtml, fs.readFileSync(newPath, "utf8"))!;
        assert.ok(patch, "the new text renders as a content patch");
        const browser = await launch(t);
        if (!browser) return;
        try {
          const show = async (pagePath: string): Promise<Page> => {
            const page = await openPage(browser, pagePath);
            if (editMode) await page.click("[data-sphinx-preview-edit-toggle]", { timeout: TIMEOUT_MS });
            await drawn(page);
            return page;
          };
          const page = await show(oldPath);
          const before = await page.evaluate(() => {
            const content = document.getElementById("sphinx-myst-preview-content")!;
            const removed: Node[] = [];
            new MutationObserver((records) => records.forEach((record) => removed.push(...record.removedNodes)))
              .observe(content, { childList: true });
            const blocks = [...content.children].filter((block) => block.hasAttribute("data-line"));
            blocks.forEach((block) => { (block as unknown as { __kept: boolean }).__kept = true; });
            Object.assign(window, { __removed: removed });
            return blocks.length;
          });
          await page.evaluate((contentHtml) => {
            const ready = (window as unknown as { __posted: Array<Record<string, unknown>> }).__posted
              .find((message) => message.type === "previewReady")!;
            window.dispatchEvent(new MessageEvent("message", { data: {
              type: "previewContentPatch", documentId: ready.documentId, revision: ready.revision, requestId: ready.requestId,
              next: { revision: 2, requestId: 2 }, contentHtml, status: "success", label: "ok", diagnostics: [],
            } }));
          }, patch.contentHtml);
          await page.waitForFunction(() => document.getElementById("sphinx-myst-preview-content")!
            .textContent!.includes("A new first paragraph."), undefined, { timeout: TIMEOUT_MS });
          await drawn(page);
          const kept = await page.evaluate(() => [...document.getElementById("sphinx-myst-preview-content")!.children]
            .filter((block) => (block as unknown as { __kept?: boolean }).__kept).length);
          const full = await show(newPath);
          assert.deepEqual(await lineNumbers(page), await lineNumbers(full), "no line number is stale");
          // The ids of a radio group hold its line, so that list is another block after the move.
          assert.equal(kept, before - 1, `${kept} of ${before} blocks are still the same node`);
          const removedKept = await page.evaluate(() => (window as unknown as { __removed: Array<{ __kept?: boolean }> }).__removed
            .filter((node) => node.__kept).length);
          assert.ok(removedKept <= before - kept, "a block that stays is never taken out of the page");
        } finally {
          await browser.close();
        }
      }
    });
}
