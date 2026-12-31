import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import type { Page } from "playwright-core";
import * as vscode from "vscode";

import {
  COMMAND_ID, disposeActivePreviewForTests, getActivePreviewForTests, getActivePreviewPanelForTests,
  previewGroupUnlocksSettledForTests,
} from "./extensionApi";
import { connectWorkbench, MOD, openSidePreview, typeText, waitFor as waitForState, withCurrentFrame } from "./realInput/harness";
import { windowFocusReport } from "./windowFocus";

async function waitFor(description: string, predicate: () => boolean | Promise<boolean>): Promise<void> {
  await waitForState(description, predicate, 20_000);
}
const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const thread = (id: string, line: number, quote: string) => ({
  id,
  anchor: { line, endLine: line, quote, prefix: "", suffix: "" },
  resolved: false,
  createdAt: "2026-10-21T10:00:00Z",
  comments: [{ id: `c_${id}`, author: "Ada", createdAt: "2026-10-21T10:00:00Z", body: `Body ${id}` }],
});
const sidecarText = (document: string, threads: unknown[]) =>
  `${JSON.stringify({ version: 1, document, threads }, null, 2)}\n`;
const liveLines = (): Record<string, number> =>
  Object.fromEntries((getActivePreviewForTests()?.comments.last ?? []).map((t) => [t.id, t.anchor.line]));

/** Waits until the page highlights exactly these passages, in document order. */
async function waitForHighlights(page: Page, expected: readonly string[]): Promise<void> {
  await waitFor(`the highlights ${JSON.stringify(expected)}`, async () => JSON.stringify(await withCurrentFrame(page,
    (frame) => frame.locator("#sphinx-myst-preview-content mark[data-okf-comment-thread]").allInnerTexts()))
    === JSON.stringify(expected));
}

/**
 * Closes the preview, then every editor. The group of a closed preview is unlocked with focus
 * commands that run after the close: waited for, or they take the focus from the next keys.
 */
async function closeEverything(): Promise<void> {
  disposeActivePreviewForTests();
  await previewGroupUnlocksSettledForTests();
  await vscode.commands.executeCommand("workbench.action.closeAllEditors");
}

/** Where the focus is, for the message of an action that did not happen. */
async function focusState(page: Page): Promise<string> {
  return `active tab group column ${vscode.window.tabGroups.activeTabGroup.viewColumn}, `
    + `preview panel active: ${getActivePreviewPanelForTests()?.active}; `
    + await windowFocusReport(page).catch((error: unknown) => `no focus report: ${String(error)}`);
}

/**
 * Runs an action that goes to the focused part of the window (Ctrl+S, `undo`) on the source editor
 * of `source`. A preview webview can report its focus late and take it back, and the action is then
 * lost: until `done()`, show the editor, wait until it has the focus, act, and do it all again when
 * nothing happened after a moment, within one timeout. An action is never asked once `done()` holds.
 */
async function actInSourceEditor(
  page: Page,
  source: vscode.TextDocument,
  description: string,
  act: () => PromiseLike<unknown>,
  done: () => boolean,
): Promise<void> {
  const deadline = Date.now() + 20_000;
  let lastError: unknown = "none";
  // False once the time is up or the predicate throws; what it threw is kept for the timeout below.
  const within = (ms: number, predicate: () => boolean | Promise<boolean>): Promise<boolean> =>
    waitForState(description, async () => {
      try {
        return await predicate();
      } catch (error) {
        lastError = error;
        throw error;
      }
    }, Math.max(0, Math.min(ms, deadline - Date.now()))).then(() => true, () => false);
  const hasFocus = async (): Promise<boolean> =>
    vscode.window.tabGroups.activeTabGroup.viewColumn === vscode.ViewColumn.One
    && await page.evaluate(() => document.activeElement?.closest(".monaco-editor") != null);
  let asked = 0;
  while (!done()) {
    if (Date.now() >= deadline) {
      throw new Error(`Timed out waiting for ${description} (asked ${asked} times, last error: ${String(lastError)}); `
        + await focusState(page));
    }
    await vscode.window.showTextDocument(source, { viewColumn: vscode.ViewColumn.One, preserveFocus: false });
    await vscode.commands.executeCommand("workbench.action.focusActiveEditorGroup");
    if (await within(2_000, hasFocus) && !done()) {
      await act();
      asked += 1;
      await within(2_000, done);
    }
  }
}

/** The thread written in the document itself. */
const OWN_THREAD = "t_0000000a";

// @accepts_req StRS-MDOKFSTUDIO-REVIEW-003#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-019#S3
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-022#S1
/**
 * A thread of the document and three of its comments file stay on their passages while lines are
 * typed above them with real keys; neither typing nor a save writes the comments file.
 */
