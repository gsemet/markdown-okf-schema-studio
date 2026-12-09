import * as assert from "node:assert/strict";
import * as path from "node:path";
import * as vscode from "vscode";

import {
  EDITOR_VIEW_TYPE,
  getActivePreviewForTests,
  getSourceStudioPairForTests,
  pinPreviewForTests,
  sendPreviewMessageForTests,
} from "./extensionApi";
import { documentWithHeadingAt42, settle, slugOf, withAssociation } from "./openAtLineHelpers";
import { connectWorkbench, createFixture, findCurrentFrame, waitFor } from "./realInput/harness";

const OPEN_AS_TEXT = "markdown-okf-schema-studio.openAsText";
const HEADING = "Needle heading";
const SETTINGS = "markdownOkfSchemaStudio.preview";

/** What a tab is, as the test reads it: `studio:a.md`, `text:a.md` or `other`. */
function describeTab(tab: vscode.Tab): string {
  const input = tab.input;
  if (input instanceof vscode.TabInputCustom && input.viewType === EDITOR_VIEW_TYPE) return `studio:${path.basename(input.uri.fsPath)}`;
  if (input instanceof vscode.TabInputText) return `text:${path.basename(input.uri.fsPath)}`;
  return "other";
}

/** The active tab of every group, left to right (top to bottom): the layout the reader sees. */
function layout(): string[] {
  return [...vscode.window.tabGroups.all]
    .sort((a, b) => a.viewColumn - b.viewColumn)
    .map((group) => (group.activeTab ? describeTab(group.activeTab) : "empty"));
}

/** Every tab of every group, left to right: what would say that a tab was opened where it should not. */
function allTabs(): string[][] {
  return [...vscode.window.tabGroups.all]
    .sort((a, b) => a.viewColumn - b.viewColumn)
    .map((group) => group.tabs.map(describeTab));
}

async function waitForLayout(label: string, expected: readonly string[], timeout = 20_000): Promise<void> {
  try {
    await waitFor(`${label}: the layout is ${expected.join(" | ")}`, () => JSON.stringify(layout()) === JSON.stringify(expected), timeout);
  } catch (error) {
    throw new Error(`${String(error)} Window: layout=${JSON.stringify(layout())} tabs=${JSON.stringify(allTabs())}`);
  }
}

/** The layout holds for a while: nothing else opens or closes afterwards. */
async function assertLayoutStays(label: string, expected: readonly string[]): Promise<void> {
  await settle(1500);
  assert.deepEqual(layout(), [...expected], label);
}

async function waitForPair(label: string, linked?: boolean): Promise<void> {
  await waitFor(`${label}: a source/Studio pair exists${linked === undefined ? "" : ` and is ${linked ? "linked" : "unlinked"}`}`, () => {
    const pair = getSourceStudioPairForTests();
    return pair.exists && (linked === undefined || pair.linked === linked);
  }, 20_000);
}

const noPair = async (label: string): Promise<void> => {
  await settle(1500);
  assert.equal(getSourceStudioPairForTests().exists, false, label);
};

/** The preview the hooks read: the Studio tab of `file`. */
function view(file: vscode.Uri): ReturnType<typeof getActivePreviewForTests> {
  pinPreviewForTests(file.toString());
  return getActivePreviewForTests();
}

async function waitForReady(file: vscode.Uri): Promise<void> {
  await waitFor(`the Studio tab of ${path.basename(file.fsPath)} to be ready`, () => {
    const preview = view(file);
    return preview?.documentUri === file.toString() && preview.phase === "ready" && preview.webviewReady;
  }, 30_000);
}

async function openStudio(file: vscode.Uri, viewColumn: vscode.ViewColumn | number): Promise<void> {
  await vscode.commands.executeCommand("vscode.openWith", file, EDITOR_VIEW_TYPE, { viewColumn, preview: false });
  await waitForReady(file);
}

