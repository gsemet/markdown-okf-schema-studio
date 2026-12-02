/**
 * Requirement test of the HTML export of draw.io figures, with the shipped drawer in headless
 * Chromium: the export holds each drawing as its picture (a `data:` SVG image the exported page
 * shows), in the look of the page it was exported from (the dark marker, and the light panel of a
 * drawing without adaptive colours), a figure that failed with its reason and its source shown, and
 * no script. Skipped, with a message, when no Chromium starts.
 */
import * as assert from "node:assert/strict";
import * as path from "node:path";
import { test } from "node:test";

import { build } from "esbuild";

import type { ExportSnapshot } from "../../src/core/export/exportSnapshot";
import { buildHtmlExport } from "../../src/core/export/htmlExport";
import { openPreviewPage } from "./chartPage";
import { THEME_AUTO_FILE, THEME_NONE_FILE, TWO_BOXES } from "./drawioScenes";

const DOCUMENT = [
  "# Export",
  "",
  "```{drawio} drawings/auto.drawio",
  ":caption: A caption",
  "```",
  "",
  "```{drawio} drawings/none.drawio",
  "```",
  "",
  `\`\`\`drawio\n${TWO_BOXES}\n\`\`\``,
  "",
  "```drawio",
  "<mxfile>",
  "```",
  "",
].join("\n");

const FILES = { "drawings/auto.drawio": THEME_AUTO_FILE, "drawings/none.drawio": THEME_NONE_FILE };

for (const themeId of ["light", "dark"]) {
  // @tests_req SwRS-MDOKFSTUDIO-DIAG-128#S1
  // @tests_req SwRS-MDOKFSTUDIO-DIAG-140#S1
  // @tests_req SwRS-MDOKFSTUDIO-DIAG-142#S1
  test(`the HTML export keeps a drawn draw.io figure as its picture, in the page's look, and a failed one with its source (${themeId} page)`, async (t) => {
    const opened = await openPreviewPage(DOCUMENT, FILES, themeId, undefined, "drawio", { pageRuntime: true });
    if (!opened) {
      t.skip("no Chromium can start here (run `just dev` to install it)");
      return;
    }
    try {
      const { page, browser } = opened;
      await page.waitForFunction(() => document.querySelectorAll('.myst-drawio-diagram[data-render-state="rendered"]').length === 3
        && document.querySelectorAll('.myst-drawio-diagram[data-render-state="error"]').length === 1, undefined, { timeout: 60_000 });
      const taken = await build({
        stdin: { contents: 'import { takeExportSnapshot } from "./src/page/modules/exportSnapshot"; globalThis.__snapshot = () => takeExportSnapshot(document, window);', resolveDir: path.resolve(__dirname, "../.."), loader: "ts" },
        bundle: true, write: false, platform: "browser", format: "iife", logLevel: "silent",
      });
      const snapshot = await page.evaluate(`${taken.outputFiles[0]!.text}\n__snapshot()`) as ExportSnapshot;
      const { html } = buildHtmlExport(snapshot, { stem: "drawio", maxContentWidth: 0, imageData: () => undefined });
      assert.doesNotMatch(html, /<script/iu, "the export carries no script");

      const exported = await browser.newPage();
      await exported.setContent(html);
      await exported.waitForFunction(() => [...document.querySelectorAll<HTMLImageElement>(".myst-drawio-diagram > img")].every((image) => image.complete));
      const figures = await exported.evaluate(() => [...document.querySelectorAll(".myst-drawio-figure")].map((figure) => {
        const diagram = figure.querySelector(".myst-drawio-diagram")!;
        const image = diagram.querySelector<HTMLImageElement>("img");
        const svg = image === null ? "" : decodeURIComponent(image.src.slice(image.src.indexOf(",") + 1));
        const source = figure.querySelector<HTMLElement>(":scope > details.myst-diagram-source")!;
        const view = /viewBox="([^"]+)"/u.exec(svg)?.[1]?.split(/\s+/u) ?? [];
        return {
          state: diagram.getAttribute("data-render-state"),
          loaded: image === null ? null : image.naturalWidth > 0,
          dataImage: image === null ? null : image.src.startsWith("data:image/svg+xml"),
          scheme: /color-scheme:\s*(dark|light)/u.exec(svg)?.[1] ?? null,
          panel: new RegExp(`<rect x="${view[0]}" y="${view[1]}" width="${view[2]}" height="${view[3]}" fill="#ffffff"`, "u").test(svg),
          error: diagram.querySelector(".myst-diagram-error pre")?.textContent ?? null,
          sourceDisplay: window.getComputedStyle(source).display,
          linked: figure.querySelector("a.myst-diagram-file") !== null,
          caption: figure.querySelector("figcaption")?.textContent ?? null,
        };
      }));
      const look = themeId === "dark" ? "dark" : "light";
      assert.equal(figures.length, 4);
      assert.deepEqual(figures[0], { state: "rendered", loaded: true, dataImage: true, scheme: look, panel: false, error: null, sourceDisplay: "none", linked: false, caption: figures[0]!.caption }, "an adaptive drawing carries the look of the page");
      assert.match(figures[0]!.caption ?? "", /A caption/u);
      assert.equal(figures[1]!.scheme, "light", "a drawing without adaptive colours has one look, the light one");
      assert.equal(figures[1]!.panel, themeId === "dark", "a drawing without adaptive colours sits on a light panel in a dark page only");
      assert.equal(figures[1]!.loaded, true);
      assert.equal(figures[2]!.state, "rendered");
      assert.equal(figures[2]!.loaded, true);
      assert.equal(figures[3]!.state, "error");
      assert.match(figures[3]!.error ?? "", /Not a draw\.io file/u);
      assert.equal(figures[3]!.sourceDisplay, "block", "the failed figure shows its source in the export too");
    } finally {
      await opened.close();
    }
  });
}
