/**
 * Acceptance of the editing use cases "write on a blank line" and "move a block with an arrow" in a
 * trusted window: the writer's real clicks and keys in the preview, and the undo in the text editor.
 */
import * as assert from "node:assert/strict";
import type { Page } from "playwright-core";
import * as vscode from "vscode";

import type { WindowKind } from "../../shared/acceptanceCampaign";
import { pressInTextEditor } from "../realInput/common";
import {
  findCurrentFrame,
  setEditMode,
  settledRenders,
  typeText,
  waitFor,
  waitForEditor,
  waitForRender,
  withCurrentFrame,
} from "../realInput/harness";
import { step } from "../stepWatchdog";
import { prepareWorkbench, withFixturePreview } from "./support";

export const windowKind: WindowKind = "trusted";

const GROUP = "block-editing";

/** The texts of the paragraphs of the preview, in their order. */
async function paragraphs(page: Page): Promise<string> {
  const frame = await findCurrentFrame(page);
  return frame === undefined ? "" : (await frame.locator("p[data-sphinx-source-line]").allTextContents()).join("|");
}

// @accepts_req StRS-MDOKFSTUDIO-EDIT-006#S3
async function writesOnABlankLine(page: Page): Promise<void> {
  await withFixturePreview(GROUP, ["blank-lines.md"], async (document) => {
    const source = document.getText();
    await setEditMode(page, true);
    await waitFor("each extra blank line to show as a block", async () => await withCurrentFrame(page, (frame) =>
      frame.locator(".sphinx-preview-blank-lines").count()) === 2);
    await withCurrentFrame(page, (frame) => frame.locator(".sphinx-preview-blank-lines").first().click());
    await waitForEditor(page, "[data-sphinx-preview-block-editor] textarea");
    await typeText(page, "Between.");
    await withCurrentFrame(page, (frame) => frame.locator("button[aria-label='Done editing']").click());
    await waitFor("the typed text to take the place of one blank line", () => {
      const before = source.split("\n");
      const after = document.getText().split(/\r?\n/u);
      return after.length === before.length
        && after.filter((line, index) => line !== before[index]).join("|") === "Between.";
    });
    await waitForRender(document);
    await waitFor("the preview to show the typed text between the two paragraphs",
      async () => await paragraphs(page) === "Above.|Between.|Below.");
  });
}

// @accepts_req StRS-MDOKFSTUDIO-EDIT-007#S1
async function movesABlockWithAnArrow(page: Page): Promise<void> {
  await withFixturePreview(GROUP, ["arrow-move.md"], async (document) => {
    const source = document.getText();
    const moved = source.replace("Alpha paragraph.\n\nBeta paragraph.", "Beta paragraph.\n\nAlpha paragraph.");
    assert.notEqual(moved, source, "the fixture holds the two paragraphs to swap");
    await setEditMode(page, true);
    const rendersBefore = await settledRenders();
    await withCurrentFrame(page, async (frame) => {
      await frame.locator("p", { hasText: "Alpha paragraph." }).hover();
      await frame.locator("[data-sphinx-insert-after-line='3'] button[data-sphinx-move='down']").click();
    });
    await waitFor("the two blocks to be swapped in the document", () => document.getText() === moved);
    await waitForRender(document);
    await waitFor("Alpha below Beta in the preview",
      async () => await paragraphs(page) === "Beta paragraph.|Alpha paragraph.|Gamma paragraph.");
    assert.equal(await settledRenders(), rendersBefore + 1, "the move renders once");
    await pressInTextEditor(page, document, "undo");
    await waitFor("one undo to revert the move", () => document.getText() === source);
  });
}

export async function run(): Promise<void> {
  assert.equal(vscode.workspace.isTrusted, true, "this acceptance file runs in a trusted window");
  const { browser, page } = await prepareWorkbench();
  try {
    await step("editing-006-s3-write-on-a-blank-line", () => writesOnABlankLine(page));
    await step("editing-007-s1-move-a-block-with-an-arrow", () => movesABlockWithAnArrow(page));
  } finally {
    await browser.close();
  }
}
