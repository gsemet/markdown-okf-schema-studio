/**
 * Acceptance of the GitHub Flavored Markdown use cases in a trusted window: one test per use-case
 * path, each from its starting state to its final result, as the reader sees it in the preview. The
 * path of the legacy bold alert markers and coloured spans (StRS-MDOKFSTUDIO-MDEXT-001) is here too.
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import type { Browser, Page, Request } from "playwright-core";
import * as vscode from "vscode";

import type { WindowKind } from "../../shared/acceptanceCampaign";
import { assertReadsAlertAndRawTable, assertReadsPastedProse } from "../../shared/gfmReading";
import { assertReadsBoldAlertsAndColours } from "../../shared/markdownExtensionsReading";
import { currentPreviewFrame } from "../realInput/harness";
import { step } from "../stepWatchdog";
import { prepareWorkbench, waitForState, withFixturePreview } from "./support";

export const windowKind: WindowKind = "trusted";

const GROUP = "gfm";
const SCREENSHOTS = path.resolve(__dirname, "../../../..", "out", "reports", "acceptance", GROUP);
/** The host the unsafe declaration of `bold-alerts-and-colours.md` names; it never resolves. */
const REMOTE_HOST = "example.invalid";
const PROBE = `https://${REMOTE_HOST}/probe`;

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

/**
 * Path "legacy bold alert markers and coloured spans": three quotes with a bold marker read as
 * panels, a span keeps its safe colours only, and the window asks nothing of the address that an
 * unsafe declaration names.
 */
// @accepts_req StRS-MDOKFSTUDIO-MDEXT-001#S1
async function readsBoldAlertsAndColouredSpans(browser: Browser, page: Page): Promise<void> {
  const requests: string[] = [];
  const record = (request: Request): void => {
    if (new URL(request.url()).hostname === REMOTE_HOST) requests.push(request.url());
  };
  const context = browser.contexts()[0];
  assert.ok(context, "the workbench has no browser context");
  context.on("request", record);
  try {
    await withFixturePreview(GROUP, ["bold-alerts-and-colours.md"], async () => {
      const frame = await currentPreviewFrame(page);
      await assertReadsBoldAlertsAndColours(frame);
      // The content of the preview only: the window around it names folders of this machine.
      fs.mkdirSync(SCREENSHOTS, { recursive: true });
      await frame.locator("#sphinx-myst-preview-content").screenshot({ path: path.join(SCREENSHOTS, "mdext-001-s1.png") });
      assert.deepEqual(requests, [], "the window asked for the address the document names");
      // The recorder is proved by a request made on purpose.
      await page.evaluate((address) => fetch(address).then(() => undefined, () => undefined), PROBE);
      await waitForState("the probe in the record", () => Promise.resolve(requests.length), (count) => count > 0);
      assert.deepEqual(requests, [PROBE]);
    });
  } finally {
    context.off("request", record);
  }
}

export async function run(): Promise<void> {
  assert.equal(vscode.workspace.isTrusted, true, "this acceptance file runs in a trusted window");
  const { browser, page } = await prepareWorkbench();
  try {
    await step("gfm-003-s1-link-and-table", () => readsAPastedLinkAndATable(page));
    await step("gfm-003-s2-alert-and-raw-table", () => readsAnAlertAndARawTable(page));
    await step("mdext-001-s1-bold-alerts-and-colours", () => readsBoldAlertsAndColouredSpans(browser, page));
  } finally {
    await browser.close();
  }
}
