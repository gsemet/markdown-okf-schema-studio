/**
 * Where the floating toolbar of the preview sits and what it covers, on the real built page in
 * Chromium.
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import { toolbarLayout } from "../shared/previewPageFacts";
import { buildPage, closePages, drawn, fileBrowser, openPage, TIMEOUT_MS } from "./chromiumPage";

const MARKDOWN = `# Title\n\n${Array.from({ length: 80 }, (_, index) => `Paragraph ${index + 1} ${"of long running text ".repeat(12)}.`).join("\n\n")}\n`;

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-035#S6
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-035#S7
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-051#S1
test("the toolbar is as wide as its first row, keeps its place while the text scrolls under it and covers it", { timeout: 2 * TIMEOUT_MS }, async (t) => {
  const browser = await fileBrowser(t);
  if (!browser) return;
  try {
    const page = await openPage(browser, await buildPage(MARKDOWN));
    // The host has sent no history state yet: both buttons are still disabled.
    for (const button of ["[data-sphinx-preview-back]", "[data-sphinx-preview-next]"]) {
      assert.equal(await page.locator(button).isDisabled(), true, button);
    }
    await page.setViewportSize({ width: 420, height: 600 });
    const toolbar = page.locator("[data-sphinx-preview-toolbar]");
    const collapse = page.locator("[data-sphinx-preview-toolbar-collapse]");
    if (await collapse.getAttribute("aria-expanded") === "false") await collapse.click();
    await drawn(page);
    assert.deepEqual((await page.evaluate(toolbarLayout)).rows, [4, 4, 4, 4]);
    const atTop = (await toolbar.boundingBox())!;
    assert.equal(Math.round(atTop.width), 134, "four buttons wide");
    await page.evaluate(() => window.scrollTo(0, 1500));
    await drawn(page);
    const scrolled = (await toolbar.boundingBox())!;
    assert.deepEqual([Math.round(scrolled.x), Math.round(scrolled.y)], [Math.round(atTop.x), Math.round(atTop.y)],
      "the toolbar keeps its place");
    assert.ok(420 - (scrolled.x + scrolled.width) < 40 && scrolled.y < 40, "at the top right");
    const covered = await page.evaluate((box) => {
      const x = box.x + box.width / 2;
      let textUnder = false;
      for (let y = box.y + 4; y < box.y + box.height - 4; y += 4) {
        const stack = document.elementsFromPoint(x, y);
        if (!stack[0]?.closest("[data-sphinx-preview-toolbar]")) return "the text is drawn over the toolbar";
        textUnder ||= stack.some((element) => element.closest("#sphinx-myst-preview-content p") !== null);
      }
      return textUnder ? "covered" : "no text under the toolbar";
    }, scrolled);
    assert.equal(covered, "covered");
  } finally {
    await closePages(browser);
  }
});

/** The buttons of the rows in Tab order, by their data attribute; Back and Next are disabled until the host sends a history. */
const TAB_ORDER = [
  "refresh", "edit-toggle", "export", "toolbar-collapse", "anchor", "theme-toggle",
  "width-toggle", "fold-toggle", "zoom-out", "zoom-in", "toc-toggle", "sbs-toggle", "diff-toggle", "comments-toggle",
];

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-035#S2
test("at 900 px the toolbar has four named rows in Tab order, as wide as its first row, in every theme", { timeout: 2 * TIMEOUT_MS }, async (t) => {
  const browser = await fileBrowser(t);
  if (!browser) return;
  try {
    const page = await openPage(browser, await buildPage(MARKDOWN));
    await page.setViewportSize({ width: 900, height: 600 });
    const collapse = page.locator("[data-sphinx-preview-toolbar-collapse]");
    if (await collapse.getAttribute("aria-expanded") === "false") await collapse.click();
    const themes = new Set<string | null>();
    for (let press = 0; press < 4; press += 1) {
      await page.locator("[data-sphinx-preview-theme-toggle]").click();
      await drawn(page);
      themes.add(await page.locator("html").getAttribute("data-sphinx-preview-theme-mode"));
      assert.deepEqual(await page.locator("[data-sphinx-preview-toolbar-row]").evaluateAll((rows) => rows.map((row) =>
        [row.getAttribute("data-sphinx-preview-toolbar-row"), row.querySelectorAll("button").length])),
      [["main", 4], ["navigation", 4], ["view", 4], ["review", 4]]);
      assert.deepEqual((await page.evaluate(toolbarLayout)).rows, [4, 4, 4, 4]);
      assert.equal(Math.round((await page.locator("[data-sphinx-preview-toolbar]").boundingBox())!.width), 134);
    }
    assert.equal(themes.size, 4, "every theme mode");

    await page.locator("[data-sphinx-preview-refresh]").focus();
    const reached: string[] = [];
    for (let step = 0; step < TAB_ORDER.length; step += 1) {
      reached.push(await page.evaluate(() => [...document.activeElement?.attributes ?? []]
        .map((attribute) => /^data-sphinx-preview-(.+)$/u.exec(attribute.name)?.[1]).find(Boolean) ?? "none"));
      await page.keyboard.press("Tab");
    }
    assert.deepEqual(reached, TAB_ORDER);
  } finally {
    await closePages(browser);
  }
});
