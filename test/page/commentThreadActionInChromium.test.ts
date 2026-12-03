/**
 * The Thread action of an editor that holds only a part of a top-level block (CR 543), in Chromium
 * on the real preview: the editor of a list item cannot write the thread around the whole list, so
 * it closes and the comment box takes the first message for the whole top-level block.
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import type { Page } from "playwright-core";

import type { CommentSelection } from "../../src/core/comments/inFileFormat";
import { planNewThread } from "../../src/core/comments/inFilePlacement";
import { applyTextEdits } from "../../src/core/edits/textEdit";
import { buildPage, launch, openPage, TIMEOUT_MS } from "./chromiumPage";

const THREAD = {
  id: "t_1",
  resolved: false,
  comments: [{ id: "c_1", author: "A", createdAt: "2026-12-03T00:00:00.000Z", body: "b" }],
};
const SOURCE = "# Title\n\n- first item\n- second item\n\nA closing paragraph.\n";

interface Posted {
  type: string;
  [field: string]: unknown;
}

const posted = (page: Page): Promise<Posted[]> =>
  page.evaluate(() => (window as unknown as { __posted: Posted[] }).__posted);

/** Opens the editor of the element `target` and answers its source request as the host does. */
async function openEditor(page: Page, target: string, originalText: string): Promise<Posted> {
  await page.click("[data-sphinx-preview-edit-toggle]", { timeout: TIMEOUT_MS });
  await page.click(target, { timeout: TIMEOUT_MS });
  await page.waitForFunction(() => (window as unknown as { __posted: Posted[] }).__posted
    .some((message) => message.type === "previewEditOpen"), undefined, { timeout: TIMEOUT_MS });
  const open = (await posted(page)).find((message) => message.type === "previewEditOpen")!;
  await page.evaluate((data) => { window.dispatchEvent(new MessageEvent("message", { data })); }, {
    type: "previewEditSource",
    documentId: open.documentId,
    revision: open.revision,
    requestId: open.requestId,
    editId: open.editId,
    originalText,
  });
  await page.waitForSelector("textarea", { timeout: TIMEOUT_MS });
  return open;
}

const openItemEditor = (page: Page): Promise<Posted> =>
  openEditor(page, "#sphinx-myst-preview-content li >> nth=1", "- second item\n");

// @tests_req SwRS-MDOKFSTUDIO-PALETTE-114#S6
test("Thread in the editor of a list item takes the message in the comment box for the whole list",
  { timeout: 120_000 }, async (t) => {
    const pagePath = await buildPage(SOURCE);
    const browser = await launch(t);
    if (!browser) return;
    try {
      const page = await openPage(browser, pagePath);
      const open = await openItemEditor(page);
      assert.equal(open.line, 4, "the editor holds one item");
      await page.click("[data-edit-action=thread]", { timeout: TIMEOUT_MS });
      await page.waitForSelector("[data-okf-comment-compose]", { timeout: TIMEOUT_MS });
      assert.equal(await page.locator("textarea:not([data-okf-comment-compose-input])").count(), 0, "the editor closed");
      await page.fill("[data-okf-comment-compose-input]", "About the list");
      await page.click("[data-okf-comment-compose-save]", { timeout: TIMEOUT_MS });
      const creates = (await posted(page)).filter((message) => message.type === "previewCommentCreate");
      assert.equal(creates.length, 1);
      assert.equal(creates[0]!.body, "About the list");
      // The host surrounds the whole list with the thread, whatever blank line the range runs into.
      const placed = await planNewThread(SOURCE, creates[0]!.selection as CommentSelection, THREAD);
      assert.ok("edits" in placed);
      const written = applyTextEdits(SOURCE, placed.edits);
      assert.equal(written.startsWith([
        "# Title", "", "<!-- COMMENT:t_1:start -->", "- first item", "- second item", "<!-- COMMENT:t_1:end -->", "",
        "<!-- COMMENT:t_1:thread", "",
      ].join("\n")), true, written);
      assert.equal((await posted(page)).some((message) => message.type === "previewEditSave"), false,
        "closing the unchanged editor writes nothing");
    } finally {
      await browser.close();
    }
  });

// @tests_req SwRS-MDOKFSTUDIO-PALETTE-114#S6
test("Thread in the changed editor of a list item asks to save first and keeps the editor",
  { timeout: 120_000 }, async (t) => {
    const pagePath = await buildPage(SOURCE);
    const browser = await launch(t);
    if (!browser) return;
    try {
      const page = await openPage(browser, pagePath);
      await openItemEditor(page);
      await page.fill("textarea", "- second item, changed");
      await page.click("[data-edit-action=thread]", { timeout: TIMEOUT_MS });
      await page.waitForFunction(() => document.body.textContent!.includes("Save this edit first, then use Thread again."),
        undefined, { timeout: TIMEOUT_MS });
      assert.equal(await page.inputValue("textarea"), "- second item, changed");
      assert.equal(await page.locator("[data-okf-comment-compose]").count(), 0);
    } finally {
      await browser.close();
    }
  });

// @tests_req SwRS-MDOKFSTUDIO-PALETTE-114#S7
test("Thread in the editor of a labelled heading takes the message in the box and keeps the label on it",
  { timeout: 120_000 }, async (t) => {
    const source = "Intro.\n\n(lab)=\n# Title\n\nText.\n";
    const pagePath = await buildPage(source);
    const browser = await launch(t);
    if (!browser) return;
    try {
      const page = await openPage(browser, pagePath);
      const open = await openEditor(page, "#sphinx-myst-preview-content h1", "# Title\n");
      assert.equal(open.line, 4, "the editor does not hold the label line");
      await page.click("[data-edit-action=thread]", { timeout: TIMEOUT_MS });
      await page.waitForSelector("[data-okf-comment-compose]", { timeout: TIMEOUT_MS });
      await page.fill("[data-okf-comment-compose-input]", "About the title");
      await page.click("[data-okf-comment-compose-save]", { timeout: TIMEOUT_MS });
      const create = (await posted(page)).find((message) => message.type === "previewCommentCreate")!;
      const placed = await planNewThread(source, create.selection as CommentSelection, THREAD);
      assert.ok("edits" in placed);
      const written = applyTextEdits(source, placed.edits);
      assert.match(written, /<!-- COMMENT:t_1:start -->\n\(lab\)=\n# Title\n<!-- COMMENT:t_1:end -->/u);
    } finally {
      await browser.close();
    }
  });
