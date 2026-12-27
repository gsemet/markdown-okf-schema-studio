/**
 * The width a MyST image or figure asks for, in Chromium on the real preview: the page sets it
 * without any inline style in the HTML the renderer serves, again for what a content update brings.
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import { test } from "node:test";

import type { Page } from "playwright-core";

import { planContentPatch } from "../../src/core/preview/contentPatch";
import { buildPage, drawn, launch, openPage, TIMEOUT_MS } from "./chromiumPage";

const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="10"><rect width="20" height="10"/></svg>\n';

const BODY = [
  "# Title", "",
  ":::{image} a.svg", ":alt: plain", ":width: 300", ":::", "",
  ":::{figure} a.svg", ":alt: floated", ":width: 50%", ":align: left", "", "A caption.", ":::", "",
  "The last paragraph.", "",
].join("\n");
const ADDED = [":::{image} a.svg", ":alt: added", ":width: 120px", ":::", ""].join("\n");

const widths = (page: Page): Promise<Record<string, number>> => page.evaluate(() => {
  const content = document.getElementById("sphinx-myst-preview-content")!;
  const width = (element: Element): number => Math.round(element.getBoundingClientRect().width);
  const found: Record<string, number> = {};
  for (const image of content.querySelectorAll("img[alt]")) found[image.getAttribute("alt")!] = width(image);
  found.figure = width(content.querySelector("figure")!);
  // The column: what a paragraph of the page takes.
  found.column = width(content.querySelector("p")!);
  return found;
});

// @tests_req SwRS-MDOKFSTUDIO-MYST-009#S6
test("a figure or image gets its width from the page, also after a content update", { timeout: 120_000 }, async (t) => {
  const oldPath = await buildPage(BODY, undefined, undefined, { "a.svg": SVG });
  const oldHtml = fs.readFileSync(oldPath, "utf8");
  const newPath = await buildPage(`${BODY}\n${ADDED}`, undefined, oldPath);
  const patch = planContentPatch(oldHtml, fs.readFileSync(newPath, "utf8"))!;
  assert.ok(patch, "the new text renders as a content patch");
  const sized = oldHtml.match(/<(?:img|figure)\b[^>]*>/gu)!.filter((tag) => /data-okf-width|<figure/u.test(tag));
  assert.ok(sized.length >= 3, sized.join("\n"));
  assert.ok(sized.every((tag) => !/\sstyle=/u.test(tag)), `no inline style in the served HTML: ${sized.join("\n")}`);
  const browser = await launch(t);
  if (!browser) return;
  try {
    const page = await openPage(browser, oldPath);
    await drawn(page);
    const assertWidths = async (): Promise<void> => {
      const found = await widths(page);
      assert.equal(found.plain, 300, "a plain number is in pixels");
      assert.ok(Math.abs(found.figure - found.column / 2) <= 1, `the floated figure takes half the column: ${JSON.stringify(found)}`);
      assert.ok(found.floated > 20 && Math.abs(found.floated - found.figure) <= 2, `its image fills it: ${JSON.stringify(found)}`);
    };
    await assertWidths();
    await page.evaluate((contentHtml) => {
      const ready = (window as unknown as { __posted: Array<Record<string, unknown>> }).__posted
        .find((message) => message.type === "previewReady")!;
      window.dispatchEvent(new MessageEvent("message", { data: {
        type: "previewContentPatch", documentId: ready.documentId, revision: ready.revision, requestId: ready.requestId,
        next: { revision: 2, requestId: 2 }, contentHtml, status: "success", label: "ok", diagnostics: [],
      } }));
    }, patch.contentHtml);
    await page.waitForSelector("img[alt=added]", { timeout: TIMEOUT_MS });
    await drawn(page);
    await assertWidths();
    assert.equal((await widths(page)).added, 120, "the image the update brought");
  } finally {
    await browser.close();
  }
});
