import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import * as vscode from "vscode";
import { type Page } from "playwright-core";

import { E2E_REPORT_ROOT } from "../../reportPaths";
import { EDITOR_VIEW_TYPE, getActivePreviewForTests, getSourceStudioPairForTests, pinPreviewForTests } from "../extensionApi";
import { settle, withAssociation } from "../openAtLineHelpers";
import { createFixture, findCurrentFrame, type Evidence, waitFor } from "./harness";

/** What a tab is, as the reader sees it: `studio:a.md`, `text:a.md` or `other`. */
function describeTab(tab: vscode.Tab): string {
  const input = tab.input;
  if (input instanceof vscode.TabInputCustom && input.viewType === EDITOR_VIEW_TYPE) return `studio:${path.basename(input.uri.fsPath)}`;
  if (input instanceof vscode.TabInputText) return `text:${path.basename(input.uri.fsPath)}`;
  return "other";
}

const sortedGroups = (): vscode.TabGroup[] => [...vscode.window.tabGroups.all].sort((a, b) => a.viewColumn - b.viewColumn);

/** The active tab of every group, left to right: the layout the reader sees. */
const layout = (): string[] => sortedGroups().map((group) => (group.activeTab ? describeTab(group.activeTab) : "empty"));

/** `vscode.window.tabGroups` as a snapshot of the window: every group, every tab, the active ones, the preview tabs. */
function tabGroupsSnapshot(): unknown {
  return {
    activeGroup: vscode.window.tabGroups.activeTabGroup.viewColumn,
    groups: sortedGroups().map((group) => ({
      viewColumn: group.viewColumn,
      isActive: group.isActive,
      tabs: group.tabs.map((tab) => ({ tab: describeTab(tab), isActive: tab.isActive, isPreview: tab.isPreview, isDirty: tab.isDirty })),
    })),
    pair: getSourceStudioPairForTests(),
  };
}

async function waitForLayout(label: string, expected: readonly string[]): Promise<void> {
  try {
    await waitFor(`${label}: the layout is ${expected.join(" | ")}`, () => JSON.stringify(layout()) === JSON.stringify(expected), 30_000);
  } catch (error) {
    throw new Error(`${String(error)} Window: ${JSON.stringify(tabGroupsSnapshot())}`);
  }
}

/** The Studio tab of `file` is the preview the hooks read and has rendered. */
async function waitForReady(file: vscode.Uri): Promise<void> {
  await waitFor(`the Studio tab of ${path.basename(file.fsPath)} to be ready`, () => {
    pinPreviewForTests(file.toString());
    const preview = getActivePreviewForTests();
    return preview?.documentUri === file.toString() && preview.phase === "ready" && preview.webviewReady;
  }, 30_000);
}

/** Writes `<step>.json` (the tab groups) and `<step>.png` (the window) in the evidence folder of this scenario. */
async function snapshot(page: Page, directory: string, step: string): Promise<void> {
  await settle(800);
  fs.writeFileSync(path.join(directory, `${step}.json`), `${JSON.stringify(tabGroupsSnapshot(), null, 2)}\n`);
  await page.screenshot({ path: path.join(directory, `${step}.png`) });
  console.log(`PASS source-studio-pair snapshot: ${step} ${JSON.stringify(layout())}`);
}

/** Whether every active tab of the groups is a preview tab (the italic tab), left to right. */
const previewTabs = (): Array<boolean | undefined> => sortedGroups().map((group) => group.activeTab?.isPreview);

const SOURCE = [
  "# Source",
  "",
  "Go to [other](other.md).",
  "",
  ...Array.from({ length: 120 }, (_, index) => `Line ${index + 1}: filler paragraph.\n`),
].join("\n");

// @tests_req SwRS-MDOKFSTUDIO-LIFE-199#S1
// @tests_req SwRS-MDOKFSTUDIO-LIFE-200#S1
/**
 * CR-575, the owner's scenario by real input, with the `*.md` association set: a Studio tab of
 * `source.md`; a real click on the Split Editor button of the editor title bar makes the pair (text
 * left, Studio right) and a real wheel over the text editor scrolls both; a real click on a link of
 * the Studio pane makes both panes show `other.md`; a real click on the row `third.md` of the
 * Explorer makes both panes show `third.md`, as preview tabs. Every step saves the tab groups and a
 * screenshot of the window in `out/reports/e2e/source-studio-pair/`. Nothing falls back to a
 * command: a button or a row that is not found fails the scenario.
 */
