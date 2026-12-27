/**
 * Acceptance of the table use cases that no real-window scenario goes through, in a trusted window.
 */
import * as assert from "node:assert/strict";
import type { Page } from "playwright-core";
import * as vscode from "vscode";

import type { WindowKind } from "../../shared/acceptanceCampaign";
import { waitForNoBlockEditor } from "../realInput/common";
import {
  bufferText,
  caretToEnd,
  press,
  setEditMode,
  waitFor,
  waitForEditor,
  waitForRender,
  withCurrentFrame,
} from "../realInput/harness";
import { step } from "../stepWatchdog";
import { prepareWorkbench, waitForState, withFixturePreview } from "./support";

export const windowKind: WindowKind = "trusted";

// The cell editor carries the block editor's attribute too.
const RAW = "[data-sphinx-preview-block-editor]:not([data-sphinx-preview-table-cell-editor]) textarea";
const PARAGRAPH = "The table below becomes a list-table and comes back.";

/** The texts of the cells of the rendered table, row by row. */
const shownCells = (page: Page): Promise<string[][]> => withCurrentFrame(page, (frame) =>
  frame.locator("#sphinx-myst-preview-content table tr").evaluateAll((rows) =>
    rows.map((row) => Array.from(row.querySelectorAll("th, td"), (cell) => (cell.textContent ?? "").trim()))));

/** Opens the raw text box of the table: ArrowDown from the end of the paragraph above it. */
async function openRawTable(page: Page, starts: string): Promise<void> {
  await withCurrentFrame(page, (frame) => frame.locator("p", { hasText: PARAGRAPH }).click());
  await waitForEditor(page, RAW);
  await caretToEnd(page);
  await press(page, "ArrowDown");
  await waitFor(`the raw text box of the table, starting with ${starts}`, () => withCurrentFrame(page, async (frame) =>
    await frame.locator(RAW).count() === 1 && (await frame.locator(RAW).inputValue()).startsWith(starts)));
}

/** Presses a palette button of the open raw text box, waits for the source, then presses Done. */
async function convert(
  page: Page,
  document: vscode.TextDocument,
  action: "listTable" | "pipeTable",
  converted: (text: string) => boolean,
): Promise<void> {
  await withCurrentFrame(page, (frame) =>
    frame.locator(`[data-sphinx-preview-block-editor-host] button[data-edit-action="${action}"]`).click());
  await waitFor(`the source after ${action}`, () => converted(bufferText(document)));
  await withCurrentFrame(page, (frame) => frame.getByRole("button", { name: "Done editing" }).click());
  await waitForNoBlockEditor(page, "the raw text box to close after Done");
  await waitForRender(document);
}

/** Path "convert to list-table and back": the same table in both forms, and the first source at the end. */
// @accepts_req StRS-MDOKFSTUDIO-TABLE-005#S1
async function convertsToListTableAndBack(page: Page): Promise<void> {
  await withFixturePreview("table-editing", ["convert.md"], async (document) => {
    const source = bufferText(document);
    await setEditMode(page, true);
    const cells = await shownCells(page);
    assert.equal(cells.length, 3, "the page shows the table");
    const showsTheCells = (): Promise<string[][]> => waitForState("the page to show the same cells",
      () => shownCells(page), (seen) => JSON.stringify(seen) === JSON.stringify(cells));

    await openRawTable(page, "| Fruit");
    let changes = 0;
    const counted = vscode.workspace.onDidChangeTextDocument((event) => {
      if (event.document === document && event.contentChanges.length > 0) changes += 1;
    });
    try {
      await convert(page, document, "listTable", (text) => text.includes("```{list-table}"));
      assert.equal(changes, 1, "the conversion changes the document once");
    } finally {
      counted.dispose();
    }
    await showsTheCells();

    await openRawTable(page, "```{list-table}");
    await convert(page, document, "pipeTable", (text) => !text.includes("{list-table}"));
    await showsTheCells();
    assert.equal(bufferText(document), source, "the document is the first one, byte for byte");
  });
}

export async function run(): Promise<void> {
  assert.equal(vscode.workspace.isTrusted, true, "this acceptance file runs in a trusted window");
  const { browser, page } = await prepareWorkbench();
  try {
    await step("table-005-s1-list-table-and-back", () => convertsToListTableAndBack(page));
  } finally {
    await browser.close();
  }
}
