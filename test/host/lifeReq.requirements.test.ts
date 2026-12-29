/**
 * Requirement tests of the preview lifecycle (scope lifecycle-sync) that run the real activation
 * against the fake `vscode` module (`lifeReqHarness.ts`). Each test asserts what the code does
 * today; a Known issue of a requirement is asserted as it behaves.
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { test, type TestContext } from "node:test";

import { parsedPageCount } from "../../src/core/preview/contentPatch";
import { trueDescription } from "../../src/core/preview/pageDescription";
import type { PreviewSession } from "../../src/session/previewSession";
import {
  captured,
  COMMAND_ID,
  fake,
  FakeTextDocument,
  identityOfDocument,
  outsideRoot,
  arrived,
  lastHtml,
  lastRendered,
  newPanel,
  restore,
  runAndSettle,
  start,
  watchFlush,
  REFRESH_COMMAND_ID,
  setRenderOverrideForTests,
  Uri,
  workspaceRoot,
  writeFile,
  type FakeWebviewPanel,
  type Studio,
} from "./lifeReqHarness";
import { needsSymlinks } from "../shared/symlinks";
import { pageText } from "../../src/core/preview/pageParts";

const DEFAULT_PANEL_TYPE = "markdown-okf-schema-studio.preview";
const EDITOR_TYPE = "markdown-okf-schema-studio.editor";

function sessionsOf(studio: Studio): PreviewSession[] {
  return [...studio.manager.sessions()];
}

/** Opens `file` in an Open With editor (a fixed preview) and waits for its first page. */
async function openWith(studio: Studio, file: string): Promise<FakeWebviewPanel> {
  const document = await fake.controls.showDocument(file);
  const panel = newPanel(EDITOR_TYPE);
  await captured.provider!.resolveCustomTextEditor(document, panel);
  await studio.renderDone(panel);
  return panel;
}

const restoredState = (file: string): Record<string, unknown> => ({ documentId: Uri.file(file).toString(), sourceFile: file });

// @tests_req SwRS-MDOKFSTUDIO-WORK-014#S1
test("deleting the shown file shows The active Markdown source was deleted.", async (t) => {
  const studio = start(t);
  const file = writeFile("# A\n");
  const { panel } = await studio.openSide(file);
  const watcher = studio.dependencyWatcherOf(workspaceRoot);
  const assignments = panel.htmlAssignments.length;
  watcher.deleted.fire(Uri.file(path.join(workspaceRoot, "not-included.md")));
  await studio.advance(100);
  assert.equal(panel.htmlAssignments.length, assignments, "an unrelated deletion changes nothing");
  fs.rmSync(file);
  watcher.deleted.fire(Uri.file(file));
  assert.match(lastHtml(panel), /Preview source missing/u);
  assert.match(lastHtml(panel), /The active Markdown source was deleted\./u);
});

