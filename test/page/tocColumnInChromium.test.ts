/**
 * The room the table of contents column takes beside the text, on the real built page in Chromium.
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import type { Page } from "playwright-core";

import { buildPage, closePages, drawn, fileBrowser, openPage, TIMEOUT_MS } from "./chromiumPage";

const columns = Array.from({ length: 10 }, (_, index) => index + 1);
const MARKDOWN = `# Title\n\n## Section\n\n${"Running text of the page. ".repeat(40)}\n\n| ${columns.map((column) => `Heading ${column}`).join(" | ")} |\n|${columns.map(() => "---").join("|")}|\n| ${columns.map((column) => `a longer cell value ${column}`).join(" | ")} |\n`;

async function unroll(page: Page): Promise<void> {
  const collapse = page.locator("[data-sphinx-preview-toolbar-collapse]");
  if (await collapse.getAttribute("aria-expanded") === "false") await collapse.click();
}

async function press(page: Page, selector: string): Promise<void> {
  await unroll(page);
  await page.locator(selector).click();
  await drawn(page);
}

/** The column, the rail, the text and the sideways overflow of the page. */
const layout = (page: Page) => page.evaluate(() => {
  const nav = document.querySelector<HTMLElement>("nav[data-sphinx-preview-toc]")!;
  const rail = document.querySelector<HTMLElement>("[data-sphinx-preview-toc-rail]");
  const content = document.querySelector("#sphinx-myst-preview-content")!;
  const box = nav.getBoundingClientRect();
  const view = document.documentElement.clientWidth;
  return {
    shown: getComputedStyle(nav).display !== "none" && getComputedStyle(nav).visibility !== "hidden",
    rail: rail !== null && getComputedStyle(rail).display !== "none",
    left: box.left,
    width: Math.round(box.width),
    gap: Math.round(view - box.right),
    contentRight: content.getBoundingClientRect().right,
    area: document.body.clientWidth - Number.parseFloat(getComputedStyle(document.body).paddingLeft)
      - Number.parseFloat(getComputedStyle(document.body).paddingRight),
    widest: Math.max(content.getBoundingClientRect().right,
      ...[...content.querySelectorAll("table")].map((table) => (table.parentElement === content ? table : table.parentElement!).getBoundingClientRect().right)),
    overflow: document.documentElement.scrollWidth - view,
  };
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-048#S2
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-048#S3
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-049#S4
test("the open column takes 256 px on a wide pane and only its rail on a narrow one", { timeout: 2 * TIMEOUT_MS }, async (t) => {
  const browser = await fileBrowser(t);
  if (!browser) return;
  try {
    const page = await openPage(browser, await buildPage(MARKDOWN));
    await page.setViewportSize({ width: 900, height: 600 });
    await drawn(page);
    const nav = (await page.$("nav[data-sphinx-preview-toc]"))!;
    assert.equal(await nav.getAttribute("aria-label"), "Table of contents");
    const closed = await layout(page);
    assert.equal(closed.shown, false, "the stylesheet hides the closed column");

    await press(page, "[data-sphinx-preview-toc-toggle]");
    assert.equal(await nav.evaluate((element) => element === document.querySelector("nav[data-sphinx-preview-toc]")), true);
    const open = await layout(page);
    assert.deepEqual([open.shown, open.width, open.gap, open.overflow <= 1], [true, 240, 16, true]);
    assert.equal(closed.area - open.area, 256);

    await page.setViewportSize({ width: 760, height: 600 });
    await drawn(page);
    assert.equal((await layout(page)).shown, true, "shown at exactly 760 px");

    await page.setViewportSize({ width: 460, height: 600 });
    await drawn(page);
    const narrow = await layout(page);
    assert.equal(await page.locator("html").getAttribute("data-sphinx-preview-toc"), "open");
    assert.equal(await page.locator("[data-sphinx-preview-toc-toggle]").getAttribute("aria-pressed"), "true");
    assert.deepEqual([narrow.shown, narrow.rail], [false, true]);
    await press(page, "[data-sphinx-preview-toc-toggle]");
    const narrowClosed = await layout(page);
    assert.equal(Math.round(narrowClosed.contentRight - narrow.contentRight), 16, "the room of the rail only");
    await press(page, "[data-sphinx-preview-toc-toggle]");
    await page.locator("[data-sphinx-preview-toc-rail]").hover();
    await page.waitForFunction(() => getComputedStyle(document.querySelector("nav[data-sphinx-preview-toc]")!).display !== "none");

    await page.mouse.move(100, 300);
    await page.setViewportSize({ width: 900, height: 600 });
    await drawn(page);
    const wideAgain = await layout(page);
    assert.deepEqual([wideAgain.shown, wideAgain.rail], [true, false]);
  } finally {
    await closePages(browser);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-048#S5
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-048#S6
test("the text and a wide table end before the open column in Margin, Full width and at 200 % zoom", { timeout: 2 * TIMEOUT_MS }, async (t) => {
  const browser = await fileBrowser(t);
  if (!browser) return;
  try {
    const page = await openPage(browser, await buildPage(MARKDOWN));
    await page.setViewportSize({ width: 900, height: 600 });
    await press(page, "[data-sphinx-preview-toc-toggle]");
    const width = page.locator("[data-sphinx-preview-width-toggle]");
    const clear = async (what: string): Promise<void> => {
      const at = await layout(page);
      assert.ok(at.shown && at.widest <= at.left, `${what}: the text ends at ${at.widest}, the column starts at ${at.left}`);
      assert.ok(at.overflow <= 1, `${what}: ${at.overflow} px of sideways overflow`);
    };
    for (const mode of ["margin", "full"]) {
      for (let presses = 0; presses < 3 && await width.getAttribute("data-width-mode") !== mode; presses += 1) {
        await press(page, "[data-sphinx-preview-width-toggle]");
      }
      assert.equal(await width.getAttribute("data-width-mode"), mode);
      await clear(mode);
    }

    await page.setViewportSize({ width: 1400, height: 700 });
    await drawn(page);
    const zoomIn = page.locator("[data-sphinx-preview-zoom-in]");
    for (let presses = 0; presses < 20 && await zoomIn.isEnabled(); presses += 1) await press(page, "[data-sphinx-preview-zoom-in]");
    assert.equal(await zoomIn.isEnabled(), false, "200 % is the last step");
    await clear("200 %");
  } finally {
    await closePages(browser);
  }
});
