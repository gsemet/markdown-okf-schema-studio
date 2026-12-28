/**
 * Acceptance of the code use cases in a trusted window: one test per use-case path, each from its
 * starting state to its final result, as the reader sees it in the preview.
 */
import * as assert from "node:assert/strict";
import type { Page } from "playwright-core";
import * as vscode from "vscode";

import type { WindowKind } from "../../shared/acceptanceCampaign";
import { assertReadsDiff, assertReadsHighlightedCode } from "../../shared/gfmReading";
import { currentPreviewFrame } from "../realInput/harness";
import { step } from "../stepWatchdog";
import { prepareWorkbench, withFixturePreview } from "./support";

export const windowKind: WindowKind = "trusted";

const GROUP = "code-blocks";

/**
 * Path "read highlighted code": a document holds a python block, and the preview shows its keyword,
 * string, number and comment in colours, its lines numbered.
 */
// @accepts_req StRS-MDOKFSTUDIO-GFM-001#S1
async function readsHighlightedCode(page: Page): Promise<void> {
  await withFixturePreview(GROUP, ["read-code.md"], async (source) => {
    await assertReadsHighlightedCode(await currentPreviewFrame(page), source.getText());
  });
}

/**
 * Path "review a diff": a document holds a diff block, and the preview marks its added and deleted
 * lines in a full-width panel, their markers kept.
 */
// @accepts_req StRS-MDOKFSTUDIO-GFM-001#S2
async function reviewsADiff(page: Page): Promise<void> {
  await withFixturePreview(GROUP, ["review-diff.md"], async (source) => {
    await assertReadsDiff(await currentPreviewFrame(page), source.getText());
  });
}

export async function run(): Promise<void> {
  assert.equal(vscode.workspace.isTrusted, true, "this acceptance file runs in a trusted window");
  const { browser, page } = await prepareWorkbench();
  try {
    await step("gfm-001-s1-highlighted-code", () => readsHighlightedCode(page));
    await step("gfm-001-s2-diff", () => reviewsADiff(page));
  } finally {
    await browser.close();
  }
}