export async function scenarioSourceStudioSplit(page: Page, _evidence: Evidence): Promise<void> {
  const fixture = createFixture("realinput-source-studio", {
    "source.md": SOURCE,
    "other.md": "# Other\n\nThe second document.\n",
    "third.md": "# Third\n\nThe third document.\n",
  });
  const directory = path.join(E2E_REPORT_ROOT, "source-studio-pair");
  fs.rmSync(directory, { recursive: true, force: true });
  fs.mkdirSync(directory, { recursive: true });
  const [source, other, third] = ["source.md", "other.md", "third.md"].map((name) => vscode.Uri.file(fixture.path(name)));
  try {
    await withAssociation(true, async () => {
      // The starting point: a Studio tab of source.md.
      await vscode.commands.executeCommand("vscode.openWith", source, EDITOR_VIEW_TYPE, { viewColumn: vscode.ViewColumn.One, preview: false });
      await waitForReady(source!);
      await waitForLayout("source.md opens in Studio", ["studio:source.md"]);
      await snapshot(page, directory, "01-studio-tab");

      // A real click on the Split Editor button of the editor title bar.
      const split = page.locator(".editor-actions .codicon-split-horizontal");
      await waitFor("the Split Editor button of the editor title bar", async () => await split.count() > 0);
      await split.first().click();
      await waitForLayout("the split", ["text:source.md", "studio:source.md"]);
      await waitFor("the pair, linked", () => {
        const pair = getSourceStudioPairForTests();
        return pair.exists && pair.linked === true;
      });
      await waitForReady(source!);
      await snapshot(page, directory, "02-after-split");

      // A real wheel over the text editor scrolls the Studio pane with it (the anchor is on).
      const editorLines = page.locator(".monaco-editor:visible .view-lines").first();
      await editorLines.waitFor();
      const box = await editorLines.boundingBox();
      assert.ok(box, "the text editor of the source pane is visible");
      await page.mouse.move(box.x + box.width / 2, box.y + Math.min(box.height / 2, 200));
      for (let notch = 0; notch < 10; notch += 1) {
        await page.mouse.wheel(0, 150);
        await settle(60);
      }
      await waitFor("the text editor scrolled", () => (vscode.window.visibleTextEditors[0]?.visibleRanges[0]?.start.line ?? 0) > 20);
      await waitFor("the Studio pane scrolled with the text editor", async () => {
        const frame = await findCurrentFrame(page);
        if (!frame) return false;
        const top = await frame.evaluate(() => Math.max(window.scrollY, document.scrollingElement?.scrollTop ?? 0));
        return top > 100;
      });
      await snapshot(page, directory, "03-scrolled-together");

      // A real click on a link of the Studio pane.
      const frame = await findCurrentFrame(page);
      assert.ok(frame, "the Studio pane's page is on screen");
      await frame.locator("main a", { hasText: "other" }).first().click();
      await waitForLayout("the link", ["text:other.md", "studio:other.md"]);
      await waitForReady(other!);
      await snapshot(page, directory, "04-after-link-click");

      // A real click on the row of third.md in the Explorer.
      await vscode.commands.executeCommand("workbench.view.explorer");
      await vscode.commands.executeCommand("revealInExplorer", third);
      const row = page.locator(".explorer-folders-view .monaco-list-row").filter({ has: page.locator(".label-name", { hasText: /^third\.md$/u }) });
      await waitFor("the row third.md in the Explorer", async () => await row.count() === 1);
      await row.first().click();
      await waitForLayout("the Explorer click", ["text:third.md", "studio:third.md"]);
      await waitForReady(third!);
      await waitFor("both panes hold a preview tab", () => JSON.stringify(previewTabs()) === "[true,true]");
      assert.equal(getSourceStudioPairForTests().exists, true, "the pair stays");
      await snapshot(page, directory, "05-after-explorer-click");
    });
  } finally {
    pinPreviewForTests(undefined);
    await vscode.commands.executeCommand("workbench.action.closeSidebar");
    fixture.dispose();
  }
}