async function openText(file: vscode.Uri, viewColumn: vscode.ViewColumn | number): Promise<void> {
  await vscode.commands.executeCommand("vscode.openWith", file, "default", { viewColumn, preview: false });
}

/** The page of the Studio tab of `file` switches its anchor mode, as its button does. */
async function pressAnchor(file: vscode.Uri, anchorToEditor: boolean): Promise<void> {
  const preview = view(file);
  assert.ok(preview && preview.requestId !== undefined && preview.documentVersion !== undefined, "a preview with a render");
  await sendPreviewMessageForTests({
    type: "previewAnchorModeChanged",
    documentId: preview.documentUri,
    revision: preview.documentVersion,
    requestId: preview.requestId,
    anchorToEditor,
  });
}

/** The reader follows `request` (a link of the page) in the Studio tab of `file`. */
function followLink(file: vscode.Uri, request: string): void {
  const preview = view(file);
  assert.ok(preview && preview.requestId !== undefined && preview.documentVersion !== undefined, "a preview with a render");
  void sendPreviewMessageForTests({ type: "previewLink", documentId: preview.documentUri, revision: preview.documentVersion, requestId: preview.requestId, request });
}

/** Studio Back or Next, asked by the page of the Studio tab of `file`. */
function historyGo(file: vscode.Uri, direction: "back" | "forward"): void {
  const preview = view(file);
  assert.ok(preview && preview.requestId !== undefined && preview.documentVersion !== undefined, "a preview with a render");
  void sendPreviewMessageForTests({ type: "previewHistoryGo", documentId: preview.documentUri, revision: preview.documentVersion, requestId: preview.requestId, direction });
}

/** The groups left to right (top to bottom). */
const sortedGroups = (): vscode.TabGroup[] => [...vscode.window.tabGroups.all].sort((x, y) => x.viewColumn - y.viewColumn);

/** Whether the active tab of every group is a preview tab, left to right. */
const previewKinds = (): Array<boolean | undefined> => sortedGroups().map((group) => group.activeTab?.isPreview);

async function closeEverything(): Promise<void> {
  await vscode.commands.executeCommand("workbench.action.closeAllEditors");
  await waitFor("every editor closed", () => vscode.window.tabGroups.all.every((group) => group.tabs.length === 0));
}

/** An unsaved change of the document of `file`, written the way a reader typing would leave it. */
async function makeDirty(file: vscode.Uri): Promise<void> {
  const document = await vscode.workspace.openTextDocument(file);
  const edit = new vscode.WorkspaceEdit();
  edit.insert(file, new vscode.Position(document.lineCount - 1, 0), `unsaved ${path.basename(file.fsPath)}\n`);
  assert.ok(await vscode.workspace.applyEdit(edit), "the edit applies");
  assert.equal(document.isDirty, true);
}

const dirtyText = (file: vscode.Uri): { dirty: boolean; edited: boolean } | undefined => {
  const document = vscode.workspace.textDocuments.find((candidate) => candidate.uri.fsPath === file.fsPath);
  return document && { dirty: document.isDirty, edited: document.getText().includes(`unsaved ${path.basename(file.fsPath)}`) };
};

const dirtyVersion = (file: vscode.Uri): number | undefined =>
  vscode.workspace.textDocuments.find((candidate) => candidate.uri.fsPath === file.fsPath)?.version;

/** A Studio tab of `a` split to the right: the pair of a source on the left and Studio on the right. */
async function makePair(a: vscode.Uri, splitCommand = "workbench.action.splitEditorRight"): Promise<void> {
  await openStudio(a, vscode.ViewColumn.One);
  await vscode.commands.executeCommand(splitCommand);
  await waitForLayout(splitCommand, ["text:a.md", "studio:a.md"]);
  await waitForPair(splitCommand, true);
  await waitForReady(a);
}

