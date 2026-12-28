/**
 * Acceptance of the GitHub Flavored Markdown use cases in a trusted window: one test per use-case
 * path, each from its starting state to its final result, as the reader sees it in the preview.
 */
import * as assert from "node:assert/strict";
import type { Page } from "playwright-core";
import * as vscode from "vscode";

import type { WindowKind } from "../../shared/acceptanceCampaign";
import { assertReadsAlertAndRawTable, assertReadsPastedProse } from "../../shared/gfmReading";
import { currentPreviewFrame } from "../realInput/harness";
import { step } from "../stepWatchdog";
import { prepareWorkbench, withFixturePreview } from "./support";

export const windowKind: WindowKind = "trusted";

const GROUP = "gfm";

/**
 * Path "paste a link and a table": a bare address reads as the written link to it, beside struck
 * text, a footnote and a pipe table whose columns are aligned.
 */
// @accepts_req StRS-MDOKFSTUDIO-GFM-003#S1
async function readsAPastedLinkAndATable(page: Page): Promise<void> {
  await withFixturePreview(GROUP, ["paste-link-table.md"], async () => {
    await assertReadsPastedProse(await currentPreviewFrame(page));
  });
}

/**
 * Path "alerts and raw HTML tables": a quote marked as a note reads as a note panel, and a raw HTML
 * table is drawn with its spans and colours.
 */
// @accepts_req StRS-MDOKFSTUDIO-GFM-003#S2
async function readsAnAlertAndARawTable(page: Page): Promise<void> {
  await withFixturePreview(GROUP, ["alerts-raw-table.md"], async () => {
    await assertReadsAlertAndRawTable(await currentPreviewFrame(page));
  });
}

export async function run(): Promise<void> {
  assert.equal(vscode.workspace.isTrusted, true, "this acceptance file runs in a trusted window");
  const { browser, page } = await prepareWorkbench();
  try {
    await step("gfm-003-s1-link-and-table", () => readsAPastedLinkAndATable(page));
    await step("gfm-003-s2-alert-and-raw-table", () => readsAnAlertAndARawTable(page));
  } finally {
    await browser.close();
  }
}
