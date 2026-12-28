/**
 * Replace in the find bar of the embedded Studio in a real Chromium (CR 679): the match that follows the
 * replaced one is current and in the window, after the last one the first, also when the replacement
 * matches the query again, sits in a folded section or is the same text. Skipped, with a message, when no
 * Chromium starts or the web host is not built (`STUDIO_REQUIRE_CHROMIUM=1` makes that a failure).
 */
import * as assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import type { Frame, Page } from "playwright-core";

import { TIMEOUT_MS } from "../page/chromiumPage";
import { appState, callStudio, launchHost, openHostPage, startStudio } from "./hostPage";

/** Paragraphs that put what follows them more than one window further down. */
const filler = (from: number): string =>
  Array.from({ length: 40 }, (_, index) => `Filler paragraph ${from + index}.`).join("\n\n");

const TEXT = [
  "# Replace", "zebra one.", filler(100), "zebra two.", filler(200), "zebra three.", filler(300),
].join("\n\n") + "\n";

/** The second match is in a section of its own, which a test folds. */
const FOLDABLE = [
  "# Replace", "zebra one.", filler(100), "## Folded", "zebra two.", "## End", filler(200),
].join("\n\n") + "\n";

interface Shown {
  count: string;
  /** The text of the paragraph that holds the current match. */
  paragraph: string;
  inWindow: boolean;
}

const read = (frame: Frame): Promise<Shown> => frame.evaluate(() => {
  const range = Array.from(CSS.highlights.get("studio-find-current") ?? [])[0] as Range | undefined;
  const box = range?.getBoundingClientRect();
  return {
    count: document.querySelector("[data-find-count]")?.textContent ?? "",
    paragraph: range?.startContainer.textContent ?? "",
    inWindow: box !== undefined && box.height > 0 && box.top >= 0 && box.bottom <= window.innerHeight,
  };
});

/**
 * The bar reads `count` with its current match in `paragraph`, in the window, and stays so: the content
 * update that follows a replacement does not take the page back.
 */
async function shows(page: Page, frame: Frame, count: string, paragraph: string): Promise<void> {
  const expected: Shown = { count, paragraph, inWindow: true };
  const end = Date.now() + 15_000;
  let seen = await read(frame);
  while (JSON.stringify(seen) !== JSON.stringify(expected) && Date.now() < end) {
    await page.waitForTimeout(100);
    seen = await read(frame);
  }
  assert.deepEqual(seen, expected);
  await page.waitForTimeout(500);
  assert.deepEqual(await read(frame), expected, "half a second later");
}

interface Studio {
  readonly page: Page;
  readonly frame: Frame;
  /** The texts the application heard. */
  changes(): Promise<string[]>;
}

/** A Studio on `text`, the find bar open with its replace row, on the first "zebra". */
async function withStudio(t: TestContext, text: string, act: (studio: Studio) => Promise<void>): Promise<void> {
  const browser = await launchHost(t);
  if (!browser) return;
  try {
    const { context, page } = await openHostPage(browser);
    try {
      const frame = await startStudio(page, { text, files: { "doc.md": text }, mode: "readwrite" });
      await frame.click("h1");
      // The reader has read the page: it has a reading place, which the next render starts from.
      for (const delta of [200, -200]) {
        await page.mouse.wheel(0, delta);
        await page.waitForTimeout(400);
      }
      await page.keyboard.press("ControlOrMeta+f");
      await page.keyboard.insertText("zebra");
      await frame.click("[data-find-toggle-replace]");
      await act({ page, frame, changes: async () => (await appState(page)).changes });
    } finally {
      await context.close();
    }
  } finally {
    await browser.close();
  }
}

/** Replaces the current match by Enter in the replace field or by the Replace button. */
async function replace(frame: Frame, replacement: string, by: "Enter" | "button"): Promise<void> {
  await frame.fill("[data-find-replace-input]", replacement);
  if (by === "Enter") await frame.press("[data-find-replace-input]", "Enter");
  else await frame.click("[data-find-replace]");
}