/**
 * CR-575 in the real window (specification 7.1 to 7.9, 9 and 10), with the `*.md` association set:
 * every way of opening a new group beside a Studio tab (Split Editor right and down, Open to the
 * Side, Open With beside, the text of the file split), the splits that make no pair, document
 * following in both directions and the panes' roles, the link (the Anchor button), the files that
 * are not Markdown, and the end of the pair. The Explorer row click and the reload are in
 * `realInput/sourceStudioPair.ts` and `reload-suite.ts`.
 */
export async function run(): Promise<void> {
  const fixture = createFixture("source-studio-pair", {
    "a.md": "# A\n\nFirst document.\n",
    "b.md": "# B\n\nSecond document.\n",
    "c.md": "# C\n\nThird document.\n",
    "n.txt": "not markdown\n",
    "h.md": documentWithHeadingAt42("H", HEADING),
  });
  const [a, b, c, n, h] = ["a.md", "b.md", "c.md", "n.txt", "h.md"].map((name) => vscode.Uri.file(fixture.path(name)));
  await withAssociation(true, async () => {
    // @tests_req SwRS-MDOKFSTUDIO-LIFE-199#S1
    // Split Editor right: the text of the file on the left, Studio on the right, linked.
    await makePair(a!);
    assert.equal(view(a!)?.scrollPreviewWithEditor, true, "the pair is linked, so the Studio pane anchors to the source");

    // @tests_req SwRS-MDOKFSTUDIO-LIFE-200#S1
    // A document opened in the source pane is followed by the Studio pane, as a Studio tab.
    await openText(b!, vscode.ViewColumn.One);
    await waitForLayout("b in the source pane", ["text:b.md", "studio:b.md"]);
    // A document opened in the Studio pane is followed by the source pane, as text.
    await openStudio(c!, vscode.ViewColumn.Two);
    await waitForLayout("c in the Studio pane", ["text:c.md", "studio:c.md"]);
    const [sourceTabs, studioPaneTabs] = allTabs();
    assert.ok(sourceTabs!.every((tab) => tab.startsWith("text:")), `the source pane holds text tabs only: ${JSON.stringify(sourceTabs)}`);
    assert.ok(studioPaneTabs!.every((tab) => tab.startsWith("studio:")), `the Studio pane holds Studio tabs only: ${JSON.stringify(studioPaneTabs)}`);

    // @tests_req SwRS-MDOKFSTUDIO-LIFE-200#S2
    // A file that is not Markdown opens in the source pane and the Studio pane stays where it is.
    await vscode.commands.executeCommand("vscode.openWith", n, "default", { viewColumn: vscode.ViewColumn.One, preview: false });
    await waitFor("n.txt in the source pane", () => layout()[0] === "text:n.txt");
    await assertLayoutStays("a .txt file is no document to follow", ["text:n.txt", "studio:c.md"]);
    assert.equal(getSourceStudioPairForTests().exists, true, "the pair stays on its last Markdown document");

    // @tests_req SwRS-MDOKFSTUDIO-LIFE-201#S1
    // Unlink: the panes navigate independently. Link again: the source pane shows the Studio pane's document.
    await pressAnchor(c!, false);
    await waitForPair("unlink", false);
    await openText(a!, vscode.ViewColumn.One);
    await waitForLayout("unlinked: a in the source pane only", ["text:a.md", "studio:c.md"]);
    await assertLayoutStays("unlinked: the Studio pane stays on c", ["text:a.md", "studio:c.md"]);
    await pressAnchor(c!, true);
    await waitForPair("relink", true);
    await waitForLayout("relinked: the source pane shows c again", ["text:c.md", "studio:c.md"]);

    // @tests_req SwRS-MDOKFSTUDIO-LIFE-203#S2
    // Open as Text in the Studio pane changes the tab's kind only: the pair stays.
    await vscode.commands.executeCommand(OPEN_AS_TEXT);
    await settle(1500);
    assert.equal(getSourceStudioPairForTests().exists, true, "Open as Text ends no pair when the other pane keeps its role");

    // @tests_req SwRS-MDOKFSTUDIO-LIFE-203#S1
    // Closing the Studio pane's group ends the pair: a document opened in the source pane opens nothing else.
    await vscode.commands.executeCommand("workbench.action.closeAllEditors");
    await waitFor("every editor closed", () => vscode.window.tabGroups.all.every((group) => group.tabs.length === 0));
    await noPair("no pair once the editors are closed");
  });

  await withAssociation(true, async () => {
    // @tests_req SwRS-MDOKFSTUDIO-LIFE-199#S1
    // Split Editor down: the text on top, Studio below.
    await makePair(a!, "workbench.action.splitEditorDown");
    await vscode.commands.executeCommand("workbench.action.closeAllEditors");
    await waitFor("every editor closed", () => vscode.window.tabGroups.all.every((group) => group.tabs.length === 0));

    // Open With beside and Open to the Side make the same pair, with no dedicated command.
    await openStudio(a!, vscode.ViewColumn.One);
    await vscode.commands.executeCommand("vscode.openWith", a, EDITOR_VIEW_TYPE, { viewColumn: vscode.ViewColumn.Beside, preview: false });
    await waitForLayout("Open With beside", ["text:a.md", "studio:a.md"]);
    await waitForPair("Open With beside", true);
    await vscode.commands.executeCommand("workbench.action.closeAllEditors");
    await waitFor("every editor closed", () => vscode.window.tabGroups.all.every((group) => group.tabs.length === 0));
    await openStudio(a!, vscode.ViewColumn.One);
    await vscode.commands.executeCommand("vscode.open", a, { viewColumn: vscode.ViewColumn.Beside, preview: false });
    await waitForLayout("vscode.open beside", ["text:a.md", "studio:a.md"]);
    await waitForPair("vscode.open beside", true);

    // @tests_req SwRS-MDOKFSTUDIO-LIFE-199#S2
    // One pair per window: a split while the pair exists is VS Code's own split.
    await vscode.commands.executeCommand("workbench.action.splitEditorRight");
    await waitFor("a third group", () => vscode.window.tabGroups.all.length === 3);
    assert.equal(getSourceStudioPairForTests().exists, true);
    assert.equal(vscode.window.tabGroups.all.length, 3, "the split made no second pair");
    await vscode.commands.executeCommand("workbench.action.closeAllEditors");
    await waitFor("every editor closed", () => vscode.window.tabGroups.all.every((group) => group.tabs.length === 0));

    // A text editor split, and a Studio tab of another document opened beside, make no pair.
    await openText(a!, vscode.ViewColumn.One);
    await vscode.commands.executeCommand("workbench.action.splitEditorRight");
    await waitFor("two groups", () => vscode.window.tabGroups.all.length === 2);
    await noPair("a split of a text editor");
    await vscode.commands.executeCommand("workbench.action.closeAllEditors");
    await waitFor("every editor closed", () => vscode.window.tabGroups.all.every((group) => group.tabs.length === 0));
    await openStudio(a!, vscode.ViewColumn.One);
    await openStudio(b!, vscode.ViewColumn.Beside);
    await noPair("a Studio tab of another document beside");
    assert.deepEqual(layout(), ["studio:a.md", "studio:b.md"]);
  });

  await runMoreCases({ a: a!, b: b!, c: c!, h: h! });
}

