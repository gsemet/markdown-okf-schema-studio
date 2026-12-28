/**
 * Where the sticky heading band sits and how it looks, on the real built page in Chromium.
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import type { Page } from "playwright-core";

import { buildPage, closePages, drawn, fileBrowser, openPage, TIMEOUT_MS } from "./chromiumPage";

const paragraphs = Array.from({ length: 60 }, (_, index) => `Paragraph ${index + 1} ${"of long running text ".repeat(12)}.`).join("\n\n");
const MARKDOWN = `# Title\n\n## Section\n\n${paragraphs}\n`;

/** Presses the Table of contents button, unrolling the toolbar first when it is rolled up. */
async function pressTableOfContents(page: Page): Promise<void> {
  const collapse = page.locator("[data-sphinx-preview-toolbar-collapse]");
  if (await collapse.getAttribute("aria-expanded") === "false") await collapse.click();
  await page.locator("[data-sphinx-preview-toc-toggle]").click();
  await drawn(page);
}

/** Scrolls into the section so that the band shows its two lines. */
async function showBand(page: Page): Promise<void> {
  await page.evaluate(() => window.scrollTo(0, 800));
  await page.waitForFunction(() => document.querySelector<HTMLElement>("[data-sphinx-preview-sticky-headings]")?.hidden === false);
  await drawn(page);
}

/** The left edge of the text of the band and of the column, and the sizes of the band and of the contents column. */
const edges = (page: Page): Promise<{ bandText: number; contentText: number; bandWidth: number; bandRight: number; tocLeft: number }> =>
  page.evaluate(() => {
    const textLeft = (element: Element): number =>
      element.getBoundingClientRect().left + Number.parseFloat(getComputedStyle(element).paddingLeft);
    const band = document.querySelector("[data-sphinx-preview-sticky-headings]")!;
    return {
      bandText: textLeft(band),
      contentText: textLeft(document.querySelector("#sphinx-myst-preview-content")!),
      bandWidth: band.getBoundingClientRect().width,
      bandRight: band.getBoundingClientRect().right,
      tocLeft: document.querySelector("nav[data-sphinx-preview-toc]")!.getBoundingClientRect().left,
    };
  });

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-045#S2
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-045#S3
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-045#S6
test("the band lets a click through, starts where the text starts and makes room for the open table of contents", { timeout: 2 * TIMEOUT_MS }, async (t) => {
  const browser = await fileBrowser(t);
  if (!browser) return;
  try {
    const page = await openPage(browser, await buildPage(MARKDOWN));
    for (const width of [900, 460]) {
      await page.setViewportSize({ width, height: 600 });
      await showBand(page);
      const at = await edges(page);
      assert.ok(Math.abs(at.bandText - at.contentText) <= 1, `${width} px: band text at ${at.bandText}, column at ${at.contentText}`);
    }

    await page.setViewportSize({ width: 900, height: 600 });
    await showBand(page);
    const box = (await page.locator("[data-sphinx-preview-sticky-headings]").boundingBox())!;
    await page.evaluate(() => document.addEventListener("click", (event) => {
      (window as unknown as { __clicked: string }).__clicked = (event.target as Element).closest("#sphinx-myst-preview-content")
        ? "content" : (event.target as Element).outerHTML.slice(0, 80);
    }, true));
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    assert.equal(await page.evaluate(() => (window as unknown as { __clicked: string }).__clicked), "content");

    const closed = await edges(page);
    await pressTableOfContents(page);
    const open = await edges(page);
    assert.equal(Math.round(closed.bandWidth - open.bandWidth), 256);
    assert.ok(open.bandRight <= open.tocLeft, `band ends at ${open.bandRight}, the column starts at ${open.tocLeft}`);

    // Narrow pane, the button still pressed: no column, and only the rail is taken from the band.
    await page.setViewportSize({ width: 460, height: 600 });
    await showBand(page);
    assert.equal(await page.locator("nav[data-sphinx-preview-toc]").isVisible(), false);
    const pressed = await edges(page);
    await pressTableOfContents(page);
    await showBand(page);
    const released = await edges(page);
    assert.equal(Math.round(released.bandWidth - pressed.bandWidth), 16);
  } finally {
    await closePages(browser);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-045#S8
test("the band is flat and bold, with the rule of the first heading below it", { timeout: 2 * TIMEOUT_MS }, async (t) => {
  const browser = await fileBrowser(t);
  if (!browser) return;
  try {
    const page = await openPage(browser, await buildPage(MARKDOWN));
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector("[data-sphinx-preview-sticky-headings]")!).boxShadow), "none");
    await showBand(page);
    const style = await page.evaluate(() => {
      const band = getComputedStyle(document.querySelector("[data-sphinx-preview-sticky-headings]")!);
      return {
        weight: Number(band.fontWeight), bodyWeight: Number(getComputedStyle(document.body).fontWeight), radius: band.borderRadius,
        border: band.borderBottomWidth, colour: band.borderBottomColor,
        headingColour: getComputedStyle(document.querySelector("#sphinx-myst-preview-content h1")!).borderBottomColor,
      };
    });
    assert.ok(style.weight >= 600 && style.weight > style.bodyWeight, `weight ${style.weight}, body ${style.bodyWeight}`);
    assert.equal(style.radius, "0px");
    assert.equal(style.border, "1px");
    assert.equal(style.colour, style.headingColour);
  } finally {
    await closePages(browser);
  }
});