for (const by of ["Enter", "button"] as const) {
  // @tests_req SwRS-MDOKFSTUDIO-PREVIEW-042#S9
  // @tests_req SwRS-MDOKFSTUDIO-WORK-020#S4
  test(`Replace by ${by} shows the next match, one window further down, and replaces one match only`, { timeout: 6 * TIMEOUT_MS }, (t) =>
    withStudio(t, TEXT, async ({ page, frame, changes }) => {
      await shows(page, frame, "1 of 3", "zebra one.");
      await replace(frame, "horse", by);
      await shows(page, frame, "1 of 2", "zebra two.");
      assert.deepEqual(await changes(), [TEXT.replace("zebra one.", "horse one.")]);
      await replace(frame, "horse", by);
      await shows(page, frame, "1 of 1", "zebra three.");
      assert.equal((await changes()).at(-1), TEXT.replace("zebra one.", "horse one.").replace("zebra two.", "horse two."));
    }));
}

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-042#S9
test("a replacement that matches the query again shows the next match", { timeout: 6 * TIMEOUT_MS }, (t) =>
  withStudio(t, TEXT, async ({ page, frame }) => {
    await shows(page, frame, "1 of 3", "zebra one.");
    await replace(frame, "big zebra", "Enter");
    await shows(page, frame, "2 of 3", "zebra two.");
  }));

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-042#S9
test("Replace unfolds the section that holds the next match and shows it", { timeout: 6 * TIMEOUT_MS }, (t) =>
  withStudio(t, FOLDABLE, async ({ page, frame }) => {
    await frame.click("h2:has-text('Folded') [data-okf-fold-toggle]");
    await frame.waitForSelector("[data-okf-folded]", { state: "attached" });
    // The reader goes back up, to the first match; the folded one is searched all the same.
    await page.mouse.wheel(0, -100_000);
    await shows(page, frame, "1 of 2", "zebra one.");
    await replace(frame, "horse", "Enter");
    await shows(page, frame, "1 of 1", "zebra two.");
  }));

for (const replacement of ["horse", "big zebra"]) {
  // @tests_req SwRS-MDOKFSTUDIO-PREVIEW-042#S9
  test(`replacing the last match by "${replacement}" makes the first one current and shows it`, { timeout: 6 * TIMEOUT_MS }, (t) =>
    withStudio(t, TEXT, async ({ page, frame }) => {
      await frame.press("[data-find-input]", "Shift+Enter");
      await shows(page, frame, "3 of 3", "zebra three.");
      await replace(frame, replacement, "Enter");
      await shows(page, frame, replacement === "horse" ? "1 of 2" : "1 of 3", "zebra one.");
    }));
}

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-042#S9
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-043#S8
test("a Replace by the same text shows the next match, after the last the first, and writes nothing", { timeout: 6 * TIMEOUT_MS }, (t) =>
  withStudio(t, TEXT, async ({ page, frame, changes }) => {
    await replace(frame, "zebra", "Enter");
    await shows(page, frame, "2 of 3", "zebra two.");
    await frame.press("[data-find-input]", "Enter");
    await shows(page, frame, "3 of 3", "zebra three.");
    await replace(frame, "zebra", "button");
    await shows(page, frame, "1 of 3", "zebra one.");
    assert.deepEqual(await changes(), [], "the text is unchanged");
  }));

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-042#S10
test("Replace after lines were added above the match sends its new lines and changes it only", { timeout: 6 * TIMEOUT_MS }, (t) =>
  withStudio(t, TEXT, async ({ page, frame, changes }) => {
    await shows(page, frame, "1 of 3", "zebra one.");
    // Lines the page does not render: the block of the match keeps its text and moves down.
    const moved = TEXT.replace("zebra one.", "<!--\nfirst\nsecond\n-->\n\nzebra one.");
    await callStudio(page, "setText", moved);
    await frame.waitForSelector('[data-sphinx-source-line="8"]:has-text("zebra one.")', { timeout: TIMEOUT_MS });
    await replace(frame, "horse", "Enter");
    await shows(page, frame, "1 of 2", "zebra two.");
    assert.equal((await changes()).at(-1), moved.replace("zebra one.", "horse one."));
  }));