/** The cases that follow the pair through its tab kinds, links, history, unsaved changes, link and end (Evidence 2). */
async function runMoreCases(files: { a: vscode.Uri; b: vscode.Uri; c: vscode.Uri; h: vscode.Uri }): Promise<void> {
  const { a, b, c, h } = files;
  const { browser, page } = await connectWorkbench();
  try {
    await withAssociation(true, async () => {
      // @tests_req SwRS-MDOKFSTUDIO-LIFE-200#S1
      // Tab kind: an opening as a preview tab gives a preview tab in both panes and the next one replaces it in each.
      await makePair(a);
      await vscode.commands.executeCommand("vscode.openWith", b, "default", { viewColumn: vscode.ViewColumn.One, preview: true });
      await waitForLayout("b as a preview tab", ["text:b.md", "studio:b.md"]);
      await waitFor("both panes hold a preview tab", () => JSON.stringify(previewKinds()) === "[true,true]");
      await vscode.commands.executeCommand("vscode.openWith", c, "default", { viewColumn: vscode.ViewColumn.One, preview: true });
      await waitForLayout("c replaces b", ["text:c.md", "studio:c.md"]);
      await waitFor("b was replaced in each pane", () => JSON.stringify(allTabs()) === JSON.stringify([["text:a.md", "text:c.md"], ["studio:a.md", "studio:c.md"]]));
      await settle(1500); // the pair has finished following c before the next opening
      // An opening as a kept tab gives kept tabs.
      await vscode.commands.executeCommand("vscode.openWith", b, "default", { viewColumn: vscode.ViewColumn.One, preview: false });
      await waitForLayout("b as a kept tab", ["text:b.md", "studio:b.md"]);
      await waitFor("both panes hold a kept tab", () => JSON.stringify(previewKinds()) === "[false,false]");
      // The same from the Studio pane.
      await vscode.commands.executeCommand("vscode.openWith", c, EDITOR_VIEW_TYPE, { viewColumn: vscode.ViewColumn.Two, preview: true });
      await waitForLayout("c from the Studio pane", ["text:c.md", "studio:c.md"]);
      await waitFor("both panes hold a preview tab again", () => JSON.stringify(previewKinds()) === "[true,true]");
    });

    await withAssociation(true, async () => {
      // @tests_req SwRS-MDOKFSTUDIO-LIFE-200#S1
      // A link of the Studio pane to a file whose Studio tab is open in a third group: it opens in the Studio pane, at its heading.
      await makePair(a);
      await openStudio(h, vscode.ViewColumn.Three);
      await waitForLayout("h in a third group", ["text:a.md", "studio:a.md", "studio:h.md"]);
      const thirdBefore = allTabs()[2];
      await vscode.commands.executeCommand("workbench.action.focusSecondEditorGroup");
      await waitFor("the Studio pane is the active group", () => vscode.window.tabGroups.activeTabGroup.viewColumn === vscode.ViewColumn.Two);
      followLink(a, `h.md#${slugOf(HEADING)}`);
      await waitForLayout("the link opens h in the Studio pane", ["text:h.md", "studio:h.md", "studio:h.md"]);
      await waitFor("the target is marked at its heading", () => view(h)?.markedLine?.line === 42);
      assert.deepEqual(allTabs()[2], thirdBefore, "the third group is unchanged");
      assert.deepEqual(allTabs()[1], ["studio:a.md", "studio:h.md"], "the target opened in the Studio pane");
      assert.equal(getSourceStudioPairForTests().exists, true);
    });

    await withAssociation(true, async () => {
      // @tests_req SwRS-MDOKFSTUDIO-LIFE-200#S1
      // Studio Back and Next in the Studio pane, then VS Code's Go Back: both panes return to the previous document.
      await makePair(a);
      await vscode.commands.executeCommand("workbench.action.focusSecondEditorGroup");
      followLink(a, "b.md");
      await waitForLayout("the link to b", ["text:b.md", "studio:b.md"]);
      await waitFor("Back is enabled", () => view(b)?.history.posted?.canBack === true);
      historyGo(b, "back");
      await waitForLayout("Studio Back", ["text:a.md", "studio:a.md"]);
      historyGo(a, "forward");
      await waitForLayout("Studio Next", ["text:b.md", "studio:b.md"]);
      await vscode.commands.executeCommand("workbench.action.navigateBack");
      await waitForLayout("workbench.action.navigateBack", ["text:a.md", "studio:a.md"]);
      assert.equal(getSourceStudioPairForTests().exists, true);
    });

    await withAssociation(true, async () => {
      // @tests_req SwRS-MDOKFSTUDIO-LIFE-201#S2
      // A dirty document in each pane keeps its changes across a following and a relink.
      await makePair(a);
      await pressAnchor(a, false);
      await waitForPair("unlink", false);
      await openText(b, vscode.ViewColumn.One);
      await waitForLayout("unlinked: b in the source pane", ["text:b.md", "studio:a.md"]);
      await makeDirty(b);
      await makeDirty(a);
      await waitFor("the Studio pane renders the edited document", () => view(a)?.documentVersion === dirtyVersion(a) && view(a)?.phase === "ready", 30_000);
      await pressAnchor(a, true);
      await waitForLayout("relinked: the source pane shows a", ["text:a.md", "studio:a.md"]);
      assert.deepEqual([dirtyText(b), dirtyText(a)], [{ dirty: true, edited: true }, { dirty: true, edited: true }], "a relink keeps both unsaved changes");
      assert.ok(allTabs()[0]!.includes("text:b.md"), "the source pane's earlier document stays open");
      await openText(c, vscode.ViewColumn.One);
      await waitForLayout("a following", ["text:c.md", "studio:c.md"]);
      assert.deepEqual([dirtyText(b), dirtyText(a)], [{ dirty: true, edited: true }, { dirty: true, edited: true }], "a following keeps both unsaved changes");
      assert.deepEqual(allTabs().map((tabs) => [...tabs].sort()), [["text:a.md", "text:b.md", "text:c.md"], ["studio:a.md", "studio:c.md"]], "no tab was closed");
    });

    await withAssociation(true, async () => {
      // @tests_req SwRS-MDOKFSTUDIO-LIFE-201#S1
      // Anchor off: the button stays enabled, the user setting stays, another preview keeps its anchor; on: the source shows the Studio document.
      const configuration = vscode.workspace.getConfiguration(SETTINGS);
      const settingBefore = configuration.get<boolean>("scrollPreviewWithEditor");
      await makePair(a);
      await openStudio(c, vscode.ViewColumn.Three);
      await waitForLayout("another preview in a third group", ["text:a.md", "studio:a.md", "studio:c.md"]);
      await pressAnchor(a, false);
      await waitForPair("unlink", false);
      await openText(b, vscode.ViewColumn.One);
      await waitForLayout("unlinked: only the source pane changes", ["text:b.md", "studio:a.md", "studio:c.md"]);
      await assertLayoutStays("unlinked: nothing follows", ["text:b.md", "studio:a.md", "studio:c.md"]);
      pinPreviewForTests(a.toString());
      await waitFor("the anchor button of the Studio pane is enabled while the source shows another document", async () => {
        const frame = await findCurrentFrame(page);
        return frame !== undefined && !(await frame.locator("[data-sphinx-preview-anchor]").isDisabled());
      }, 30_000);
      assert.equal(vscode.workspace.getConfiguration(SETTINGS).get<boolean>("scrollPreviewWithEditor"), settingBefore, "the user setting is unchanged");
      assert.equal(view(c)?.scrollPreviewWithEditor, true, "a preview outside the pair keeps its anchor");
      await pressAnchor(a, true);
      await waitForPair("relink", true);
      await waitForLayout("relinked: the source pane shows the Studio document", ["text:a.md", "studio:a.md", "studio:c.md"]);
    });

    await withAssociation(true, async () => {
      // @tests_req SwRS-MDOKFSTUDIO-LIFE-201#S2
      // Q19: a change of scrollPreviewWithEditor while the pair exists does not flip it.
      const configuration = vscode.workspace.getConfiguration(SETTINGS);
      await makePair(a);
      try {
        await configuration.update("scrollPreviewWithEditor", false, vscode.ConfigurationTarget.Global);
        await settle(1500);
        assert.equal(getSourceStudioPairForTests().linked, true, "the pair stays linked");
        await openText(b, vscode.ViewColumn.One);
        await waitForLayout("still following", ["text:b.md", "studio:b.md"]);
      } finally {
        await configuration.update("scrollPreviewWithEditor", undefined, vscode.ConfigurationTarget.Global);
      }
    });

    await withAssociation(true, async () => {
      // @tests_req SwRS-MDOKFSTUDIO-LIFE-203#S2
      // Open as Text in the Studio pane: the pair ends when no other Studio tab stays there, and stays when one does.
      await makePair(a);
      await vscode.commands.executeCommand(OPEN_AS_TEXT);
      await waitForLayout("Open as Text without another Studio tab", ["text:a.md", "text:a.md"]);
      await noPair("the Studio pane has no Studio tab left");
      assert.equal(getSourceStudioPairForTests().record, undefined, "the record is gone");
      await closeEverything();
      await makePair(a);
      await openStudio(b, vscode.ViewColumn.Two);
      await waitForLayout("b in the Studio pane", ["text:b.md", "studio:b.md"]);
      await vscode.commands.executeCommand(OPEN_AS_TEXT);
      await waitFor("the Studio pane's active tab is text", () => layout()[1] === "text:b.md");
      await settle(1500);
      assert.equal(getSourceStudioPairForTests().exists, true, "another Studio tab stays in the Studio pane: the pair stays");
      await closeEverything();
      // Open in Studio in the source pane: the same rule for the source pane's text tabs.
      await makePair(a);
      await openText(b, vscode.ViewColumn.One);
      await waitForLayout("b in the source pane", ["text:b.md", "studio:b.md"]);
      await vscode.commands.executeCommand("vscode.openWith", b, EDITOR_VIEW_TYPE, { viewColumn: vscode.ViewColumn.One, preview: false });
      await waitFor("b as a Studio tab in the source pane", () => allTabs()[0]!.includes("studio:b.md"));
      await settle(1500);
      assert.equal(getSourceStudioPairForTests().exists, true, "another text tab stays in the source pane: the pair stays");
      await closeEverything();
      await makePair(a);
      const sourceGroup = sortedGroups()[0]!;
      await vscode.commands.executeCommand("vscode.openWith", a, EDITOR_VIEW_TYPE, { viewColumn: vscode.ViewColumn.One, preview: false });
      await waitFor("a as a Studio tab in the source pane", () => allTabs()[0]!.includes("studio:a.md"));
      await vscode.window.tabGroups.close(sourceGroup.tabs.filter((tab) => describeTab(tab) === "text:a.md"), true);
      await waitFor("no text tab left in the source pane", () => !allTabs()[0]!.includes("text:a.md"));
      await noPair("the source pane has no Markdown text tab left");
    });

    await withAssociation(true, async () => {
      // @tests_req SwRS-MDOKFSTUDIO-LIFE-203#S1
      // Closing the Studio pane's group ends the pair and removes its record: a file opened next changes only the active group.
      await makePair(a);
      assert.notEqual(getSourceStudioPairForTests().record, undefined, "the pair is recorded in the workspace state");
      await vscode.window.tabGroups.close(sortedGroups()[1]!, true);
      await waitFor("one group left", () => vscode.window.tabGroups.all.length === 1);
      await noPair("the Studio group closed");
      assert.equal(getSourceStudioPairForTests().record, undefined, "the record is removed");
      await openText(b, vscode.ViewColumn.One);
      await assertLayoutStays("opening b changes only the active group", ["text:b.md"]);
      await closeEverything();
      // The source pane's last Markdown text tab closes.
      await makePair(a);
      await vscode.window.tabGroups.close(sortedGroups()[0]!.tabs, true);
      await waitFor("one group left", () => vscode.window.tabGroups.all.length === 1);
      await noPair("the last Markdown text tab closed");
      assert.equal(getSourceStudioPairForTests().record, undefined, "the record is removed");
      await openStudio(b, vscode.ViewColumn.One);
      await assertLayoutStays("opening b changes only the active group", ["studio:b.md"]);
    });
  } finally {
    pinPreviewForTests(undefined);
    await browser.close();
  }
}
