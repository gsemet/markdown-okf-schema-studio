/**
 * Each engine draws in the standalone page in a sandboxed frame (Chromium): one document per engine
 * (Mermaid, the formulas of KaTeX, Vega, the built-in PlantUML, Excalidraw, draw.io), checked in pixels
 * in the light theme and, after a `themeChanged` of the host, in the dark one, with no request by URL
 * and no policy violation (so no `eval`, no `new Function` and no WebAssembly compilation runs). Only
 * Mermaid and PlantUML may log the style violations their pages log in VS Code as well; the other
 * engines and the formulas may log none. Skipped, with a message, when no Chromium starts
 * (`STUDIO_REQUIRE_CHROMIUM=1` makes that a failure).
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import { assembleStandalonePage } from "../../src/core/preview/standalonePage";
import { STANDALONE_THEMES } from "../../src/core/preview/themeTokens";
import { launch, TIMEOUT_MS } from "./chromiumPage";
import {
  builtPage, colourOf, documentOf, ENGINES, eventually, type Engine, IDENTITY, legibleInk, lookup, open, rendered, unexpected,
} from "./standaloneFrameHarness";

/** The engines whose figures set inline styles while they draw, in VS Code as well. */
const DRAWS_WITH_INLINE_STYLES: readonly Engine[] = ["mermaid", "plantuml"];

const BACKGROUNDS = {
  light: colourOf(STANDALONE_THEMES.light["editor-background"]),
  dark: colourOf(STANDALONE_THEMES.dark["editor-background"]),
};

for (const engine of ENGINES) {
  // @tests_req SwRS-MDOKFSTUDIO-TRUST-096#S1
  // @tests_req SwRS-MDOKFSTUDIO-DIAG-144#S1
  test(`${engine} draws in the sandboxed frame, light and dark, and loads nothing by URL`, { timeout: 6 * TIMEOUT_MS }, async (t) => {
    const browser = await launch(t);
    if (!browser) return;
    try {
      const page = await builtPage(documentOf([engine]), { themeKind: 1 });
      const opened = await open(browser, assembleStandalonePage(page.html, page.nonce, lookup()));
      try {
        const frame = opened.frame();
        await rendered(frame, engine);
        const figure = `.myst-${engine}-diagram`;
        await eventually(async () => (await legibleInk(frame, figure, BACKGROUNDS.light)) >= 100, `${engine} draws legible ink in the light theme`);

        await opened.send({ type: "themeChanged", ...IDENTITY, themeKind: 2 });
        await eventually(async () => (await legibleInk(frame, figure, BACKGROUNDS.dark)) >= 100, `${engine} draws legible ink in the dark theme`);

        assert.deepEqual(unexpected(opened.problems, DRAWS_WITH_INLINE_STYLES.includes(engine)), [],
          "no request by URL, no other policy violation, no other console error");
        assert.deepEqual(opened.host.requests, ["/"], "the host served its page and nothing else");
      } finally {
        await opened.close();
      }
    } finally {
      await browser.close();
    }
  });
}

// @tests_req SwRS-MDOKFSTUDIO-MYST-103#S1
test("a formula is drawn with the fonts that came with the page, light and dark, and loads nothing by URL", { timeout: 6 * TIMEOUT_MS }, async (t) => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    const page = await builtPage(documentOf([]), { themeKind: 1 });
    const opened = await open(browser, assembleStandalonePage(page.html, page.nonce, lookup()));
    try {
      const frame = opened.frame();
      await frame.waitForSelector(".katex");

      // The formula's fonts are the page's own, from `data:` URLs: loaded, with no request for them.
      const fonts = await frame.evaluate(async () => {
        await document.fonts.ready;
        return [...document.fonts].filter((font) => font.status === "loaded").map((font) => font.family);
      });
      assert.ok(fonts.some((family) => family.startsWith("KaTeX_")), `a KaTeX font is loaded: ${fonts.join(", ")}`);

      await eventually(async () => (await legibleInk(frame, ".katex", BACKGROUNDS.light)) >= 20, "the formula has legible ink in the light theme");
      await opened.send({ type: "themeChanged", ...IDENTITY, themeKind: 2 });
      await eventually(async () => (await legibleInk(frame, ".katex", BACKGROUNDS.dark)) >= 20, "the formula has legible ink in the dark theme");

      assert.deepEqual(unexpected(opened.problems), [], "no request by URL, no policy violation, no other console error");
      assert.deepEqual(opened.host.requests, ["/"], "the host served its page and nothing else");
    } finally {
      await opened.close();
    }
  } finally {
    await browser.close();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-144#S2
test("a document with no figure gets no engine element, and no engine runs", { timeout: 6 * TIMEOUT_MS }, async (t) => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    const page = await builtPage("# Plain\n\nJust a paragraph, and a [link](https://example.com/).\n", { themeKind: 1 });
    const opened = await open(browser, assembleStandalonePage(page.html, page.nonce, lookup()));
    try {
      const frame = opened.frame();
      await frame.waitForSelector("h1");
      const engines = ENGINES.map((engine) => `script[data-sphinx-preview-${engine}]`).join(", ");
      assert.equal(await frame.locator(engines).count(), 0, "no engine element");
      assert.equal(await frame.locator("[data-render-state]").count(), 0, "no figure");
      assert.deepEqual(unexpected(opened.problems), []);
    } finally {
      await opened.close();
    }
  } finally {
    await browser.close();
  }
});