test("renaming the shown file shows The active Markdown source was renamed or deleted.", async (t) => {
  const studio = start(t);
  const file = writeFile("# A\n");
  const { panel } = await studio.openSide(file);
  const renamed = path.join(workspaceRoot, `renamed-${path.basename(file)}`);
  fs.renameSync(file, renamed);
  fake.controls.events.renameFiles.fire({ files: [{ oldUri: Uri.file(file), newUri: Uri.file(renamed) }] });
  assert.match(lastHtml(panel), /Preview source missing/u);
  assert.match(lastHtml(panel), /The active Markdown source was renamed or deleted\./u);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-011#S2
test("renaming a file the render depends on renders the document again, an unrelated rename does not", async (t) => {
  const studio = start(t);
  const intro = writeFile("Included text.\n", workspaceRoot, `parts-${process.pid}/intro.md`);
  const file = writeFile(`# Main\n\n\`\`\`{include} parts-${process.pid}/intro.md\n\`\`\`\n`);
  await studio.openSide(file);
  await studio.advance(100);
  const session = studio.manager.active!;
  assert.equal(session.queue.dependsOn(intro), true, "the include is a dependency of the render");
  const rendered = (): number => session.probe.renderedStages;
  const before = rendered();
  const unrelated = writeFile("Other.\n");
  fake.controls.events.renameFiles.fire({ files: [{ oldUri: Uri.file(unrelated), newUri: Uri.file(`${unrelated}.bak`) }] });
  await studio.advance(200);
  assert.equal(rendered(), before, "an unrelated rename starts no render");
  const start2 = path.join(path.dirname(intro), "start.md");
  fs.renameSync(intro, start2);
  fake.controls.events.renameFiles.fire({ files: [{ oldUri: Uri.file(intro), newUri: Uri.file(start2) }] });
  await studio.advance(200);
  await studio.until(() => rendered() > before, "the render that follows the rename");
  assert.ok(rendered() > before, "the dependency rename renders the document again");
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-014#S4
// @tests_req SwRS-MDOKFSTUDIO-WORK-014#S5
test("a missing source that comes back renders again by itself", async (t) => {
  const studio = start(t);
  const file = writeFile("# Back\n\nReturned text.\n");
  const { panel } = await studio.openSide(file);
  const watcher = studio.dependencyWatcherOf(workspaceRoot);
  fs.rmSync(file);
  watcher.deleted.fire(Uri.file(file));
  assert.match(lastHtml(panel), /Preview source missing/u);
  const other = writeFile("# Not the source\n");
  watcher.created.fire(Uri.file(other));
  await studio.advance(200);
  assert.match(lastHtml(panel), /Preview source missing/u, "a created file that is not the source changes nothing");
  fs.writeFileSync(file, "# Back\n\nReturned text.\n", "utf8");
  watcher.created.fire(Uri.file(file));
  await studio.advance(300);
  // The timers have fired; the render they started may still be reading the disk.
  await studio.until(() => /Returned text\./u.test(lastHtml(panel)), "the page of the returned source");
  assert.match(lastHtml(panel), /Returned text\./u);
  assert.doesNotMatch(lastHtml(panel), /Preview source missing/u);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-014#S3
test("the default reason of a missing source is The active Markdown source is unavailable.", async (t) => {
  const studio = start(t);
  const vanished = writeFile("# Gone\n");
  await fake.controls.showDocument(vanished);
  fs.rmSync(vanished);
  const before = fake.controls.panels.length;
  void studio.runCommand(COMMAND_ID);
  await studio.until(() => fake.controls.panels.length > before, "the preview panel");
  const created = fake.controls.panels.at(-1)!;
  await studio.advance(100);
  await studio.until(() => /Preview source missing/u.test(lastHtml(created)), "the page of the missing source");
  assert.match(lastHtml(created), /Preview source missing/u);
  assert.match(lastHtml(created), /The active Markdown source is unavailable\./u);
  created.dispose();

  const file = writeFile("# Edit\n");
  const { panel, document: shown } = await studio.openSide(file);
  fs.rmSync(file);
  fake.controls.changeDocument(shown, "# Edited after the file vanished\n");
  assert.match(lastHtml(panel), /The active Markdown source is unavailable\./u);
});

test("a source whose symbolic link leaves the root counts as missing", needsSymlinks, async (t) => {
  const studio = start(t);
  const target = writeFile("# Outside\n", outsideRoot);
  const link = path.join(workspaceRoot, `link-${process.pid}.md`);
  fs.symlinkSync(target, link);
  const regular = writeFile("# Inside\n");
  const { panel } = await studio.openSide(regular);
  const session = studio.manager.active!;
  assert.equal(studio.manager.sourceAvailable(session), true, "a file below the root is available");
  const linked = await fake.controls.showDocument(link);
  const before = fake.controls.panels.length;
  await runAndSettle(studio, COMMAND_ID);
  assert.equal(fake.controls.panels.length, before, "the existing side preview is reused");
  const linkedSession = studio.manager.active!;
  assert.equal(linkedSession.documentUri, linked.uri.toString());
  assert.equal(studio.manager.sourceAvailable(linkedSession), false, "the link resolves outside the root");
  assert.match(lastHtml(panel), /Preview source missing/u);
});

test("a document that is not a saved .md file shows The restored or active source is not a Markdown file.", async (t) => {
  const studio = start(t);
  const file = writeFile("# A\n");
  const { panel } = await studio.openSide(file);
  const session = studio.manager.active!;
  const untitled = new FakeTextDocument(new Uri("untitled", "Untitled-1"), "# Untitled\n");
  await studio.manager.requestDocument(session, studio.activation.host.documents.of(untitled as never));
  assert.match(lastHtml(panel), /Preview source missing/u);
  assert.match(lastHtml(panel), /The restored or active source is not a Markdown file\./u);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-012#S3
test("a failed render of a document that was not shown yet shows Preview unavailable", async (t) => {
  const studio = start(t);
  const fileA = writeFile("# Alpha page\n\nAlpha text.\n");
  const fileB = writeFile("# Beta page\n");
  const { panel } = await studio.openSide(fileA);
  setRenderOverrideForTests(() => Promise.reject(new Error("render of B failed")));
  await fake.controls.showDocument(fileB);
  fake.controls.events.changeActiveEditor.fire(fake.vscode.window.activeTextEditor);
  await studio.until(() => studio.manager.active!.documentUri === Uri.file(fileB).toString(), "the switch to B");
  await studio.advance(300);
  await studio.until(() => /render of B failed/u.test(lastHtml(panel)), "the error page of B");
  assert.match(lastHtml(panel), /Preview unavailable/u);
  assert.match(lastHtml(panel), /render of B failed/u);
  assert.doesNotMatch(lastHtml(panel), /Alpha text/u, "nothing of the previous document stays");
  assert.equal(studio.manager.active!.status, "error");
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-008#S4
// @tests_req SwRS-MDOKFSTUDIO-WORK-008#S8
test("Refresh Preview does nothing while the active text editor shows another document", async (t) => {
  const studio = start(t);
  const fileA = writeFile("# A\n");
  const fileB = writeFile("# B\n");
  await studio.openSide(fileA);
  await studio.advance(100);
  const session = studio.manager.active!;
  const messages = fake.controls.shownMessages.length;
  await fake.controls.showDocument(fileB);
  const stages = session.probe.renderedStages;
  await runAndSettle(studio, REFRESH_COMMAND_ID);
  assert.equal(session.probe.renderedStages, stages, "no render starts");
  assert.equal(fake.controls.shownMessages.length, messages, "no message appears");
  (fake.vscode.window as unknown as { activeTextEditor: unknown }).activeTextEditor = undefined;
  await runAndSettle(studio, REFRESH_COMMAND_ID);
  assert.ok(session.probe.renderedStages > stages, "without a text editor the newest preview's own document renders again");
});

test("Refresh Preview acts on the preview created last that is still open", async (t) => {
  const studio = start(t);
  const file = writeFile("# Shared\n");
  await studio.openSide(file);
  await studio.advance(100);
  const side = studio.manager.active!;
  const withPanel = await openWith(studio, file);
  await studio.advance(200);
  const withSession = studio.manager.active!;
  assert.notEqual(withSession, side, "the Open With tab is the newest session");
  await fake.controls.showDocument(file);
  const [sideStages, withStages] = [side.probe.renderedStages, withSession.probe.renderedStages];
  await runAndSettle(studio, REFRESH_COMMAND_ID);
  assert.equal(side.probe.renderedStages, sideStages, "the older preview does not render");
  assert.ok(withSession.probe.renderedStages > withStages, "the newest preview renders again");
  withPanel.dispose();
  assert.equal(studio.manager.active, side, "after the newest closes the newest remaining is the target");
  const again = side.probe.renderedStages;
  await runAndSettle(studio, REFRESH_COMMAND_ID);
  assert.ok(side.probe.renderedStages > again);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-003#S9
test("Open Preview to Side refuses a file that is not a saved Markdown file", async (t) => {
  const studio = start(t);
  const typescript = writeFile("export {};\n", workspaceRoot, `code-${process.pid}.ts`);
  await fake.controls.showDocument(typescript);
  const panels = fake.controls.panels.length;
  const messages = fake.controls.shownMessages.length;
  await studio.runCommand(COMMAND_ID);
  assert.equal(fake.controls.panels.length, panels, "no preview opens");
  assert.deepEqual(fake.controls.shownMessages.slice(messages), [
    { kind: "information", text: "Open a Markdown file to use Markdown OKF-Schema Studio." },
  ]);
  (fake.vscode.window as unknown as { activeTextEditor: unknown }).activeTextEditor = undefined;
  await studio.runCommand(COMMAND_ID);
  assert.equal(fake.controls.shownMessages.length, messages + 2, "with no text editor the same message shows");
  assert.equal(fake.controls.panels.length, panels);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-003#S10
// @tests_req SwRS-MDOKFSTUDIO-WORK-003#S12
// @tests_req SwRS-MDOKFSTUDIO-WORK-003#S15
test("Open Preview to Side from a Studio Open With tab previews that tab's file", async (t) => {
  const studio = start(t);
  const file = writeFile("# From the Open With tab\n");
  fake.controls.activateCustomEditorTab(file);
  assert.equal(fake.vscode.window.activeTextEditor, undefined, "no text editor is active");
  const panels = fake.controls.panels.length;
  const messages = fake.controls.shownMessages.length;
  await runAndSettle(studio, COMMAND_ID);
  assert.equal(fake.controls.shownMessages.length, messages, "no refusal message");
  assert.equal(fake.controls.panels.length, panels + 1, "a side preview opens");
  assert.equal(sessionsOf(studio).at(-1)!.documentUri.endsWith(path.basename(file)), true);
  fake.controls.activateCustomEditorTab(file, "some.other.editor");
  const refused = fake.controls.shownMessages.length;
  await runAndSettle(studio, COMMAND_ID);
  assert.deepEqual(fake.controls.shownMessages.slice(refused), [
    { kind: "information", text: "Open a Markdown file to use Markdown OKF-Schema Studio." },
  ], "a custom editor of another type is still refused");
  assert.equal(fake.controls.panels.length, panels + 1, "and no further preview opens");
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-003#S16
test("Open Preview to Side reports a file it cannot open", async (t) => {
  const studio = start(t);
  const missing = path.join(workspaceRoot, `deleted-${process.pid}.md`);
  const panels = fake.controls.panels.length;
  const messages = fake.controls.shownMessages.length;
  await studio.runCommand(COMMAND_ID, Uri.file(missing));
  assert.equal(fake.controls.panels.length, panels, "no preview opens");
  const shown = fake.controls.shownMessages.slice(messages);
  assert.equal(shown.length, 1);
  assert.equal(shown[0]!.kind, "error");
  assert.ok(shown[0]!.text.startsWith(`Cannot open ${missing}: `), shown[0]!.text);
  // A failure that is no Error object: the reason is the failure converted to a string.
  const workspaceApi = fake.vscode.workspace as unknown as { openTextDocument: (uri: Uri) => Promise<unknown> };
  const original = workspaceApi.openTextDocument;
  workspaceApi.openTextDocument = () => Promise.reject("the disk is gone");
  try {
    await studio.runCommand(COMMAND_ID, Uri.file(missing));
  } finally {
    workspaceApi.openTextDocument = original;
  }
  assert.deepEqual(fake.controls.shownMessages.at(-1), { kind: "error", text: `Cannot open ${missing}: the disk is gone` });
  assert.equal(fake.controls.panels.length, panels);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-003#S4
test("Open Preview to Side on the shown document reveals the preview and renders it again", async (t) => {
  const studio = start(t);
  const file = writeFile("# Twice\n");
  const { panel } = await studio.openSide(file);
  await studio.advance(100);
  const session = studio.manager.active!;
  const requestId = session.stage!.requestId;
  const panels = fake.controls.panels.length;
  panel.viewColumn = 3;
  await runAndSettle(studio, COMMAND_ID);
  assert.equal(fake.controls.panels.length, panels, "no second panel opens");
  assert.equal(studio.manager.sessions().size, 1);
  assert.ok(session.stage!.requestId > requestId, "the document was rendered again");
});

test("Open Preview to Side ignores previews that do not follow the active editor", async (t) => {
  const studio = start(t);
  const file = writeFile("# Fixed\n");
  const fixed = await openWith(studio, file);
  const fixedSession = studio.manager.active!;
  assert.equal(fixedSession.followsActiveEditor, false);
  const panels = fake.controls.panels.length;
  await fake.controls.showDocument(file);
  void studio.runCommand(COMMAND_ID);
  await studio.until(() => fake.controls.panels.length > panels, "a new side preview panel");
  await studio.advance(100);
  assert.equal(studio.manager.sessions().size, 2);
  assert.deepEqual(sessionsOf(studio).map((session) => session.followsActiveEditor), [false, true]);
  assert.equal(fixed.disposed, false, "the Open With tab stays");
});

test("the side preview and the Open With editor do not retain their page while hidden", async (t) => {
  const studio = start(t);
  await studio.openSide(writeFile("# Side\n"));
  assert.notEqual(captured.panelOptions.at(-1)!.retainContextWhenHidden, true);
  assert.notEqual(captured.editorOptions!.webviewOptions!.retainContextWhenHidden, true);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-023#S3
test("previews of one root share one file watcher, which closing the last preview removes with its subscriptions", async (t) => {
  const studio = start(t);
  const file = writeFile("# Watched\n");
  const { panel } = await studio.openSide(file);
  const otherPanel = await openWith(studio, file);
  const watchers = studio.dependencyWatchers(workspaceRoot);
  assert.equal(watchers.length, 1, "both previews share one watcher of the folder");
  const [shared] = watchers;
  assert.equal(shared!.disposed, false);
  assert.ok(shared!.changed.size > 0 && shared!.created.size > 0 && shared!.deleted.size > 0);
  panel.dispose();
  assert.equal(shared!.disposed, false, "the other preview keeps the watcher");
  assert.ok(shared!.changed.size > 0);
  assert.equal(otherPanel.disposed, false);
  otherPanel.dispose();
  assert.equal(shared!.disposed, true, "the watcher goes with the last preview");
  assert.deepEqual([shared!.changed.size, shared!.created.size, shared!.deleted.size], [0, 0, 0]);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-007#S7
// @tests_req SwRS-MDOKFSTUDIO-WORK-007#S8
// @tests_req SwRS-MDOKFSTUDIO-TRUST-001#S1
test("a document outside the workspace folder gets a new session on the same panel", async (t) => {
  const studio = start(t);
  const fileA = writeFile("# A\n");
  const sameFolder = writeFile("# C\n");
  const fileB = writeFile("# B\n", outsideRoot);
  const { panel } = await studio.openSide(fileA);
  const first = studio.manager.active!;
  first.lockedColumn = 2;
  await fake.controls.showDocument(sameFolder);
  fake.controls.events.changeActiveEditor.fire(fake.vscode.window.activeTextEditor);
  await studio.until(() => first.documentUri === Uri.file(sameFolder).toString(), "the switch inside the folder");
  assert.equal(studio.manager.active, first, "the same folder and trust state keep the session");
  assert.equal(first.disposed, false);
  await fake.controls.showDocument(fileB);
  fake.controls.events.changeActiveEditor.fire(fake.vscode.window.activeTextEditor);
  await studio.until(() => first.disposed, "the old session is disposed");
  const replacement = studio.manager.active!;
  assert.notEqual(replacement, first);
  assert.equal(replacement.documentUri, Uri.file(fileB).toString());
  assert.equal(replacement.followsActiveEditor, true);
  assert.equal(replacement.lockedColumn, 2, "the group lock is kept");
  assert.equal(replacement.restrictedReads, true, "outside every folder the session has restricted reads");
  await studio.renderDone(panel);
  assert.match(lastRendered(panel), /data-sphinx-preview-edit-toggle/u);
  assert.doesNotMatch(lastRendered(panel), /data-sphinx-preview-edit-toggle[^>]*aria-disabled/u,
    "a standalone file stays editable");
  assert.equal(replacement.workspaceRoot, outsideRoot, "the resource folder is the directory of the document");
  assert.equal(fake.controls.panels.filter((candidate) => candidate === panel).length, 1);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-025#S7
test("the recorded column of a locked preview follows its group", async (t) => {
  const studio = start(t);
  const { panel } = await studio.openSide(writeFile("# Locked\n"));
  const session = studio.manager.active!;
  session.lockedColumn = 3;
  panel.viewColumn = 2;
  fake.controls.events.changeTabGroups.fire(undefined);
  assert.equal(session.lockedColumn, 2, "a layout change records the current column");
  panel.viewColumn = 1;
  panel.onViewState.fire({});
  assert.equal(session.lockedColumn, 1, "a view-state change does too");
  session.lockedColumn = undefined;
  panel.viewColumn = 4;
  fake.controls.events.changeTabGroups.fire(undefined);
  assert.equal(session.lockedColumn, undefined, "a preview whose group was not locked records no column");
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-001#S1
// @tests_req SwRS-MDOKFSTUDIO-TRUST-001#S4
test("granting trust turns an open Restricted Mode preview into one with full reads", async (t) => {
  const untrusted = start(t, { trusted: false });
  const file = writeFile("# Restricted\n\n- [ ] task\n");
  const { panel } = await untrusted.openSide(file);
  const restricted = untrusted.manager.active!;
  assert.equal(restricted.restrictedReads, true);
  assert.deepEqual(restricted.sessionRoots, []);
  assert.deepEqual(restricted.navigationRoots, [path.dirname(file)]);
  assert.equal(restricted.workspaceRoot, path.dirname(file));
  const restrictedHtml = lastRendered(panel);
  assert.match(restrictedHtml, /data-sphinx-preview-edit-toggle/u);
  assert.doesNotMatch(restrictedHtml, /data-sphinx-preview-edit-toggle[^>]*aria-disabled/u,
    "Restricted Mode keeps the Edit button enabled: trust never makes a document read-only");
  const assignmentsBefore = panel.htmlAssignments.length;
  (fake.vscode.workspace as unknown as { isTrusted: boolean }).isTrusted = true;
  fake.controls.events.grantTrust.fire();
  await untrusted.advance(300);
  await arrived(untrusted, () => lastRendered(panel) !== restrictedHtml, "the page with full reads");
  const trusted = untrusted.manager.active!;
  assert.equal(untrusted.manager.sessions().size, 1, "the preview is not duplicated");
  assert.equal(trusted.panel, restricted.panel, "the same panel is kept: nothing is reopened");
  assert.equal(trusted.restrictedReads, false, "the preview has full reads after the grant");
  assert.equal(trusted.workspaceRoot, workspaceRoot);
  assert.ok(trusted.navigationRoots.includes(workspaceRoot));
  assert.ok(trusted.sessionRoots.includes(workspaceRoot));
  assert.notEqual(lastRendered(panel), restrictedHtml, "the page is rebuilt with the editing controls");
  const rendersAfter = panel.htmlAssignments.filter((html) => identityOfDocument(html) !== undefined).length;
  assert.ok(panel.htmlAssignments.length > assignmentsBefore);
  assert.equal(trusted.probe.renderedStages, 1, "the trusted session renders once");
  assert.ok(rendersAfter >= 2);
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-001#S4
test("granting trust flushes the open page editor before the preview is replaced", async (t) => {
  const studio = start(t, { trusted: false });
  const { panel } = await studio.openSide(writeFile("# Restricted\n\nTyping here.\n"));
  await studio.ready(panel);
  const restricted = studio.manager.active!;
  restricted.edits.lock.openPageEditor("e1");
  const flushes = watchFlush(restricted);
  (fake.vscode.workspace as unknown as { isTrusted: boolean }).isTrusted = true;
  fake.controls.events.grantTrust.fire();
  await studio.advance(300);
  await studio.until(() => restricted.disposed, "the replacement of the restricted preview");
  assert.deepEqual(flushes, [true], "the page editor is flushed once, while the old session is alive");
  assert.equal(studio.manager.active!.restrictedReads, false);
  assert.equal(studio.manager.active!.panel, restricted.panel);
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-003#S6
test("a preview with restricted reads that switches document asks its page to save first", async (t) => {
  const studio = start(t, { trusted: false });
  const first = writeFile("# First\n");
  const second = writeFile("# Second\n");
  const { panel } = await studio.openSide(first);
  await studio.ready(panel);
  const restricted = studio.manager.active!;
  assert.equal(restricted.restrictedReads, true);
  const flushes = watchFlush(restricted);
  await fake.controls.showDocument(second);
  fake.controls.events.changeActiveEditor.fire(fake.vscode.window.activeTextEditor);
  await studio.until(() => restricted.documentUri === Uri.file(second).toString(), "the switch of the restricted preview");
  assert.deepEqual(flushes, [true], "one flush request is posted before the switch, as for any preview");
  assert.equal(restricted.restrictedReads, true);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-023#S5
test("removing the folder of a preview flushes its open page editor before the preview is replaced", async (t) => {
  const studio = start(t);
  const setFolders = folderControl(t);
  const { panel } = await studio.openSide(writeFile("# Session\n\nTyping here.\n"));
  await studio.ready(panel);
  const writable = studio.manager.active!;
  writable.edits.lock.openPageEditor("e1");
  const flushes = watchFlush(writable);
  setFolders([]);
  await studio.advance(300);
  await studio.until(() => writable.disposed, "the replacement of the preview");
  assert.deepEqual(flushes, [true], "the page editor is flushed once, while the old session is alive");
  assert.equal(studio.manager.active!.restrictedReads, true);
  assert.equal(studio.manager.active!.panel, writable.panel);
});

test("granting trust keeps the active preview active when several previews are open", async (t) => {
  const studio = start(t, { trusted: false });
  const first = writeFile("# First\n");
  const second = writeFile("# Second\n");
  await studio.openSide(first);
  await openWith(studio, second);
  const activeId = studio.manager.active!.documentUri;
  assert.equal(activeId, Uri.file(second).toString());
  (fake.vscode.workspace as unknown as { isTrusted: boolean }).isTrusted = true;
  fake.controls.events.grantTrust.fire();
  await studio.advance(300);
  assert.equal(studio.manager.sessions().size, 2);
  assert.ok(sessionsOf(studio).every((session) => !session.restrictedReads));
  assert.equal(studio.manager.active!.documentUri, activeId, "the active preview is still the same one");
});

test("a preview created in a trusted workspace keeps its full reads when trust is granted again", async (t) => {
  const studio = start(t);
  await studio.openSide(writeFile("# Trusted\n"));
  const session = studio.manager.active!;
  assert.equal(session.restrictedReads, false);
  fake.controls.events.grantTrust.fire();
  await studio.advance(100);
  assert.equal(session.restrictedReads, false);
});

type FakeFolder = { uri: Uri; name: string; index: number };
const folderApi = fake.vscode.workspace as unknown as {
  workspaceFolders: FakeFolder[];
  getWorkspaceFolder: (uri: Uri) => FakeFolder | undefined;
};

/**
 * Returns a function that sets the folders of the fake workspace and fires the folder change, as
 * VS Code's `updateWorkspaceFolders` does (the Agents window mounts the folder of the active agent
 * session that way). The test's end restores the single workspace folder.
 */
function folderControl(t: TestContext): (roots: readonly string[]) => void {
  const original = { folders: folderApi.workspaceFolders, getWorkspaceFolder: folderApi.getWorkspaceFolder };
  t.after(() => {
    folderApi.workspaceFolders = original.folders;
    folderApi.getWorkspaceFolder = original.getWorkspaceFolder;
  });
  return (roots) => {
    const before = folderApi.workspaceFolders;
    const folders = roots.map((root, index) => before.find((folder) => folder.uri.fsPath === root)
      ?? original.folders.find((folder) => folder.uri.fsPath === root)
      ?? { uri: Uri.file(root), name: path.basename(root), index });
    folderApi.workspaceFolders = folders;
    folderApi.getWorkspaceFolder = (uri) => folders.find((folder) =>
      uri.fsPath === folder.uri.fsPath || uri.fsPath.startsWith(folder.uri.fsPath + path.sep));
    fake.controls.events.changeWorkspaceFolders.fire({
      added: folders.filter((folder) => !before.includes(folder)),
      removed: before.filter((folder) => !folders.includes(folder)),
    });
  };
}

// @tests_req SwRS-MDOKFSTUDIO-TRUST-001#S1
// @tests_req SwRS-MDOKFSTUDIO-TRUST-001#S4
test("adding a workspace folder gives the previews of its files full reads on the same panel", async (t) => {
  const studio = start(t);
  const setFolders = folderControl(t);
  const mounted = path.join(outsideRoot, `mounted-${process.pid}`);
  const inside = writeFile("# Mounted\n", mounted);
  const outside = writeFile("# Elsewhere\n", path.join(outsideRoot, `elsewhere-${process.pid}`));
  const { panel } = await studio.openSide(inside);
  const restrictedReads = studio.manager.active!;
  assert.equal(restrictedReads.restrictedReads, true, "no folder holds the file yet");
  const readingState = { documentId: Uri.file(inside).toString(), sourceFile: inside, sourceLine: 1, scrollTop: 40 };
  restrictedReads.state = readingState;
  await openWith(studio, outside);
  const other = studio.manager.active!;
  assert.equal(other.restrictedReads, true);
  setFolders([workspaceRoot, mounted]);
  await studio.advance(300);
  const promoted = sessionsOf(studio).find((session) => session.documentUri === Uri.file(inside).toString())!;
  assert.equal(studio.manager.sessions().size, 2, "the preview is not duplicated");
  assert.equal(restrictedReads.disposed, true);
  assert.equal(promoted.panel, restrictedReads.panel, "the same panel is kept: nothing is reopened");
  assert.equal(panel.disposed, false);
  assert.equal(promoted.restrictedReads, false, "the preview has full reads once its folder is added");
  assert.equal(promoted.workspaceRoot, mounted);
  assert.ok(promoted.sessionRoots.includes(mounted));
  assert.deepEqual(promoted.state, readingState, "the reading state is kept");
  assert.equal(other.disposed, false, "a preview of a file outside the added folder is left alone");
  assert.equal(other.restrictedReads, true);
  assert.equal(studio.manager.active, other, "the active preview stays the active one");
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-023#S5
test("removing the folder of a preview keeps its panel, with restricted reads, until the folder is added back", async (t) => {
  const studio = start(t);
  const setFolders = folderControl(t);
  const directory = path.join(workspaceRoot, `agent-session-${process.pid}`);
  const file = writeFile("# Session\n", directory);
  const { panel } = await studio.openSide(file);
  const writable = studio.manager.active!;
  assert.equal(writable.restrictedReads, false);
  const readingState = { documentId: Uri.file(file).toString(), sourceFile: file, sourceLine: 1, scrollTop: 40 };
  writable.state = readingState;
  assert.deepEqual(writable.dependencyWatch.folders, [directory], "the preview watches the folder of its file");
  const fullReadsHtml = lastRendered(panel);

  setFolders([]);
  await studio.advance(300);
  await studio.until(() => lastRendered(panel) !== fullReadsHtml, "the page with restricted reads");
  assert.equal(panel.disposed, false, "the tab stays open");
  assert.equal(writable.disposed, true, "the session of the removed folder is disposed");
  assert.deepEqual(writable.dependencyWatch.folders, [], "with its watches of the folders");
  const restrictedReads = studio.manager.active!;
  assert.equal(studio.manager.sessions().size, 1);
  assert.equal(restrictedReads.panel, writable.panel, "the same panel shows the file");
  assert.equal(restrictedReads.restrictedReads, true);
  assert.equal(restrictedReads.workspaceRoot, directory, "the resource folder is the directory of the document");
  assert.deepEqual(restrictedReads.sessionRoots, []);
  assert.deepEqual(restrictedReads.state, readingState, "the reading state is kept");

  setFolders([workspaceRoot]);
  await studio.advance(300);
  const again = studio.manager.active!;
  assert.equal(restrictedReads.disposed, true);
  assert.equal(again.panel, writable.panel);
  assert.equal(again.restrictedReads, false, "the preview has full reads again once the folder is back");
  assert.equal(again.workspaceRoot, workspaceRoot);
  assert.equal(panel.disposed, false);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-022#S4
test("a restored side preview owns the group lock the workbench restored", async (t) => {
  const studio = start(t);
  const first = writeFile("# First\n");
  const second = writeFile("# Second\n");
  const olderPanel = newPanel(DEFAULT_PANEL_TYPE, 2);
  await restore(studio, olderPanel, restoredState(first));
  const [older] = sessionsOf(studio);
  assert.equal(older!.followsActiveEditor, true);
  assert.equal(older!.lockedColumn, 2, "the panel's group is recorded");
  const newerPanel = newPanel(DEFAULT_PANEL_TYPE, 3);
  await restore(studio, newerPanel, restoredState(second));
  const newer = studio.manager.active!;
  assert.equal(newer.lockedColumn, 3);
  assert.equal(older!.followsActiveEditor, false, "the older panel became a fixed preview");
  assert.equal(older!.lockedColumn, 2, "it keeps the group it recorded");
});

test("only the newest following preview switches with the active editor", async (t) => {
  const studio = start(t);
  const fileA = writeFile("# A\n");
  const fileX = writeFile("# X\n");
  const fileB = writeFile("# B\n");
  await studio.openSide(fileA);
  const side = studio.manager.active!;
  await openWith(studio, fileX);
  const fixed = studio.manager.active!;
  assert.equal(fixed.followsActiveEditor, false);
  await fake.controls.showDocument(fileB);
  fake.controls.events.changeActiveEditor.fire(fake.vscode.window.activeTextEditor);
  await studio.until(() => side.documentUri === Uri.file(fileB).toString(), "the side preview switches");
  await studio.advance(200);
  assert.equal(fixed.documentUri, Uri.file(fileX).toString(), "the Open With tab does not switch");
});

test("of two restored panels only the newer one switches with the active editor", async (t) => {
  const studio = start(t);
  const first = writeFile("# First\n");
  const second = writeFile("# Second\n");
  const target = writeFile("# Target\n");
  await restore(studio, newPanel(DEFAULT_PANEL_TYPE, 2), restoredState(first));
  await restore(studio, newPanel(DEFAULT_PANEL_TYPE, 3), restoredState(second));
  const [older, newer] = sessionsOf(studio);
  assert.deepEqual([older!.followsActiveEditor, newer!.followsActiveEditor], [false, true]);
  await fake.controls.showDocument(target);
  fake.controls.events.changeActiveEditor.fire(fake.vscode.window.activeTextEditor);
  await studio.until(() => newer!.documentUri === Uri.file(target).toString(), "the newer panel switches");
  assert.equal(older!.documentUri, Uri.file(first).toString());
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-005#S5
test("the Open With editor explains that it needs a Markdown file", async (t) => {
  const studio = start(t);
  const untitled = new FakeTextDocument(new Uri("untitled", "Untitled-1"), "# Untitled\n");
  const panel = newPanel(EDITOR_TYPE);
  await captured.provider!.resolveCustomTextEditor(untitled, panel);
  assert.match(lastHtml(panel), /Preview source missing/u);
  assert.match(lastHtml(panel), /Markdown OKF-Schema Studio requires a Markdown file\./u);
  assert.equal(studio.manager.sessions().size, 0, "no session is created");
  const text = writeFile("not markdown\n", workspaceRoot, `notes-${process.pid}.txt`);
  const textPanel = newPanel(EDITOR_TYPE);
  await captured.provider!.resolveCustomTextEditor(await fake.vscode.workspace.openTextDocument(Uri.file(text)), textPanel);
  assert.match(lastHtml(textPanel), /requires a Markdown file/u);
  const filePanel = await openWith(studio, writeFile("# Fine\n"));
  assert.doesNotMatch(lastHtml(filePanel), /requires a Markdown file/u);
  assert.equal(studio.manager.sessions().size, 1);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-005#S6
test("a failure while opening the Open With editor shows its message on the page", async (t) => {
  const studio = start(t);
  const document = await fake.controls.showDocument(writeFile("# Failing\n"));
  const workspaceApi = fake.vscode.workspace as unknown as { createFileSystemWatcher: (...args: unknown[]) => unknown };
  const original = workspaceApi.createFileSystemWatcher;
  workspaceApi.createFileSystemWatcher = () => {
    throw new Error("the watcher could not be created");
  };
  const panel = newPanel(EDITOR_TYPE);
  try {
    await captured.provider!.resolveCustomTextEditor(document, panel);
  } finally {
    workspaceApi.createFileSystemWatcher = original;
  }
  assert.match(lastHtml(panel), /Preview unavailable/u);
  assert.match(lastHtml(panel), /the watcher could not be created/u);
  setRenderOverrideForTests(() => Promise.reject(new Error("first render failed")));
  const second = newPanel(EDITOR_TYPE);
  await captured.provider!.resolveCustomTextEditor(document, second);
  await studio.advance(300);
  await studio.until(() => /first render failed/u.test(lastHtml(second)), "the error page of the first render");
  assert.equal(studio.manager.active!.status, "error");
  assert.match(lastHtml(second), /first render failed/u);
});

test("a saved state with an invalid source URI shows an explanation", async (t) => {
  const studio = start(t);
  const staticUri = Uri as unknown as { parse: (value: string) => Uri };
  const original = staticUri.parse;
  staticUri.parse = () => {
    throw new Error("not a URI");
  };
  const panel = newPanel(DEFAULT_PANEL_TYPE);
  try {
    await restore(studio, panel, { documentId: "::broken::", sourceFile: "/x/broken.md" });
  } finally {
    staticUri.parse = original;
  }
  assert.match(lastHtml(panel), /Preview source missing/u);
  assert.match(lastHtml(panel), /The previous preview source URI is invalid\./u);
  assert.equal(studio.manager.sessions().size, 0);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-022#S3
test("a saved source that is not a Markdown file shows an explanation", async (t) => {
  const studio = start(t);
  const other = newPanel(DEFAULT_PANEL_TYPE);
  await restore(studio, other, restoredState(path.join(workspaceRoot, "notes.txt")));
  assert.match(lastHtml(other), /Preview source missing/u);
  assert.match(lastHtml(other), /The previous preview source is not a Markdown file\./u);
  const untitled = newPanel(DEFAULT_PANEL_TYPE);
  await restore(studio, untitled, { documentId: "untitled:Untitled-1", sourceFile: "Untitled-1" });
  assert.match(lastHtml(untitled), /The previous preview source is not a Markdown file\./u);
  for (const state of [undefined, { documentId: "", sourceFile: path.join(workspaceRoot, "a.md") }]) {
    const unknown = newPanel(DEFAULT_PANEL_TYPE);
    await restore(studio, unknown, state);
    assert.match(lastHtml(unknown), /Preview source missing/u);
    assert.match(lastHtml(unknown), /The previous preview identity could not be restored safely\./u);
  }
  assert.equal(studio.manager.sessions().size, 0, "no session is created");
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-018#S7
test("the host tells each preview whether a text editor shows its file whenever the visible editors change", async (t) => {
  const studio = start(t);
  const file = writeFile("# Paired\n");
  const { panel } = await studio.openSide(file);
  await studio.advance(100);
  const pairing = (from: number): Array<Record<string, unknown>> =>
    panel.posted.slice(from).filter((message) => message.type === "previewPairing");
  const windowApi = fake.vscode.window as unknown as { visibleTextEditors: unknown[] };
  const editors = windowApi.visibleTextEditors;
  windowApi.visibleTextEditors = [];
  let from = panel.posted.length;
  fake.controls.events.changeVisibleEditors.fire(undefined);
  assert.deepEqual(pairing(from).map((message) => message.pairedTextEditor), [false], "editor closed");
  windowApi.visibleTextEditors = editors;
  from = panel.posted.length;
  fake.controls.events.changeVisibleEditors.fire(undefined);
  assert.deepEqual(pairing(from).map((message) => message.pairedTextEditor), [true], "editor opened");
  assert.ok(identityOfDocument(lastHtml(panel)), "the page document carries its identity");
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-007#S9
test("a hidden preview that becomes visible catches up with the editor", async (t) => {
  const studio = start(t);
  const { panel } = await studio.openSide(writeFile("# Hidden\n"));
  await studio.advance(100);
  const session = studio.manager.active!;
  const scrolls = (from: number): number => panel.posted.slice(from).filter((message) => message.type === "sourceScroll").length;
  const calls = session.probe.restoreCalls;
  panel.visible = false;
  panel.onViewState.fire({});
  assert.equal(session.probe.restoreCalls, calls, "hiding catches up with nothing");
  const from = panel.posted.length;
  panel.visible = true;
  panel.onViewState.fire({});
  assert.equal(session.probe.restoreCalls, calls + 1, "hidden to visible catches up");
  assert.ok(scrolls(from) > 0, "the editor's first visible line is sent to the page");
  const afterFocus = panel.posted.length;
  panel.onViewState.fire({});
  assert.equal(session.probe.restoreCalls, calls + 1, "a focus change catches up with nothing");
  assert.equal(scrolls(afterFocus), 0);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-023#S4
test("closing a preview clears the Problems entries that no preview shows", async (t) => {
  const studio = start(t);
  const file = writeFile("# Problems\n");
  const { panel } = await studio.openSide(file);
  const withPanel = await openWith(studio, file);
  const id = Uri.file(file).toString();
  const sink = (studio.manager.diagnostics as unknown as {
    sink: { set(id: string, entries: unknown[]): void; has(id: string): boolean };
  }).sink;
  const entry = {
    range: { start: { line: 0, character: 0 }, end: { line: 0, character: 1 } },
    message: "warning", severity: "warning", source: "Studio", code: "myst-extension",
  };
  sink.set(id, [entry]);
  assert.equal(sink.has(id), true);
  panel.dispose();
  assert.equal(sink.has(id), true, "another live preview still shows the document");
  withPanel.dispose();
  assert.equal(sink.has(id), false, "the last preview closed");

  const other = writeFile("# Next\n");
  const { document } = await studio.openSide(file);
  sink.set(id, [entry]);
  await fake.controls.showDocument(other);
  fake.controls.events.changeActiveEditor.fire(fake.vscode.window.activeTextEditor);
  await studio.until(() => studio.manager.active!.documentUri === Uri.file(other).toString(), "the switch away");
  assert.equal(sink.has(id), false, "the only preview switched to another document");
  sink.set(id, [entry]);
  fake.controls.events.closeTextDocument.fire(document);
  assert.equal(sink.has(id), false, "the document was closed");
});

test("pending renders say Waiting for the latest edit. then Rendering the active buffer.", async (t) => {
  const studio = start(t);
  const { panel, document } = await studio.openSide(writeFile("# Pending\n\nText.\n"));
  await studio.advance(100);
  await studio.ready(panel);
  const session = studio.manager.active!;
  fake.controls.changeDocument(document, "# Pending\n\nText changed.\n");
  assert.equal(session.overlay.message, "Waiting for the latest edit.");
  t.mock.timers.tick(40);
  assert.equal(session.overlay.message, "Rendering the active buffer.");
});

test("a notice that falls due while the page is loading is posted when the page is ready", async (t) => {
  const studio = start(t);
  const { panel, document } = await studio.openSide(writeFile("# Loading\n\nText.\n"));
  await studio.advance(100);
  const overlays = (from: number): Array<Record<string, unknown>> =>
    panel.posted.slice(from).filter((message) => message.type === "previewPendingOverlay" && message.visible === true);
  const session = studio.manager.active!;
  // The page has not reported ready for this render yet; a slow render over it falls due at 1.5 s.
  const identity = identityOfDocument(lastRendered(panel))!;
  fake.controls.changeDocument(document, "# Loading\n\nText changed.\n");
  t.mock.timers.tick(1_500);
  assert.equal(session.overlay.due, true, "the notice is due but cannot be shown yet");
  const from = panel.posted.length;
  panel.fromPage.fire({
    type: "previewReady", ...identity, sourceLine: 1, scrollTop: 0, descriptionsCollapsed: false, blockEditOpen: false,
  });
  assert.equal(overlays(from).length, 1, "the page reports ready: the notice is posted then");
});

test("a notice whose render ended before the page is ready is not posted", async (t) => {
  const studio = start(t);
  const second = await studio.openSide(writeFile("# Ended\n\nText.\n"));
  await studio.advance(100);
  const other = studio.manager.active!;
  const secondIdentity = identityOfDocument(lastRendered(second.panel))!;
  fake.controls.changeDocument(second.document, "# Ended\n\nText changed.\n");
  t.mock.timers.tick(1_500);
  assert.equal(other.overlay.due, true);
  await studio.advance(500);
  await studio.until(() => !other.overlay.due, "the end of the slow render");
  assert.equal(other.overlay.due, false, "the render ended meanwhile");
  const secondFrom = second.panel.posted.length;
  second.panel.fromPage.fire({
    type: "previewReady", ...secondIdentity, sourceLine: 1, scrollTop: 0, descriptionsCollapsed: false, blockEditOpen: false,
  });
  await studio.settle();
  assert.equal(second.panel.posted.slice(secondFrom).filter((message) => message.type === "previewPendingOverlay").length, 0);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-011#S3
test("file events below build and tool folders do not trigger a render (only the segments below the root count)", async (t) => {
  const studio = start(t);
  await studio.openSide(writeFile("# Ignore\n"));
  const session = studio.manager.active!;
  const checked: string[] = [];
  (session.queue as unknown as { dependsOn: (filePath: string) => boolean }).dependsOn = (filePath) => {
    checked.push(filePath);
    return false;
  };
  const at = (...segments: string[]): string => path.join(path.sep, "project", ...segments, "x.md");
  const ignored = [".git", ".venv", ".vscode-test", "_build", "dist", "htmlcov", "node_modules", "out", "output", "public", "tmp"];
  for (const segment of ignored) studio.manager.events.refreshReferencedPath(session, at(segment));
  assert.deepEqual(checked, [], "every ignored segment is skipped");
  studio.manager.events.refreshReferencedPath(session, at("docs"));
  assert.deepEqual(checked, [at("docs")], "an ordinary folder is examined");
  const root = path.join(path.sep, "home", "me", "tmp", "book");
  (session as unknown as { workspaceRoot: string }).workspaceRoot = root;
  const underTmp = path.join(root, "include.md");
  studio.manager.events.refreshReferencedPath(session, underTmp);
  assert.deepEqual(checked, [at("docs"), underTmp], "a workspace stored below a tmp folder still refreshes");
  const below = path.join(root, "out", "include.md");
  studio.manager.events.refreshReferencedPath(session, below);
  assert.deepEqual(checked, [at("docs"), underTmp], "a tmp-like folder below the root is still ignored");
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-011#S3
test("a file event below a folder whose name starts with two dots is read from the root, not as a whole path", async (t) => {
  const studio = start(t);
  await studio.openSide(writeFile("# Two dots\n"));
  const session = studio.manager.active!;
  const checked: string[] = [];
  (session.queue as unknown as { dependsOn: (filePath: string) => boolean }).dependsOn = (filePath) => {
    checked.push(filePath);
    return false;
  };
  const root = path.join(path.sep, "home", "me", "tmp", "book");
  (session as unknown as { workspaceRoot: string }).workspaceRoot = root;
  const include = path.join(root, "..drafts", "include.md");
  studio.manager.events.refreshReferencedPath(session, include);
  assert.deepEqual(checked, [include], "a two-dot folder below the root is examined");
  studio.manager.events.refreshReferencedPath(session, path.join(root, "..drafts", "out", "include.md"));
  studio.manager.events.refreshReferencedPath(session, path.join(path.sep, "home", "me", "tmp", "other", "include.md"));
  assert.deepEqual(checked, [include], "a build folder below the root, or a tmp folder in a path outside it, is ignored");
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-023#S6
test("deactivating the extension disposes the sessions and leaves the panels to VS Code", async (t) => {
  const studio = start(t);
  const file = writeFile("# Stop\n");
  const { panel } = await studio.openSide(file);
  const withPanel = await openWith(studio, file);
  const sessions = sessionsOf(studio);
  assert.equal(sessions.length, 2);
  const watcher = studio.dependencyWatcherOf(workspaceRoot);
  studio.activation.stop();
  assert.equal(watcher.disposed, true, "the folder watcher is disposed");
  assert.ok(sessions.every((session) => session.disposed));
  assert.equal(studio.manager.sessions().size, 0);
  assert.equal(panel.disposed, false, "the panels stay");
  assert.equal(withPanel.disposed, false);
  assert.doesNotThrow(() => studio.manager.disposeSession(sessions[0]!, false), "disposing twice does nothing");
});

// @tests_req SwRS-MDOKFSTUDIO-FM-005#S3
test("the Description column choice of a document is stored for the workspace and read at creation", async (t) => {
  const studio = start(t);
  const stored = writeFile("# Stored\n");
  const saved = writeFile("# Saved\n");
  studio.manager.choices.recordCollapsedDescriptions(Uri.file(stored).toString(), true);
  studio.manager.choices.recordCollapsedDescriptions(Uri.file(saved).toString(), true);
  assert.equal(studio.manager.choices.collapsedDescriptionsOf(Uri.file(stored).toString()), true);
  assert.equal(studio.manager.choices.collapsedDescriptionsOf(Uri.file("/not/stored.md").toString()), undefined);
  await studio.openSide(stored);
  assert.equal(studio.manager.active!.state?.descriptionsCollapsed, true, "a new preview starts collapsed");
  const panel = newPanel(DEFAULT_PANEL_TYPE, 3);
  await restore(studio, panel, { ...restoredState(saved), descriptionsCollapsed: false });
  assert.equal(studio.manager.active!.state?.descriptionsCollapsed, false, "the saved panel state wins");
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-060#S1
test("switching back to a document brings back its remembered state", async (t) => {
  const studio = start(t);
  const fileA = writeFile("# A\n\nFirst.\n");
  const fileB = writeFile("# B\n\nSecond.\n");
  const idA = Uri.file(fileA).toString();
  const { panel } = await studio.openSide(fileA);
  await studio.advance(100);
  const session = studio.manager.active!;
  await studio.ready(panel, undefined, { sourceLine: 80, scrollTop: 900, focusedBlockId: "block-3", openDisclosures: [1] });
  assert.equal(session.state?.focusedBlockId, "block-3");
  await fake.controls.showDocument(fileB);
  fake.controls.events.changeActiveEditor.fire(fake.vscode.window.activeTextEditor);
  await studio.advance(2_000);
  await studio.until(() => session.documentUri === Uri.file(fileB).toString(), "the switch to B");
  assert.equal(session.documentUri, Uri.file(fileB).toString());
  assert.equal(session.states.get(idA)?.focusedBlockId, "block-3", "the state of A was remembered");
  await fake.controls.showDocument(fileA);
  fake.controls.events.changeActiveEditor.fire(fake.vscode.window.activeTextEditor);
  await studio.advance(2_000);
  await studio.until(() => session.documentUri === idA, "the switch back to A");
  assert.equal(session.documentUri, idA);
  assert.equal(session.state?.focusedBlockId, "block-3", "the focused block of A is back");
  assert.deepEqual(session.state?.openDisclosures, [1], "the open sections of A are back");
  assert.equal(session.state?.sourceLine, 80, "the scroll line of A is back");
});

/** The carried display choices of the boot context of the last page the panel loaded. */
function carriedOf(panel: FakeWebviewPanel): { descriptionsCollapsed?: boolean; frontmatterCollapsed?: boolean } | undefined {
  const match = /<script[^>]*data-sphinx-preview-runtime-context[^>]*>([^<]*)<\/script>/u.exec(lastRendered(panel));
  return (JSON.parse(match![1]!) as { carriedView?: { descriptionsCollapsed?: boolean; frontmatterCollapsed?: boolean } }).carriedView;
}

/** The page of the panel reports its state, as a press of a toggle does when `viewToggle` is given. */
async function reportView(studio: Studio, panel: FakeWebviewPanel, fields: Record<string, unknown>): Promise<void> {
  const identity = identityOfDocument(lastRendered(panel))!;
  panel.fromPage.fire({ type: "previewState", ...identity, sourceLine: 1, scrollTop: 0, ...fields });
  await studio.advance(10);
}

/** Moves the active editor to `file`; the side preview follows it and renders. */
async function followTo(studio: Studio, panel: FakeWebviewPanel, file: string): Promise<void> {
  const before = lastRendered(panel);
  await fake.controls.showDocument(file);
  fake.controls.events.changeActiveEditor.fire(fake.vscode.window.activeTextEditor);
  await studio.advance(2_000);
  await studio.until(() => lastRendered(panel) !== before, "the page of the next document");
}

// @tests_req SwRS-MDOKFSTUDIO-FM-021#S1
// @tests_req SwRS-MDOKFSTUDIO-FM-005#S4
test("the Description column state holds across documents in both directions and never becomes the stored choice of the arrival document", async (t) => {
  const studio = start(t);
  const fileA = writeFile("# A\n\nFirst.\n");
  const fileB = writeFile("# B\n\nSecond.\n");
  const idA = Uri.file(fileA).toString();
  const idB = Uri.file(fileB).toString();
  const { panel } = await studio.openSide(fileA);
  await studio.advance(100);
  assert.equal(carriedOf(panel), undefined, "a new panel starts with nothing carried");
  await studio.ready(panel, undefined, { descriptionsCollapsed: false });
  await followTo(studio, panel, fileB);
  assert.deepEqual(carriedOf(panel), { descriptionsCollapsed: false });
  await studio.ready(panel, undefined, { descriptionsCollapsed: false });
  await reportView(studio, panel, { descriptionsCollapsed: true, viewToggle: "descriptions" });
  assert.equal(studio.manager.choices.collapsedDescriptionsOf(idB), true, "a press is stored");
  await followTo(studio, panel, fileA);
  assert.equal(carriedOf(panel)?.descriptionsCollapsed, true,
    "A comes back collapsed although its own panel state said shown");
  assert.equal(studio.manager.choices.collapsedDescriptionsOf(idA), undefined, "arriving stores nothing for A");
  await studio.ready(panel, undefined, { descriptionsCollapsed: true });
  assert.equal(studio.manager.choices.collapsedDescriptionsOf(idA), undefined, "a report without a press stores nothing");
  await reportView(studio, panel, { descriptionsCollapsed: false, viewToggle: "descriptions" });
  assert.equal(studio.manager.choices.collapsedDescriptionsOf(idA), false, "a press on A is stored for A");
  await followTo(studio, panel, fileB);
  assert.equal(carriedOf(panel)?.descriptionsCollapsed, false, "B follows A: shown");
  assert.equal(studio.manager.choices.collapsedDescriptionsOf(idB), true, "the stored choice of B is unchanged");
  await followTo(studio, panel, fileA);
  assert.equal(carriedOf(panel)?.descriptionsCollapsed, false);
});

// @tests_req SwRS-MDOKFSTUDIO-FM-021#S3
// @tests_req SwRS-MDOKFSTUDIO-FM-005#S4
test("a narrow page that reports its width default stores no Description choice", async (t) => {
  const studio = start(t);
  const file = writeFile("# Narrow\n\nText.\n");
  const { panel } = await studio.openSide(file);
  await studio.advance(100);
  await studio.ready(panel, undefined, { descriptionsCollapsed: true });
  await studio.ready(panel, undefined, { descriptionsCollapsed: true, viewToggle: "other" });
  assert.equal(studio.manager.choices.collapsedDescriptionsOf(Uri.file(file).toString()), undefined);
  assert.deepEqual(carriedOf(panel) ?? {}, {}, "the carried state is for the next page: this one was loaded before");
});

// @tests_req SwRS-MDOKFSTUDIO-FM-021#S2
// @tests_req SwRS-MDOKFSTUDIO-FM-019#S3
test("the frontmatter state holds across documents in both directions, apart from the Description column", async (t) => {
  const studio = start(t);
  const fileA = writeFile("# A\n\nFirst.\n");
  const fileB = writeFile("# B\n\nSecond.\n");
  const { panel } = await studio.openSide(fileA);
  await studio.advance(100);
  await studio.ready(panel, undefined, { descriptionsCollapsed: false, frontmatterCollapsed: false });
  await reportView(studio, panel, { descriptionsCollapsed: false, frontmatterCollapsed: true, viewToggle: "frontmatter" });
  await followTo(studio, panel, fileB);
  assert.deepEqual(carriedOf(panel), { descriptionsCollapsed: false, frontmatterCollapsed: true });
  await reportView(studio, panel, { descriptionsCollapsed: true, frontmatterCollapsed: true, viewToggle: "descriptions" });
  await followTo(studio, panel, fileA);
  assert.deepEqual(carriedOf(panel), { descriptionsCollapsed: true, frontmatterCollapsed: true });
  await reportView(studio, panel, { descriptionsCollapsed: true, frontmatterCollapsed: false, viewToggle: "frontmatter" });
  await followTo(studio, panel, fileB);
  assert.deepEqual(carriedOf(panel), { descriptionsCollapsed: true, frontmatterCollapsed: false },
    "one control changed, the other kept");
  await reportView(studio, panel, { frontmatterCollapsed: "yes", descriptionsCollapsed: 3, viewToggle: "frontmatter" });
  await followTo(studio, panel, fileA);
  assert.deepEqual(carriedOf(panel), { descriptionsCollapsed: true, frontmatterCollapsed: false },
    "a field of the wrong type is ignored");
});

// @tests_req SwRS-MDOKFSTUDIO-FM-021#S3
test("a document without frontmatter in between, a reload of the page and an automatic expansion keep the carried state", async (t) => {
  const studio = start(t);
  const fileA = writeFile("---\ntitle: A\n---\n\nFirst.\n");
  const plain = writeFile("# Plain\n\nNo frontmatter.\n");
  const fileC = writeFile("---\ntitle: C\n---\n\nThird.\n");
  const { panel } = await studio.openSide(fileA);
  await studio.advance(100);
  await studio.ready(panel, undefined, { descriptionsCollapsed: true, frontmatterCollapsed: true });
  await followTo(studio, panel, plain);
  // The page of a document without a table reports the values it booted with, unchanged.
  await studio.ready(panel, undefined, carriedOf(panel) ?? {});
  await followTo(studio, panel, fileC);
  assert.deepEqual(carriedOf(panel), { descriptionsCollapsed: true, frontmatterCollapsed: true });
  await reportView(studio, panel, { descriptionsCollapsed: true, frontmatterCollapsed: false });
  const before = lastRendered(panel);
  await runAndSettle(studio, REFRESH_COMMAND_ID);
  await studio.until(() => lastRendered(panel) !== before || carriedOf(panel)?.frontmatterCollapsed === false, "the reloaded page");
  assert.deepEqual(carriedOf(panel), { descriptionsCollapsed: true, frontmatterCollapsed: false },
    "an expansion the page reported is the state carried");
});

// @tests_req SwRS-MDOKFSTUDIO-FM-021#S3
test("a session replaced in the same panel keeps the carried state; a new panel starts with nothing", async (t) => {
  const studio = start(t);
  const fileA = writeFile("# A\n\nFirst.\n");
  const fileB = writeFile("# B\n\nSecond.\n", outsideRoot);
  const { panel } = await studio.openSide(fileA);
  const first = studio.manager.active!;
  await studio.advance(100);
  await studio.ready(panel, undefined, { descriptionsCollapsed: true, frontmatterCollapsed: true });
  await followTo(studio, panel, fileB);
  assert.equal(first.disposed, true, "the session was replaced");
  assert.deepEqual(carriedOf(panel), { descriptionsCollapsed: true, frontmatterCollapsed: true });
  const stored = writeFile("# Stored\n");
  studio.manager.choices.recordCollapsedDescriptions(Uri.file(stored).toString(), false);
  const otherPanel = await openWith(studio, stored);
  assert.notEqual(otherPanel, panel);
  assert.equal(carriedOf(otherPanel), undefined, "another panel carries nothing");
  assert.equal(studio.manager.active!.state?.descriptionsCollapsed, false, "it reads the stored choice");
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-009#S1
test("a change of a file renders only the previews that show it, each on its own schedule", async (t) => {
  const studio = start(t);
  const fileA = writeFile("# Page A\n\nText of A.\n");
  const fileB = writeFile("# Page B\n\nText of B.\n");
  const { document, panel } = await studio.openSide(fileA);
  const side = studio.manager.active!;
  const withPanel = await openWith(studio, fileB);
  const fixed = studio.manager.active!;
  await studio.advance(200);
  assert.notEqual(side, fixed, "each preview has its own session");
  const [sideBefore, fixedBefore] = [side.probe.renderedStages, fixed.probe.renderedStages];
  const fixedHtml = withPanel.htmlAssignments.length;
  fake.controls.changeDocument(document, "# Page A\n\nText of A changed.\n");
  assert.equal(fixed.overlay.message, "", "the queue of the other preview shows no state");
  await studio.advance(300);
  await arrived(studio, () => /Text of A changed\./u.test(lastRendered(panel)), "the page with the changed text");
  assert.ok(side.probe.renderedStages > sideBefore, "the preview of the changed file renders again");
  assert.match(lastRendered(panel), /Text of A changed\./u);
  assert.equal(fixed.probe.renderedStages, fixedBefore, "the preview of another file does not render");
  assert.equal(withPanel.htmlAssignments.length, fixedHtml);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-009#S2
test("two previews of one document both render the new text", async (t) => {
  const studio = start(t);
  const file = writeFile("# Twice\n\nOld text.\n");
  const { document, panel } = await studio.openSide(file);
  const side = studio.manager.active!;
  const withPanel = await openWith(studio, file);
  const fixed = studio.manager.active!;
  await studio.advance(200);
  const [sideBefore, fixedBefore] = [side.probe.renderedStages, fixed.probe.renderedStages];
  fake.controls.changeDocument(document, "# Twice\n\nNew text.\n");
  await studio.advance(300);
  await arrived(studio, () => [panel, withPanel].every((each) => /New text\./u.test(lastRendered(each))), "the new text on both pages");
  assert.ok(side.probe.renderedStages > sideBefore);
  assert.ok(fixed.probe.renderedStages > fixedBefore);
  assert.match(lastRendered(panel), /New text\./u);
  assert.match(lastRendered(withPanel), /New text\./u);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-006#S1
// @tests_req SwRS-MDOKFSTUDIO-WORK-006#S3
// @tests_req SwRS-MDOKFSTUDIO-WORK-007#S4
// @tests_req SwRS-MDOKFSTUDIO-WORK-007#S5
test("switching the active file retitles the side preview and shows the following message until the render ends", async (t) => {
  const studio = start(t);
  const fileA = writeFile("# A\n", workspaceRoot, `title-a-${process.pid}.md`);
  const fileB = writeFile("# B\n", workspaceRoot, `title-b-${process.pid}.md`);
  const { panel } = await studio.openSide(fileA);
  assert.equal(panel.title, `Studio · title-a-${process.pid}.md`);
  const assignments = panel.htmlAssignments.length;
  await fake.controls.showDocument(fileB);
  fake.controls.events.changeActiveEditor.fire(fake.vscode.window.activeTextEditor);
  await studio.until(() => studio.manager.active!.documentUri === Uri.file(fileB).toString(), "the switch to B");
  assert.equal(panel.title, `Studio · title-b-${process.pid}.md`, "the title follows the switch");
  assert.ok(
    panel.htmlAssignments.slice(assignments).some((html) => /Following the active Markdown editor\./u.test(html)),
    "the pending page names the reason",
  );
  await studio.advance(300);
  await arrived(studio, () => /<h1[^>]*>B<\/h1>/u.test(lastRendered(panel)), "the page of B");
  assert.match(lastRendered(panel), /<h1[^>]*>B<\/h1>/u);
  assert.doesNotMatch(lastHtml(panel), /Following the active Markdown editor\./u, "the pending message ends with the render");
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-005#S2
test("an Open With tab is titled with the bare file name", async (t) => {
  const studio = start(t);
  const file = writeFile("# Fixed\n", workspaceRoot, `fixed-${process.pid}.md`);
  const panel = await openWith(studio, file);
  assert.equal(panel.title, `fixed-${process.pid}.md`);
  const session = studio.manager.active!;
  await fake.controls.showDocument(writeFile("# Another\n"));
  fake.controls.events.changeActiveEditor.fire(fake.vscode.window.activeTextEditor);
  await studio.advance(300);
  assert.equal(session.documentUri, Uri.file(file).toString(), "the tab keeps showing its own file");
  assert.equal(panel.title, `fixed-${process.pid}.md`);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-010#S2
test("a change event of a file that is gone shows Preview source missing instead of rendering", async (t) => {
  const studio = start(t);
  const file = writeFile("# Gone soon\n\nText.\n");
  const { document, panel } = await studio.openSide(file);
  await studio.advance(100);
  fs.rmSync(file);
  fake.controls.changeDocument(document, "# Gone soon\n\nEdited.\n");
  await studio.advance(300);
  await arrived(studio, () => /Preview source missing/u.test(lastHtml(panel)), "the page of the gone source");
  assert.match(lastHtml(panel), /Preview source missing/u);
  assert.doesNotMatch(lastHtml(panel), /Edited\./u, "the edit is not rendered");
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S6
test("E3: a patched render parses its page once, the plan none, with and without math and after a frontmatter edit", async (t) => {
  const studio = start(t);
  const patches = (panel: { posted: Record<string, unknown>[] }): number => panel.posted.filter((message) => message.type === "previewContentPatch").length;
  const { document, panel } = await studio.openSide(writeFile("---\ntitle: One\n---\n\n# Parse\n\nBefore.\n"));
  await studio.advance(100);
  await studio.ready(panel);
  const session = studio.manager.active!;
  const described = (): boolean => trueDescription(pageText(session.webview), session.webview.description) !== undefined;
  const delivered = (): number => panel.htmlAssignments.length + patches(panel);
  /** Changes the document and waits for the patch or the page that its render gives. */
  const render = async (text: string): Promise<void> => {
    const before = delivered();
    fake.controls.changeDocument(document, text);
    await studio.advance(300);
    await arrived(studio, () => delivered() > before, "the render of the change");
  };
  assert.ok(described(), "the record of the first render is described");

  let parsed = parsedPageCount();
  let posted = patches(panel);
  await render("---\ntitle: One\n---\n\n# Parse\n\nMiddle.\n");
  assert.equal(patches(panel), posted + 1, "the render is a patch");
  assert.equal(parsedPageCount() - parsed, 1, "one parse for the render, none for the plan");
  assert.ok(described(), "the record stays described after a patch");

  await studio.ready(panel);
  parsed = parsedPageCount();
  posted = patches(panel);
  await render("---\ntitle: One\n---\n\n# Parse\n\nMath $x^2$ here.\n");
  assert.equal(patches(panel), posted, "a first formula changes the shell: the page is loaded, not patched");
  assert.equal(parsedPageCount() - parsed, 1, "one parse for the render, the plan finds the shell changed from the keys");
  assert.ok(described(), "the record of a page with math is described");

  await studio.ready(panel);
  parsed = parsedPageCount();
  posted = patches(panel);
  await render("---\ntitle: One\n---\n\n# Parse\n\nMath $x^2$ there, same formula.\n");
  assert.equal(patches(panel), posted + 1, "with the same formula on both pages the render is a patch");
  assert.equal(parsedPageCount() - parsed, 1, "with math, one parse for the render and none for the plan");
  assert.ok(described());

  await studio.ready(panel);
  parsed = parsedPageCount();
  await render("---\ntitle: Two\n---\n\n# Parse\n\nMath $x^2$ there, same formula.\n");
  assert.equal(parsedPageCount() - parsed, 1, "after the frontmatter edit the render still parses once");
  assert.ok(described(), "the frontmatter refresh keeps the record described");
  assert.match(pageText(session.webview), /Two/u);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S6
for (const [label, block] of [
  ["a mermaid diagram", "```{mermaid}\ngraph TD\n  A --> B\n```\n"],
  ["math", "Math $x^2$ here.\n"],
] as const) {
  test(`R3: with ${label} after a first patch the next keystrokes parse once each and the plan none`, async (t) => {
    const studio = start(t);
    const patches = (panel: { posted: Record<string, unknown>[] }): number => panel.posted.filter((message) => message.type === "previewContentPatch").length;
    const body = (word: string, title = "One"): string => `---\ntitle: ${title}\n---\n\n# Parse\n\n${block}\n${word}\n`;
    const acknowledgePatch = async (): Promise<void> => {
      const patch = panel.posted.filter((message) => message.type === "previewContentPatch").at(-1)!;
      const next = patch.next as { revision: number; requestId: number };
      await studio.ready(panel, { documentId: patch.documentId as string, revision: next.revision, requestId: next.requestId });
    };
    const { document, panel } = await studio.openSide(writeFile(body("Zero.")));
    await studio.advance(100);
    await studio.ready(panel);
    const session = studio.manager.active!;
    const described = (): boolean => trueDescription(pageText(session.webview), session.webview.description) !== undefined;
    assert.ok(described());
    for (const word of ["One.", "Two.", "Three."]) {
      const parsed = parsedPageCount();
      const posted = patches(panel);
      fake.controls.changeDocument(document, body(word));
      await studio.advance(300);
      await arrived(studio, () => patches(panel) > posted, `the patch of ${word}`);
      assert.equal(patches(panel), posted + 1, `${word} is a patch`);
      assert.equal(parsedPageCount() - parsed, 1, `${word}: one parse for the render, none for the plan`);
      assert.ok(described(), `${word}: the record stays described`);
      await acknowledgePatch();
    }
    const parsed = parsedPageCount();
    const delivered = panel.htmlAssignments.length + patches(panel);
    fake.controls.changeDocument(document, body("Four.", "Two"));
    await studio.advance(300);
    await arrived(studio, () => panel.htmlAssignments.length + patches(panel) > delivered, "the render of the frontmatter edit");
    assert.equal(parsedPageCount() - parsed, 1, "after the frontmatter edit the render still parses once");
    assert.ok(described(), "the frontmatter refresh keeps the record described");
  });
}

// @tests_req SwRS-MDOKFSTUDIO-TRUST-007#S5
test("a patched page that is loaded as a new document gets a nonce that no earlier document had", async (t) => {
  const studio = start(t);
  const { document, panel } = await studio.openSide(writeFile("# Nonce\n\nBefore.\n"));
  await studio.advance(100);
  await studio.ready(panel);
  const session = studio.manager.active!;
  const nonceOf = (html: string): string => /'nonce-([^']+)'/u.exec(html)![1]!;
  const patches = (): number => panel.posted.filter((message) => message.type === "previewContentPatch").length;
  const first = nonceOf(lastRendered(panel));

  // The page does not acknowledge the patch in time: the host loads its record as a new document.
  fake.controls.changeDocument(document, "# Nonce\n\nMiddle.\n");
  await studio.advance(300);
  await arrived(studio, () => patches() > 0, "the first patch");
  assert.equal(patches(), 1);
  assert.equal(nonceOf(pageText(session.webview)), first, "the record keeps the nonce of the loaded page");
  let assignments = panel.htmlAssignments.length;
  await studio.advance(2_500);
  await arrived(studio, () => panel.htmlAssignments.length > assignments, "the load of the record");
  assert.equal(panel.htmlAssignments.length, assignments + 1, "the record is loaded");
  assert.match(lastRendered(panel), /Middle\./u);
  const second = nonceOf(lastRendered(panel));
  assert.notEqual(second, first);
  assert.equal(lastRendered(panel).includes(first), false);

  // VS Code creates the webview again after a patch: it reports the document it was last given.
  await studio.ready(panel);
  const loaded = identityOfDocument(lastRendered(panel))!;
  fake.controls.changeDocument(document, "# Nonce\n\nAfter.\n");
  await studio.advance(300);
  await arrived(studio, () => patches() > 1, "the second patch");
  assert.equal(patches(), 2);
  assignments = panel.htmlAssignments.length;
  await studio.ready(panel, loaded);
  await arrived(studio, () => panel.htmlAssignments.length > assignments, "the second load of the record");
  assert.equal(panel.htmlAssignments.length, assignments + 1, "the record is loaded again");
  assert.match(lastRendered(panel), /After\./u);
  const third = nonceOf(lastRendered(panel));
  assert.equal(new Set([first, second, third]).size, 3);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-022#S2
// @tests_req SwRS-MDOKFSTUDIO-WORK-022#S5
test("a restored panel of a file in no workspace folder renders with restricted reads", async (t) => {
  const studio = start(t);
  const outside = writeFile("# Outside\n\nStandalone.\n", outsideRoot);
  const panel = newPanel(DEFAULT_PANEL_TYPE, 2);
  await restore(studio, panel, restoredState(outside));
  const [session] = sessionsOf(studio);
  assert.ok(session);
  assert.equal(session.restrictedReads, true);
  assert.equal(session.workspaceRoot, outsideRoot, "the resource folder is the directory of the file");
  assert.match(lastRendered(panel), /Standalone\./u);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-021#S3
test("a state report records its fields within bounds and leaves out the ones that fail the host's parse", async (t) => {
  const studio = start(t);
  const { panel } = await studio.openSide(writeFile("# Bounds\n\nText.\n"));
  await studio.advance(100);
  const session = studio.manager.active!;
  // The workspace choice follows the reader's press only: this report says the reader pressed the toggle.
  await studio.ready(panel, undefined, { sourceLine: 4, scrollTop: 88, descriptionsCollapsed: true, viewToggle: "descriptions" });
  assert.deepEqual([session.state?.sourceLine, session.state?.scrollTop, session.state?.descriptionsCollapsed], [4, 88, true]);
  await studio.ready(panel, undefined, {
    sourceLine: 5,
    focusedBlockId: "b".repeat(201),
    selectedText: "s".repeat(4097),
    openDisclosures: [0, 3, -1, 10_000, 2.5, "4", 9_999],
    descriptionsCollapsed: "yes",
  });
  assert.equal(session.state?.sourceLine, 5, "the valid fields of the report are recorded");
  assert.equal(session.state?.focusedBlockId, undefined, "201 characters are too long for a block id");
  assert.equal(session.state?.selectedText, undefined, "4097 characters are too long for a selection");
  assert.deepEqual(session.state?.openDisclosures, [0, 3, 9_999], "only safe integers from 0 to 9999 are kept");
  assert.equal(studio.manager.choices.collapsedDescriptionsOf(session.documentUri), true,
    "a non-boolean keeps the previous Description choice of the workspace");
  // Known issue: the field is dropped from the session's recorded state, whose Description value is
  // read back only through the stored choice above.
  assert.equal(session.state?.descriptionsCollapsed, undefined);
  await studio.ready(panel, undefined, {
    focusedBlockId: "b".repeat(200), selectedText: "s".repeat(4096), openDisclosures: Array.from({ length: 120 }, (_, index) => index),
  });
  const recorded = session.state as { focusedBlockId?: string; selectedText?: string; openDisclosures?: number[] } | undefined;
  assert.equal(recorded?.focusedBlockId?.length, 200);
  assert.equal(recorded?.selectedText?.length, 4096);
  assert.equal(recorded?.openDisclosures?.length, 100, "at most the first 100 indexes");
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-021#S3
// @tests_req SwRS-MDOKFSTUDIO-WORK-021#S4
test("a state report that names another document leaves the recorded state unchanged", async (t) => {
  const studio = start(t);
  const { panel } = await studio.openSide(writeFile("# Other\n\nText.\n"));
  await studio.advance(100);
  const session = studio.manager.active!;
  await studio.ready(panel, undefined, { sourceLine: 7 });
  const before = session.state;
  panel.fromPage.fire({
    type: "previewState", documentId: "file:///elsewhere/other.md", revision: 1, requestId: 1, sourceLine: 99, scrollTop: 5,
  });
  await studio.advance(100);
  assert.equal(session.state, before);
  assert.equal(session.state?.sourceLine, 7);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-008#S8
test("a previewRefresh of the current render records the state and renders again, one of an older render is dropped", async (t) => {
  const studio = start(t);
  const { panel } = await studio.openSide(writeFile("# Refresh\n\nText.\n"));
  await studio.advance(100);
  await studio.ready(panel);
  const session = studio.manager.active!;
  const identity = identityOfDocument(lastRendered(panel))!;
  const stages = session.probe.renderedStages;
  panel.fromPage.fire({ type: "previewRefresh", ...identity, requestId: identity.requestId - 1, sourceLine: 77 });
  await studio.advance(300);
  assert.equal(session.probe.renderedStages, stages, "an older render's refresh starts no render");
  assert.notEqual(session.state?.sourceLine, 77);
  const posted = panel.posted.length;
  const assignments = panel.htmlAssignments.length;
  panel.fromPage.fire({ type: "previewRefresh", ...identity, sourceLine: 120, scrollTop: 900, openDisclosures: [1, 3], descriptionsCollapsed: true });
  await studio.advance(300);
  assert.equal(session.state?.sourceLine, 120);
  assert.deepEqual(session.state?.openDisclosures, [1, 3]);
  assert.ok(session.probe.renderedStages > stages, "a new render follows");
  assert.ok(
    panel.htmlAssignments.length > assignments || panel.posted.slice(posted).some((message) => message.type === "previewContentPatch"),
    "the page gets the new render",
  );
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-012#S1
// @tests_req SwRS-MDOKFSTUDIO-WORK-012#S4
test("the first page of an Open With editor on an existing file says Preview pending: Waiting for the first render.", async (t) => {
  const studio = start(t);
  const file = writeFile("# First\n\nText.\n");
  const document = await fake.controls.showDocument(file);
  const panel = newPanel(EDITOR_TYPE);
  await captured.provider!.resolveCustomTextEditor(document, panel);
  const first = panel.htmlAssignments[0];
  assert.ok(first, "a page is assigned before the render");
  assert.match(first, /data-sphinx-preview-status="pending"/u);
  assert.match(first, /Preview pending/u);
  assert.match(first, /Waiting for the first render\./u);
  await studio.renderDone(panel);
  assert.match(lastRendered(panel), /data-sphinx-preview-status="success"/u);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-011#S4
// @tests_req SwRS-MDOKFSTUDIO-WORK-011#S5
test("a change of a preview setting makes the previews read their settings again, a change of another section is ignored", async (t) => {
  const studio = start(t);
  await studio.openSide(writeFile("# Settings\n\nText.\n"));
  await studio.advance(100);
  const session = studio.manager.active!;
  const stale = { ...session.configuration, incrementalUpdates: false };
  session.configuration = stale;
  const section = (names: string[]) => ({ affectsConfiguration: (name: string) => names.some((candidate) => name === candidate) });
  fake.controls.events.changeConfiguration.fire(section(["markdownOkfSchemaStudio.comments"]));
  await studio.advance(100);
  assert.equal(session.configuration, stale, "a setting outside the three sections leaves the configuration as it was");
  fake.controls.events.changeConfiguration.fire(section(["markdownOkfSchemaStudio.preview"]));
  await studio.advance(100);
  assert.notEqual(session.configuration, stale, "the preview section is read again");
  assert.equal(session.configuration.incrementalUpdates, true, "with the value the settings hold");
});
