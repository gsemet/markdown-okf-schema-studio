/**
 * The first block of a page that opens with the hidden markers of a review thread (CR 543), in
 * Chromium on the real preview: it keeps the place of a first element, on the first load and after
 * the content patch that writes the markers.
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import { test } from "node:test";

import type { Page } from "playwright-core";

import { planContentPatch } from "../../src/core/preview/contentPatch";
import { buildPage, drawn, launch, openPage, TIMEOUT_MS } from "./chromiumPage";

const PLAIN = "## A first heading\n\nA paragraph.\n";
const COMMENTED = [
  "<!-- COMMENT:t_0000000f:start -->", "## A first heading", "<!-- COMMENT:t_0000000f:end -->", "",
  "<!-- COMMENT:t_0000000f:thread", '<comment id="c_0000000f" name="A" date="2026-12-03T00:00:00.000Z">', "b",
  "</comment>", "-->", "", "A paragraph.", "",
].join("\n");

/** The top of the first heading inside the content, in CSS pixels. */
const headingTop = (page: Page): Promise<number> => page.evaluate(() =>
  document.querySelector("#sphinx-myst-preview-content h2")!.getBoundingClientRect().top
  - document.getElementById("sphinx-myst-preview-content")!.getBoundingClientRect().top);

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S4
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-018#S2
test("a first block behind the markers of a thread keeps the place of a first element", { timeout: 120_000 }, async (t) => {
  const plainPath = await buildPage(PLAIN);
  const plainHtml = fs.readFileSync(plainPath, "utf8");
  const commentedPath = await buildPage(COMMENTED, undefined, plainPath);
  const patch = planContentPatch(plainHtml, fs.readFileSync(commentedPath, "utf8"))!;
  const browser = await launch(t);
  if (!browser) return;
  try {
    const page = await openPage(browser, plainPath);
    const plain = await headingTop(page);
    assert.equal(plain, 40);
    assert.equal(await headingTop(await openPage(browser, commentedPath)), plain, "on the first load");
    await page.evaluate((contentHtml) => {
      const ready = (window as unknown as { __posted: Array<Record<string, unknown>> }).__posted
        .find((message) => message.type === "previewReady")!;
      window.dispatchEvent(new MessageEvent("message", { data: {
        type: "previewContentPatch", documentId: ready.documentId, revision: ready.revision, requestId: ready.requestId,
        next: { revision: 2, requestId: 2 }, contentHtml, status: "success", label: "ok", diagnostics: [],
      } }));
    }, patch.contentHtml);
    await page.waitForSelector("[data-okf-comment-start]", { state: "attached", timeout: TIMEOUT_MS });
    await drawn(page);
    assert.equal(await headingTop(page), plain, "after the patch that writes the markers");
  } finally {
    await browser.close();
  }
});
