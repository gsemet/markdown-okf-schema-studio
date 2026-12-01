/**
 * Requirement test of the HTML export of Excalidraw figures, with the shipped drawer in headless
 * Chromium: the export holds each drawing as its picture (a `data:` SVG image the exported page
 * shows, fonts included), a figure that failed with its reason and its source shown, no script, and
 * the same look in light and dark pages. Skipped, with a message, when no Chromium starts.
 */
import * as assert from "node:assert/strict";
import * as path from "node:path";
import { test } from "node:test";

import { build } from "esbuild";

import type { ExportSnapshot } from "../../src/core/export/exportSnapshot";
import { buildHtmlExport } from "../../src/core/export/htmlExport";
import { openPreviewPage } from "./chartPage";
import { CASCADIA, EXCALIFONT, sampleScene } from "./excalidrawScenes";

const fence = (scene: string): string => `\`\`\`excalidraw\n${scene}\n\`\`\`\n`;

const DOCUMENT = [
  "# Export",
  "",
  fence(sampleScene([{ text: "Exported", fontFamily: EXCALIFONT }, { text: "code", fontFamily: CASCADIA }])),
  "```{excalidraw} drawings/a.excalidraw",
  ":caption: A caption",
  "```",
  "",
  fence("{not json"),
].join("\n");

for (const themeId of ["light", "dark"]) {
  // @tests_req SwRS-MDOKFSTUDIO-DIAG-131#S1
  // @tests_req SwRS-MDOKFSTUDIO-DIAG-133#S1
  test(`the HTML export keeps a drawn Excalidraw figure as its picture and a failed one with its source (${themeId} page)`, async (t) => {
    const opened = await openPreviewPage(DOCUMENT, { "drawings/a.excalidraw": sampleScene([{ text: "From a file", fontFamily: CASCADIA }]) }, themeId, undefined, "excalidraw", { pageRuntime: true });
    if (!opened) {
      t.skip("no Chromium can start here (run `just dev` to install it)");
      return;
    }
    try {
      const { page, browser } = opened;
      await page.waitForFunction(() => document.querySelectorAll('.myst-excalidraw-diagram[data-render-state="rendered"]').length === 2
        && document.querySelectorAll('.myst-excalidraw-diagram[data-render-state="error"]').length === 1, undefined, { timeout: 60_000 });
      const taken = await build({
        stdin: { contents: 'import { takeExportSnapshot } from "./src/page/modules/exportSnapshot"; globalThis.__snapshot = () => takeExportSnapshot(document, window);', resolveDir: path.resolve(__dirname, "../.."), loader: "ts" },
        bundle: true, write: false, platform: "browser", format: "iife", logLevel: "silent",
      });
      const snapshot = await page.evaluate(`${taken.outputFiles[0]!.text}\n__snapshot()`) as ExportSnapshot;
      const { html } = buildHtmlExport(snapshot, { stem: "excalidraw", maxContentWidth: 0, imageData: () => undefined });
      assert.doesNotMatch(html, /<script/iu, "the export carries no script");
      assert.doesNotMatch(html, /esm\.sh/u, "the export refers to no CDN");

      const exported = await browser.newPage();
      await exported.setContent(html);
      await exported.waitForFunction(() => [...document.querySelectorAll<HTMLImageElement>(".myst-excalidraw-diagram > img")].every((image) => image.complete));
      const figures = await exported.evaluate(() => [...document.querySelectorAll(".myst-excalidraw-figure")].map((figure) => {
        const diagram = figure.querySelector(".myst-excalidraw-diagram")!;
        const image = diagram.querySelector<HTMLImageElement>("img");
        const source = figure.querySelector<HTMLElement>(":scope > details.myst-diagram-source")!;
        return {
          state: diagram.getAttribute("data-render-state"),
          loaded: image === null ? null : image.naturalWidth > 0,
          dataImage: image === null ? null : image.src.startsWith("data:image/svg+xml"),
          filtered: image === null ? null : decodeURIComponent(image.src).includes('filter="invert('),
          fonts: image === null ? null : decodeURIComponent(image.src).includes("data:font/woff2;base64,"),
          error: diagram.querySelector(".myst-diagram-error pre")?.textContent ?? null,
          sourceDisplay: window.getComputedStyle(source).display,
          linked: figure.querySelector("a.myst-diagram-file") !== null,
          caption: figure.querySelector("figcaption")?.textContent ?? null,
        };
      }));
      assert.equal(figures.length, 3);
      assert.deepEqual(figures[0], { state: "rendered", loaded: true, dataImage: true, filtered: themeId === "dark", fonts: true, error: null, sourceDisplay: "none", linked: false, caption: null });
      assert.equal(figures[1]!.state, "rendered");
      assert.equal(figures[1]!.loaded, true);
      assert.equal(figures[1]!.linked, false, "the link to a relative file is unwrapped, as every relative link of an export");
      assert.match(figures[1]!.caption ?? "", /A caption/u);
      assert.equal(figures[2]!.state, "error");
      assert.match(figures[2]!.error ?? "", /not valid JSON/u);
      assert.equal(figures[2]!.sourceDisplay, "block", "the failed figure shows its source in the export too");
    } finally {
      await opened.close();
    }
  });
}