async function keepsThreadsOnTheirText(page: Page, directory: string): Promise<void> {
  const filePath = path.join(directory, "notes.md");
  const sidecarPath = path.join(directory, "notes.comments.json");
  fs.writeFileSync(filePath, [
    "# Notes", "", "The first paragraph is here.", "", "The second paragraph is here.", "",
    "The gone soon sentence lives here.", "",
    `The <!-- COMMENT:${OWN_THREAD}:start -->marked passage<!-- COMMENT:${OWN_THREAD}:end --> has its own thread.`, "",
    `<!-- COMMENT:${OWN_THREAD}:thread`, '<comment id="c_0000000a" name="Ada" date="2026-10-21T10:00:00.000Z">',
    "In the document.", "</comment>", "-->", "",
  ].join("\n"));
  const initial = sidecarText("notes.md", [
    thread("t1", 3, "first paragraph"), thread("t2", 5, "second paragraph"), thread("t3", 7, "gone soon sentence"),
  ]);
  fs.writeFileSync(sidecarPath, initial);
  const document = await vscode.workspace.openTextDocument(vscode.Uri.file(filePath));
  await vscode.window.showTextDocument(document, vscode.ViewColumn.One);
  await vscode.commands.executeCommand(COMMAND_ID);
  await waitFor("the threads", () => (getActivePreviewForTests()?.comments.last?.length ?? 0) === 4);
  assert.deepEqual(getActivePreviewForTests()?.comments.last?.filter((t) => t.id !== OWN_THREAD).map((t) => t.orphaned),
    [false, false, false]);
  const passages = ["first paragraph", "second paragraph", "gone soon sentence", "marked passage"];
  await waitForHighlights(page, passages);

  // Typing with two cursors: each key is one change event with two inserts. Lines shift in memory,
  // nothing is written, and each highlight stays on its passage.
  const editor = await vscode.window.showTextDocument(document, vscode.ViewColumn.One);
  editor.selections = [new vscode.Selection(0, 0, 0, 0), new vscode.Selection(3, 0, 3, 0)];
  await typeText(page, "Intro\n");
  await waitFor("the shifted lines", () => liveLines().t1 === 4 && liveLines().t2 === 7);
  await waitForHighlights(page, passages);
  await pause(700);
  // @tests_req SwRS-MDOKFSTUDIO-REVIEW-019#S7
  assert.equal(fs.readFileSync(sidecarPath, "utf8"), initial, "no sidecar write while typing");

  // Remove the sentence of t3: the page is told it is orphaned; still nothing written.
  const target = document.getText().split("\n").findIndex((text) => text.includes("gone soon"));
  await editor.edit((builder) => builder.delete(new vscode.Range(target, 0, target + 1, 0)));
  await pause(700);
  assert.equal(fs.readFileSync(sidecarPath, "utf8"), initial);

  // A save writes nothing to the comments file; the page keeps the threads on their moved lines.
  await actInSourceEditor(page, document, "the document to be saved",
    () => page.keyboard.press(`${MOD}+s`), () => !document.isDirty);
  await pause(700);
  assert.equal(fs.readFileSync(sidecarPath, "utf8"), initial, "a save writes no comments file");
  assert.deepEqual([liveLines().t1, liveLines().t2], [4, 7]);
  await waitForHighlights(page, passages.filter((passage) => passage !== "gone soon sentence"));

  // @tests_req SwRS-MDOKFSTUDIO-REVIEW-022#S3
  // A sidecar with unsaved changes in an editor is not written.
  const before = fs.readFileSync(sidecarPath, "utf8");
  const sidecarDocument = await vscode.workspace.openTextDocument(vscode.Uri.file(sidecarPath));
  const sidecarEditor = await vscode.window.showTextDocument(sidecarDocument, vscode.ViewColumn.Two);
  await sidecarEditor.edit((builder) => builder.insert(new vscode.Position(0, 0), " "));
  assert.equal(sidecarDocument.isDirty, true);
  const again = await vscode.window.showTextDocument(document, vscode.ViewColumn.One);
  await again.edit((builder) => builder.insert(new vscode.Position(0, 0), "More\n"));
  await document.save();
  await pause(700);
  assert.equal(fs.readFileSync(sidecarPath, "utf8"), before, "a dirty sidecar is not overwritten");
  await vscode.window.showTextDocument(sidecarDocument, vscode.ViewColumn.Two);
  await vscode.commands.executeCommand("workbench.action.files.revert");
  await closeEverything();
}

