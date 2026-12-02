/**
 * Requirement test of the HTML export of diagrams read from a FILE, in headless Chromium: a Vega
 * chart from a `.vl.json` file has its hover box in the preview and none in the export (the export
 * holds the inline SVG), and a Mermaid figure from a `.mmd` file is in the export as its picture. The
 * export carries no script. Skipped, with a message, when no Chromium can start here.
 */
import * as assert from "node:assert/strict";
import * as path from "node:path";
import { test } from "node:test";

import { build } from "esbuild";
import type { Page } from "playwright-core";

import type { ExportSnapshot } from "../../src/core/export/exportSnapshot";
import { buildHtmlExport } from "../../src/core/export/htmlExport";
import { openPreviewPage } from "./chartPage";

const CHART = JSON.stringify({
  width: 360,
  height: 180,
  data: { values: [{ a: "x", b: 3 }, { a: "y", b: 5 }] },
  mark: "bar",
  encoding: { x: { field: "a", type: "nominal" }, y: { field: "b", type: "quantitative" } },
});

const FLOWCHART = "graph TD\n  A[Start] --> B[Finish]\n";

/** The page's content as the export takes it (the shipped snapshot code), then the export of it. */
async function exported(page: Page, stem: string): Promise<string> {
  const taken = await build({
    stdin: { contents: 'import { takeExportSnapshot } from "./src/page/modules/exportSnapshot"; globalThis.__snapshot = () => takeExportSnapshot(document, window);', resolveDir: path.resolve(__dirname, "../.."), loader: "ts" },
    bundle: true, write: false, platform: "browser", format: "iife", logLevel: "silent",
  });
  const snapshot = await page.evaluate(`${taken.outputFiles[0]!.text}\n__snapshot()`) as ExportSnapshot;
  return buildHtmlExport(snapshot, { stem, maxContentWidth: 0, imageData: () => undefined }).html;
}

// @tests_req SwRS-MDOKFSTUDIO-DIAG-135#S4
// @tests_req SwRS-MDOKFSTUDIO-DIAG-128#S1
test("a chart read from a file has its hover box in the preview and none in the HTML export, which keeps the inline SVG", async (t) => {
  const markdown = "# Chart from a file\n\n```{vega-lite} one.vl.json\n:alt: Bars of b by a\n```\n";
  const opened = await openPreviewPage(markdown, { "one.vl.json": CHART }, "light", "cream", "vega");
  if (!opened) {
    t.skip("no Chromium can start here (run `just dev` to install it)");
    return;
  }
  try {
    const { page, browser, problems } = opened;
    await page.waitForFunction(() => document.querySelectorAll(".myst-vega-diagram > .myst-vega-view > svg").length === 1, undefined, { timeout: 30_000 });
    assert.equal(await page.evaluate(() => document.querySelectorAll("figure > a.myst-diagram-file > .myst-vega-diagram").length), 1, "the chart is in the file shape");

    const box = await page.locator(".myst-vega-diagram g.mark-rect.role-mark path").first().boundingBox();
    assert.ok(box, "a bar is on the page");
    await page.mouse.move(box.x + box.width / 2 - 4, box.y + box.height / 2 - 4);
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.waitForFunction(() => {
      const tooltip = document.querySelector(".myst-vega-tooltip");
      return tooltip !== null && !tooltip.hasAttribute("hidden");
    }, undefined, { timeout: 5_000 });
    const rows = await page.evaluate(() => [...document.querySelectorAll(".myst-vega-tooltip .myst-vega-tooltip-row")].map((row) => [...row.children].map((cell) => cell.textContent ?? "")));
    assert.ok(rows.some((row) => row[0] === "b"), `the preview shows the fields of the bar of the file chart: ${JSON.stringify(rows)}`);

    const html = await exported(page, "chart-file");
    assert.doesNotMatch(html, /<script/iu, "the export carries no script");
    assert.doesNotMatch(html, /<[^>]*myst-vega-tooltip/u, "the export carries no hover box element");
    const page2 = await browser.newPage();
    await page2.setContent(html);
    const state = await page2.evaluate(() => ({
      views: document.querySelectorAll(".myst-vega-diagram > .myst-vega-view > svg").length,
      label: document.querySelector(".myst-vega-diagram > .myst-vega-view > svg")?.getAttribute("aria-label"),
      tooltips: document.querySelectorAll(".myst-vega-tooltip").length,
    }));
    assert.deepEqual(state, { views: 1, label: "Bars of b by a", tooltips: 0 });
    assert.deepEqual(problems, []);
  } finally {
    await opened.close();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-135#S4
// @tests_req SwRS-MDOKFSTUDIO-DIAG-001#S3
test("a Mermaid figure read from a file is in the HTML export as its drawing", async (t) => {
  const markdown = "# Diagram from a file\n\n```{mermaid} flow.mmd\n:alt: Start to finish\n```\n";
  const opened = await openPreviewPage(markdown, { "flow.mmd": FLOWCHART }, "light", "cream", "mermaid");
  if (!opened) {
    t.skip("no Chromium can start here (run `just dev` to install it)");
    return;
  }
  try {
    const { page, browser } = opened;
    await page.waitForFunction(() => document.querySelector<HTMLElement>(".myst-mermaid-diagram")?.dataset.renderState === "rendered",
      undefined, { timeout: 60_000 });
    assert.equal(await page.evaluate(() => document.querySelectorAll("figure > a.myst-diagram-file > .myst-mermaid-diagram").length), 1, "the diagram is in the file shape");

    const html = await exported(page, "mermaid-file");
    assert.doesNotMatch(html, /<script/iu, "the export carries no script");
    const page2 = await browser.newPage();
    await page2.setContent(html);
    await page2.waitForFunction(() => [...document.querySelectorAll<HTMLImageElement>(".myst-mermaid-diagram > img")].every((image) => image.complete));
    const picture = await page2.evaluate(() => {
      const image = document.querySelector<HTMLImageElement>(".myst-mermaid-diagram > img");
      return image === null ? null : {
        dataImage: image.src.startsWith("data:image/svg+xml"),
        loaded: image.naturalWidth > 0,
        alt: image.alt,
        drawing: decodeURIComponent(image.src.slice(image.src.indexOf(",") + 1)),
      };
    });
    assert.ok(picture, "the exported page holds the drawing");
    assert.equal(picture.dataImage, true);
    assert.equal(picture.loaded, true);
    assert.equal(picture.alt, "Start to finish");
    assert.match(picture.drawing, /Start/u);
    assert.match(picture.drawing, /Finish/u);
  } finally {
    await opened.close();
  }
});
