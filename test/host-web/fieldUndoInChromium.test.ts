/**
 * Undo and redo in the raw YAML field of the properties table, in the embedded Studio in a real Chromium
 * (CR 618): the real keys undo then redo the typing of the field, the field stays open and focused, and
 * the document's own undo (the web host's store) is not run, so the application hears no change. Skipped,
 * with a message, when no Chromium starts or the web host is not built (`STUDIO_REQUIRE_CHROMIUM=1` makes
 * that a failure).
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import type { Frame } from "playwright-core";

import { TIMEOUT_MS } from "../page/chromiumPage";
import { appState, launchHost, openHostPage, startStudio } from "./hostPage";

const TEXT = "---\ntitle: Field undo\nmetadata:\n  owner: Ada\n---\n\n# Field undo\n\nBody text.\n";
const FIELD = "[data-okf-frontmatter-editor] textarea";

/** The text of the raw YAML box, and whether it is the focused element. */
const readField = (frame: Frame): Promise<{ value: string; focused: boolean }> => frame.evaluate((selector) => {
  const box = document.querySelector(selector) as HTMLTextAreaElement;
  return { value: box.value, focused: document.activeElement === box };
}, FIELD);

// @tests_req SwRS-MDOKFSTUDIO-FM-028#S10
test("Ctrl+Z and Ctrl+Y in the raw YAML field undo and redo its typing, and the document's undo does not run", { timeout: 6 * TIMEOUT_MS }, async (t) => {
  const browser = await launchHost(t);
  if (!browser) return;
  try {
    const { context, page } = await openHostPage(browser);
    try {
      const frame = await startStudio(page, { text: TEXT, files: { "doc.md": TEXT }, mode: "readwrite" });
      await frame.click("h1");
      await frame.press("body", "e");
      await frame.waitForSelector("[data-sphinx-preview-edit-toggle][data-edit-mode='on']");
      await frame.click("tr[data-okf-field='metadata'] [data-okf-edit-cell='value']");
      await frame.waitForSelector(FIELD);
      const before = (await readField(frame)).value;
      await frame.focus(FIELD);
      await page.keyboard.press("Control+End");
      await page.keyboard.type(" # edited");
      const typed = (await readField(frame)).value;
      assert.equal(typed, `${before} # edited`);

      await page.keyboard.press("Control+z");
      assert.deepEqual(await readField(frame), { value: before, focused: true }, "undo takes the typing back and keeps the focus");
      await page.keyboard.press("Control+y");
      assert.deepEqual(await readField(frame), { value: typed, focused: true }, "redo brings the typing back");
      await page.keyboard.press("Control+z");
      await page.keyboard.press("Control+Shift+z");
      assert.deepEqual(await readField(frame), { value: typed, focused: true }, "Ctrl+Shift+Z redoes too");

      await page.waitForTimeout(500);
      const heard = await appState(page);
      assert.deepEqual(heard.changes, [], "the document's undo did not run: the application heard no change");
      assert.equal(await frame.locator(FIELD).count(), 1, "the field is still open");
    } finally {
      await context.close();
    }
  } finally {
    await browser.close();
  }
});