/** A thread on a line with a role keeps its place on first open (rendered text is not the source). */
async function keepsAThreadOnALineWithARole(directory: string): Promise<void> {
  // A thread on a line with a role keeps its place on first open (rendered text is not the source).
  const roles = path.join(directory, "roles.md");
  fs.writeFileSync(roles, "# R\n\nAs shown in {cite}`smith2020` the result holds.\n");
  fs.writeFileSync(path.join(directory, "roles.comments.json"),
    sidecarText("roles.md", [thread("r1", 3, "As shown in Smith, 2020 the result holds.")]));
  await vscode.window.showTextDocument(await vscode.workspace.openTextDocument(vscode.Uri.file(roles)), vscode.ViewColumn.One);
  await vscode.commands.executeCommand(COMMAND_ID);
  await waitFor("the role thread", () => getActivePreviewForTests()?.comments.last?.length === 1);
  assert.equal(getActivePreviewForTests()?.comments.last?.[0].orphaned, false, "not orphaned at its own line");
  await closeEverything();
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-022#S3
/** No comments file is created, and an invalid one stays as it is. */
async function leavesTheCommentsFileAlone(directory: string): Promise<void> {
  // No sidecar is created; an invalid one stays as it is.
  const plain = path.join(directory, "plain.md");
  fs.writeFileSync(plain, "# Plain\n\nText.\n");
  const plainDocument = await vscode.workspace.openTextDocument(vscode.Uri.file(plain));
  const plainEditor = await vscode.window.showTextDocument(plainDocument, vscode.ViewColumn.One);
  await vscode.commands.executeCommand(COMMAND_ID);
  await plainEditor.edit((builder) => builder.insert(new vscode.Position(0, 0), "New\n"));
  await plainDocument.save();
  await pause(700);
  assert.equal(fs.existsSync(path.join(directory, "plain.comments.json")), false, "never creates a sidecar");
  fs.writeFileSync(path.join(directory, "plain.comments.json"), "{bad");
  await plainEditor.edit((builder) => builder.insert(new vscode.Position(0, 0), "More\n"));
  await plainDocument.save();
  await pause(700);
  assert.equal(fs.readFileSync(path.join(directory, "plain.comments.json"), "utf8"), "{bad");
  await closeEverything();
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-019#S8
/** The threads are checked again after an undo of the buffer. */
async function placesAThreadAgainAfterAnUndo(page: Page, directory: string): Promise<void> {
  // A row the thread quotes is deleted, then the delete is undone: the thread is orphaned while the
  // quote is gone and placed again on its line after the undo (SwRS REVIEW-019); nothing is written.
  const undoPath = path.join(directory, "undo.md");
  const undoSidecar = path.join(directory, "undo.comments.json");
  fs.writeFileSync(undoPath, ["# Table", "", "| Name | Value |", "| --- | --- |", "| alpha | 1 |", "| beta | 2 |", ""].join("\n"));
  const undoText = sidecarText("undo.md", [thread("t1", 6, "beta")]);
  fs.writeFileSync(undoSidecar, undoText);
  const undoDocument = await vscode.workspace.openTextDocument(vscode.Uri.file(undoPath));
  await vscode.window.showTextDocument(undoDocument, vscode.ViewColumn.One);
  await vscode.commands.executeCommand(COMMAND_ID);
  await waitFor("the thread", () => getActivePreviewForTests()?.comments.last?.length === 1);
  assert.equal(getActivePreviewForTests()?.comments.last?.[0].orphaned, false);
  // The page is shown and done with its first render before the test leaves it.
  await waitForHighlights(page, ["beta"]);
  const original = undoDocument.getText();
  const deleteRow = new vscode.WorkspaceEdit();
  deleteRow.delete(vscode.Uri.file(undoPath), new vscode.Range(5, 0, 6, 0));
  assert.equal(await vscode.workspace.applyEdit(deleteRow), true);
  await waitFor("the orphan", () => getActivePreviewForTests()?.comments.last?.[0]?.orphaned === true);
  // The delete is the only edit of this document: an undo asked twice has nothing more to undo.
  await actInSourceEditor(page, undoDocument, "the undo to restore the buffer",
    () => vscode.commands.executeCommand("undo"), () => undoDocument.getText().includes("| beta | 2 |"));
  assert.equal(undoDocument.getText(), original, "the undo restores the document as it was");
  await waitFor("the thread placed again", () => {
    const last = getActivePreviewForTests()?.comments.last?.[0];
    return last?.orphaned === false && last.anchor.line === 6;
  });
  assert.equal(fs.readFileSync(undoSidecar, "utf8"), undoText, "the comments file is not written");
  assert.equal(undoDocument.getText(), original, "nothing undone after the restore");
  await closeEverything();
}

// @accepts_req StRS-MDOKFSTUDIO-REVIEW-003#S2
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-023#S1
/**
 * A document renamed in the Explorer, with the keyboard, takes its comments file along; opened under
 * its new name, its thread is on its passage.
 */
async function renameTakesTheCommentsAlong(page: Page, directory: string): Promise<void> {
  const oldName = path.join(directory, "move-me.md");
  const newName = path.join(directory, "moved.md");
  const moved = path.join(directory, "moved.comments.json");
  const threads = [thread("m1", 3, "Text here")];
  fs.writeFileSync(oldName, "# A\n\nText here.\n");
  fs.writeFileSync(path.join(directory, "move-me.comments.json"), sidecarText("move-me.md", threads));
  await vscode.commands.executeCommand("workbench.view.explorer");
  await vscode.commands.executeCommand("revealInExplorer", vscode.Uri.file(oldName));
  const row = page.locator(".explorer-folders-view .monaco-list-row")
    .filter({ has: page.locator(".label-name", { hasText: /^move-me\.md$/u }) });
  await waitFor("the row move-me.md in the Explorer", async () => await row.count() === 1);
  await row.click();
  // The click also opens the file, which may take the focus: give it back to the Explorer and its selection.
  await vscode.commands.executeCommand("workbench.files.action.focusFilesExplorer");
  await page.keyboard.press("F2");
  await page.locator(".explorer-folders-view .monaco-inputbox input").waitFor();
  // F2 selects the name without its extension.
  await typeText(page, "moved");
  await page.keyboard.press("Enter");
  await waitFor("the sidecar to move", () => fs.existsSync(moved));
  assert.equal(fs.existsSync(path.join(directory, "move-me.comments.json")), false);
  await waitFor("the document name", () => JSON.parse(fs.readFileSync(moved, "utf8")).document === "moved.md");
  assert.equal(JSON.parse(fs.readFileSync(moved, "utf8")).threads[0].id, "m1");
  assert.deepEqual(JSON.parse(fs.readFileSync(moved, "utf8")).threads, threads, "the same threads");

  await closeEverything();
  await openSidePreview(await vscode.workspace.openTextDocument(vscode.Uri.file(newName)));
  await waitForHighlights(page, ["Text here"]);
  await closeEverything();
  await vscode.commands.executeCommand("workbench.action.closeSidebar");
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-023#S3
/** A rename onto an existing comments file overwrites nothing: the old one stays. */
async function renameNeverOverwritesACommentsFile(directory: string): Promise<void> {
  // Rename onto an existing sidecar: nothing is overwritten, the old one stays.
  const keepOld = path.join(directory, "keep.md");
  const keepNew = path.join(directory, "target.md");
  fs.writeFileSync(keepOld, "# K\n\nText here.\n");
  fs.writeFileSync(keepNew, "# T\n");
  const keepSidecar = sidecarText("keep.md", [thread("k1", 3, "Text here")]);
  const targetSidecar = sidecarText("target.md", [thread("x1", 1, "T")]);
  fs.writeFileSync(path.join(directory, "keep.comments.json"), keepSidecar);
  fs.writeFileSync(path.join(directory, "target.comments.json"), targetSidecar);
  const conflict = new vscode.WorkspaceEdit();
  conflict.renameFile(vscode.Uri.file(keepOld), vscode.Uri.file(path.join(directory, "target2.md")));
  fs.writeFileSync(path.join(directory, "target2.comments.json"), targetSidecar);
  assert.equal(await vscode.workspace.applyEdit(conflict), true);
  await pause(1000);
  assert.equal(fs.readFileSync(path.join(directory, "keep.comments.json"), "utf8"), keepSidecar);
  assert.equal(fs.readFileSync(path.join(directory, "target2.comments.json"), "utf8"), targetSidecar);
}

/**
 * T45: threads of a comments file follow the text. Edits shift them in memory; neither typing nor a
 * save writes the file; no sidecar is created; an invalid or dirty sidecar is left alone; a renamed
 * document takes its sidecar along, never over another one.
 */
export async function run(): Promise<void> {
  assert.equal(vscode.workspace.isTrusted, true);
  const extensionRoot = path.resolve(__dirname, "../../..");
  const directory = fs.mkdtempSync(path.join(extensionRoot, "test", "integration", "fixtures", "comment-anchors-"));
  const { browser, page } = await connectWorkbench();
  try {
    await keepsThreadsOnTheirText(page, directory);
    await keepsAThreadOnALineWithARole(directory);
    await leavesTheCommentsFileAlone(directory);
    await placesAThreadAgainAfterAnUndo(page, directory);
    await renameTakesTheCommentsAlong(page, directory);
    await renameNeverOverwritesACommentsFile(directory);
  } finally {
    await closeEverything();
    await browser.close();
    fs.rmSync(directory, { recursive: true, force: true });
  }
}
