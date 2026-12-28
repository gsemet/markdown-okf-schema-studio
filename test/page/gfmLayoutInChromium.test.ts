/**
 * GFM scenarios that need a real page: the sizes of body text and table cells under a zoom, an inline
 * code identifier exactly as wide as the room it has, and the look of a diff block nested in another
 * block. The page is the real preview (render pipeline, shipped stylesheet, page runtime built from
 * `src/`) in Chromium. Skipped when no Chromium can start here, unless STUDIO_REQUIRE_CHROMIUM=1.
 */
import * as assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import type { Page } from "playwright-core";

import { buildPage, closePages, drawn, fileBrowser, openPage } from "./chromiumPage";

const CONTENT = "#sphinx-myst-preview-content";

/** Opens the preview of a document in Chromium, reads it with `body` and closes it. */
async function shown(t: TestContext, markdown: string, body: (page: Page) => Promise<void>): Promise<void> {
  const browser = await fileBrowser(t);
  if (!browser) return;
  try {
    await body(await openPage(browser, await buildPage(markdown)));
  } finally {
    await closePages(browser);
  }
}

// @tests_req SwRS-MDOKFSTUDIO-GFM-001#S1
test("at 120 % a paragraph and a table cell share the zoomed size and the preview line height", async (t) => {
  await shown(t, "A paragraph of body text.\n\n| Head |\n| ---- |\n| A cell |\n", zoomedTypography);
});

async function zoomedTypography(page: Page): Promise<void> {
  // The variables a VS Code webview takes from the Markdown preview settings.
  await page.evaluate(() => {
    document.documentElement.style.setProperty("--studio-markdown-font-size", "15px");
    document.documentElement.style.setProperty("--studio-markdown-line-height", "1.8");
  });
  await page.locator("[data-sphinx-preview-toolbar-collapse]").click();
  const zoomIn = page.locator("[data-sphinx-preview-zoom-in]");
  await zoomIn.click();
  await zoomIn.click();
  await drawn(page);
  const read = (selector: string) => page.locator(`${CONTENT} ${selector}`).first().evaluate((element) => {
    const style = getComputedStyle(element);
    return { size: style.fontSize, height: style.lineHeight, family: style.fontFamily };
  });
  const paragraph = await read("p");
  assert.equal(paragraph.size, "18px", "15 px at 120 %");
  assert.equal(paragraph.height, "32.4px", "1.8 times the zoomed size");
  assert.deepEqual(await read("td"), paragraph, "the cell uses the same font and line height");
}

// @tests_req SwRS-MDOKFSTUDIO-GFM-002#S3
test("an inline code identifier exactly as wide as the column neither overflows nor wraps", async (t) => {
  // The paragraphs above keep the identifier clear of the floating toolbar at the top of the page.
  await shown(t, "# Ledger\n\nOne.\n\nTwo.\n\nThree.\n\n`depot_ledger_reconciliation_identifier_of_the_northern_depot_v2`\n", exactFit);
});

async function exactFit(page: Page): Promise<void> {
  const measure = () => page.evaluate((content) => {
    const paragraph = document.querySelector<HTMLElement>(`${content} p:last-of-type`)!;
    const code = paragraph.querySelector("code")!;
    return {
      column: paragraph.getBoundingClientRect().width,
      code: code.getBoundingClientRect().width,
      lines: code.getClientRects().length,
      overflow: document.documentElement.scrollWidth - window.innerWidth,
    };
  }, CONTENT);
  const wide = await measure();
  assert.equal(wide.lines, 1);
  // The narrowest window whose column still holds the identifier: the two are then the same width.
  let low = 100;
  let high = 800;
  while (high - low > 1) {
    const width = Math.floor((low + high) / 2);
    await resize(page, width);
    if ((await measure()).column >= wide.code) high = width; else low = width;
  }
  await resize(page, high);
  const exact = await measure();
  assert.ok(exact.column - exact.code < 1, `a ${exact.code} px identifier in a ${exact.column} px column`);
  assert.equal(exact.lines, 1, "no needless wrap");
  assert.ok(exact.overflow <= 0, "no horizontal overflow");
  // A column a few pixels short does wrap it, so the line above is a real reading.
  await resize(page, high - 8);
  const short = await measure();
  assert.ok(short.lines > 1, "the narrower column wraps the identifier");
  assert.ok(short.overflow <= 0, "still no horizontal overflow");
}

async function resize(page: Page, width: number): Promise<void> {
  await page.setViewportSize({ width, height: 600 });
  await drawn(page);
}

const DIFF = ["```diff", "+added", "-removed", " context", "```"];
const indented = (prefix: string): string => DIFF.map((line) => `${prefix}${line}`).join("\n");

// @tests_req SwRS-MDOKFSTUDIO-GFM-009#S3
// @tests_req SwRS-MDOKFSTUDIO-GFM-009#S4
test("a diff block nested in a list or an admonition spans its container with the same look", async (t) => {
  const markdown = [DIFF.join("\n"), "- item", indented("  "), ":::{note}", DIFF.join("\n"), ":::", ""].join("\n\n");
  await shown(t, markdown, sameLookWhereNested);
});

async function sameLookWhereNested(page: Page): Promise<void> {
  const blocks = () => page.locator(`${CONTENT} pre.myst-code-block-diff`).evaluateAll((elements) => elements.map((element) => {
    const style = getComputedStyle(element);
    const container = element.parentElement!;
    const padding = getComputedStyle(container);
    return {
      look: { border: style.borderTopWidth, radius: style.borderTopLeftRadius },
      short: Math.abs(container.clientWidth - parseFloat(padding.paddingLeft) - parseFloat(padding.paddingRight)
        - element.getBoundingClientRect().width),
      parent: container.closest("li, .admonition")?.localName ?? "",
    };
  }));
  const check = async (look: { border: string; radius: string }) => {
    await drawn(page);
    const shown = await blocks();
    assert.equal(shown.length, 3);
    assert.ok(shown.slice(1).every((block) => block.parent !== ""), "the second and third blocks are nested");
    for (const block of shown) {
      assert.deepEqual(block.look, look);
      assert.ok(block.short <= 1, `the panel is ${block.short} px short of its container`);
    }
  };
  // The dark code background (on by default) draws a 1 px rounded edge; without it the panel is square.
  await check({ border: "1px", radius: "4px" });
  await page.evaluate(() => document.documentElement.setAttribute("data-okf-code-dark-background", "false"));
  await check({ border: "0px", radius: "0px" });
}
