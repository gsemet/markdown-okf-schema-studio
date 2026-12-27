import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { type Page } from "playwright-core";
import * as vscode from "vscode";

import { withDocument } from "./common";
import {
  bufferText,
  openSidePreview,
  press,
  setEditMode,
  waitFor,
  waitForEditor,
  waitForRender,
  withCurrentFrame,
} from "./harness";

/**
 * The table and the comment targets of the QA fixture `synth/anchors-tables.md` (beta on line 13):
 * one thread written in the document around the note of the beta row, its thread block below the
 * table, and two threads of a comments file found by their quotes.
 */
const DOCUMENT = [
  "# Anchors and tables",
  "",
  "(intro-label)=",
  "## Heading with explicit id {#heading-id}",
  "",
  "A paragraph before the table, with a block id. ^para-before",
  "",
  "(table-label)=",
  "",
  "| Name | Value | Note |",
  "| --- | --- | --- |",
  "| alpha | 1 | first row ^row-a |",
  "| beta | 2 | <!-- COMMENT:t_0000000a:start -->second row<!-- COMMENT:t_0000000a:end --> |",
  "| gamma | 3 | third row |",
  "",
  "<!-- COMMENT:t_0000000a:thread",
  '<comment id="c_0000000a" name="Ada" date="2026-10-21T10:00:00.000Z">',
  "Body of the document thread",
  "</comment>",
  "-->",
  "",
  "A paragraph right after the table.",
  "",
  "### Second heading {#second-id}",
  "",
  "The retry budget is exceeded when three consecutive calls fail.",
  "",
  "| Key | Meaning |",
  "| --- | --- |",
  "| retry | the retry budget |",
  "| cache | warmed at start-up |",
  "",
].join("\n");

const thread = (id: string, line: number, quote: string, prefix: string, suffix: string) => ({
  id,
  anchor: { line, endLine: line, quote, prefix, suffix },
  resolved: false,
  createdAt: "2026-10-21T10:00:00Z",
  comments: [{ id: `c_${id}`, author: "Ada", createdAt: "2026-10-21T10:00:00Z", body: `Body ${id}` }],
});

const MARK = "mark[data-okf-comment-thread]";

/** The ids of the threads shown as a mark in the page. */
async function markedThreads(page: Page): Promise<string[]> {
  return await withCurrentFrame(page, (frame) => frame.evaluate((selector) =>
    Array.from(document.querySelectorAll(selector)).map((mark) => (mark as HTMLElement).dataset.okfCommentThread ?? ""),
  MARK));
}

/**
 * QA replay `scenarios/271-c1b-3-undo-row-delete-keeps-comment-mark.json`: Row - on the commented
 * row, Escape, then an undo in the editor. The row takes the markers of the document thread with it,
 * so that thread is orphaned with its reason, never attached elsewhere, and the thread of the
 * comments file that quotes the row is orphaned too. The undo brings the buffer back byte for byte
 * and both marks with it, and the comments file is untouched.
 * @accepts_req StRS-MDOKFSTUDIO-REVIEW-001#S2
 * @tests_req SwRS-MDOKFSTUDIO-REVIEW-039#S1
 * @tests_req SwRS-MDOKFSTUDIO-REVIEW-047#S2
 */
export async function scenarioUndoRestoresCommentMark(page: Page): Promise<void> {
  await withDocument("realinput-table-comment-undo", DOCUMENT, async (document) => {
    const sidecar = path.join(path.dirname(document.uri.fsPath), "smoke.comments.json");
    const sidecarText = `${JSON.stringify({
      version: 1,
      document: "smoke.md",
      threads: [
        thread("t1", 13, "beta", "| ", " | 2"),
        thread("t2", 30, "retry budget", "| retry | the ", ""),
      ],
    }, null, 2)}\n`;
    fs.writeFileSync(sidecar, sidecarText);
    await openSidePreview(document);
    await waitForRender(document);
    await setEditMode(page, true);
    const allMarked = async () => [...new Set(await markedThreads(page))].sort().join() === "t1,t2,t_0000000a";
    await waitFor("the three comment marks", allMarked);

    await withCurrentFrame(page, (frame) => frame.locator("td").filter({ hasText: /^2$/u }).first().click());
    await waitForEditor(page, "[data-sphinx-preview-table-cell-editor] textarea");
    await withCurrentFrame(page, (frame) => frame.locator("[data-sphinx-table-menu] button").filter({ hasText: "Row −" }).click());
    await waitFor("the row to leave the buffer", () => !bufferText(document).includes("| beta |"));
    await press(page, "Escape");
    await waitFor("both threads of the row to be listed as orphaned", () => withCurrentFrame(page, async (frame) =>
      (await frame.locator('[data-okf-comment-orphan="t1"]').count()) === 1
      && (await frame.locator('[data-okf-comment-orphan="t_0000000a"]').count()) === 1));
    await withCurrentFrame(page, async (frame) => {
      assert.equal(
        await frame.locator('[data-okf-comment-orphan="t_0000000a"] [data-okf-orphan-quote]').textContent(),
        "both markers are missing",
      );
    });

    // Undo from the source by command: it runs on the source editor once it is shown, so no key goes
    // to the webview while the focus is still moving (a Ctrl+Z sent right after Ctrl+1 can be lost,
    // the same race as in `tableStaleRender.ts`).
    await vscode.window.showTextDocument(document, vscode.ViewColumn.One);
    await vscode.commands.executeCommand("undo");
    await waitFor("the undo to restore the buffer", () => bufferText(document) === DOCUMENT);
    await waitForRender(document);
    await waitFor("the three comment marks after the undo", allMarked);
    await withCurrentFrame(page, async (frame) => {
      assert.equal(await frame.locator("[data-okf-comment-orphan]").count(), 0, "no thread is orphaned");
    });
    assert.equal(fs.readFileSync(sidecar, "utf8"), sidecarText, "the comments file is unchanged");
  });
}
