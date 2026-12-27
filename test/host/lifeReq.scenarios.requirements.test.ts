/**
 * More requirement tests of the preview lifecycle (scope lifecycle-sync), with the harness of
 * `lifeReq.requirements.test.ts`: the real activation against the fake `vscode` module.
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import type { PreviewSession } from "../../src/session/previewSession";
import {
  arrived,
  captured,
  COMMAND_ID,
  newPanel,
  restore,
  fake,
  FakeTextDocument,
  lastRendered,
  REFRESH_COMMAND_ID,
  runAndSettle,
  setRenderOverrideForTests,
  start,
  Uri,
  watchFlush,
  workspaceRoot,
  writeFile,
} from "./lifeReqHarness";

type FakeTextEditorLike = { document: { uri: Uri } };

// @tests_req SwRS-MDOKFSTUDIO-WORK-016#S4
test("a render that uses other resource folders than the page loaded with assigns the page document", async (t) => {
  const studio = start(t);
  const { document, panel } = await studio.openSide(writeFile("# Folders\n\nBefore.\n"));
  await studio.advance(100);
  await studio.ready(panel);
  const session = studio.manager.active!;
  // The page of the webview was loaded from one folder less than the next render uses.
  session.page.resourceRoots = session.page.resourceRoots.slice(1);
  const assignments = panel.htmlAssignments.length;
  fake.controls.changeDocument(document, "# Folders\n\nAfter.\n");
  await studio.advance(300);
  await arrived(studio, () => panel.htmlAssignments.length > assignments, "the page of the next render");
  assert.equal(panel.posted.some((message) => message.type === "previewContentPatch"), false, "no patch");
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-017#S1
test("a change by another tool to a previewed document that is not the active editor's is recorded as outside", async (t) => {
  const studio = start(t);
  const { document, panel } = await studio.openSide(writeFile("# Agent\n\nBefore.\n"));
  await studio.advance(100);
  await studio.ready(panel);
  const session = studio.manager.active!;
  const window = fake.vscode.window as unknown as { showTextDocument: (document: unknown) => Promise<unknown> };
  const workspace = fake.vscode.workspace as unknown as { openTextDocument: (uri: Uri) => Promise<unknown> };
  await window.showTextDocument(await workspace.openTextDocument(Uri.file(writeFile("notes\n"))));
  assert.equal(session.page.outsideChangeVersion, undefined);
  fake.controls.changeDocument(document, "# Agent\n\nRewritten by a tool.\n");
  assert.equal(session.page.outsideChangeVersion, document.version, "the revision of the change");
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-006#S4
test("a finished render sets the title again from the rendered file, with the same role prefix", async (t) => {
  const studio = start(t);
  const file = writeFile("# Titled\n", workspaceRoot, `titled-${process.pid}.md`);
  const { panel } = await studio.openSide(file);
  await studio.advance(100);
  const session = studio.manager.active!;
  panel.title = "stale title";
  const stages = session.probe.renderedStages;
  await runAndSettle(studio, REFRESH_COMMAND_ID);
  await studio.until(() => session.probe.renderedStages > stages, "the render");
  await arrived(studio, () => panel.title !== "stale title", "the title of the finished render");
  assert.equal(panel.title, `Studio · titled-${process.pid}.md`);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-003#S6
// @tests_req SwRS-MDOKFSTUDIO-WORK-003#S13
test("Open Preview to Side accepts .MD and refuses other names and untitled documents, leaving the preview as it was", async (t) => {
  const studio = start(t);
  const upper = writeFile("# Upper\n", workspaceRoot, `UPPER-${process.pid}.MD`);
  await fake.controls.showDocument(upper);
  await runAndSettle(studio, COMMAND_ID);
  const session = studio.manager.active!;
  assert.equal(session.documentUri, Uri.file(upper).toString(), "the extension check is case-insensitive");
  const refused = { kind: "information", text: "Open a Markdown file to use Markdown OKF-Schema Studio." };
  const panels = fake.controls.panels.length;
  const windowApi = fake.vscode.window as unknown as { activeTextEditor: unknown };
  const untitled = new FakeTextDocument(new Uri("untitled", "Untitled-1"), "# Untitled\n");
  for (const show of [
    () => fake.controls.showDocument(writeFile("# Long name\n", workspaceRoot, `notes-${process.pid}.markdown`)),
    () => { windowApi.activeTextEditor = { document: untitled }; },
  ]) {
    await show();
    const messages = fake.controls.shownMessages.length;
    await runAndSettle(studio, COMMAND_ID);
    assert.deepEqual(fake.controls.shownMessages.slice(messages), [refused]);
    assert.equal(fake.controls.panels.length, panels);
    assert.equal(studio.manager.active, session);
    assert.equal(session.documentUri, Uri.file(upper).toString(), "the side preview is left as it was");
  }
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-003#S5
// @tests_req SwRS-MDOKFSTUDIO-WORK-003#S14
test("Open Preview to Side on another document switches the side preview, and a file a menu passes opens outside its group", async (t) => {
  const studio = start(t);
  const first = writeFile("# First\n");
  const second = writeFile("# Second\n");
  const third = writeFile("# Third\n");
  const { panel } = await studio.openSide(first);
  await studio.ready(panel);
  const session = studio.manager.active!;
  const panels = fake.controls.panels.length;
  const reveals: unknown[] = [];
  const reveal = panel.reveal.bind(panel);
  panel.reveal = ((...args: []) => { reveals.push(args); return reveal(...args); }) as typeof panel.reveal;
  const flushes = watchFlush(session);
  await fake.controls.showDocument(second);
  await studio.runCommand(COMMAND_ID);
  await studio.until(() => session.documentUri === Uri.file(second).toString(), "the switch to the second document");
  assert.equal(reveals.length, 1, "the existing panel is revealed");
  assert.deepEqual(flushes, [true], "the page saved its open editors first");
  assert.equal(fake.controls.panels.length, panels);

  panel.viewColumn = 2;
  const shown = fake.controls.shownTextOptions.length;
  await studio.runCommand(COMMAND_ID, Uri.file(third));
  await studio.until(() => session.documentUri === Uri.file(third).toString(), "the switch to the passed file");
  assert.equal((fake.vscode.window.activeTextEditor as unknown as FakeTextEditorLike).document.uri.toString(),
    Uri.file(third).toString(), "the passed file is the active editor");
  const options = fake.controls.shownTextOptions[shown] as { preview?: boolean; viewColumn?: number };
  assert.equal(options.preview, false, "a permanent tab");
  assert.ok(options.viewColumn !== undefined && options.viewColumn !== 2, "outside the preview's group");

  panel.dispose();
  const alone = fake.controls.shownTextOptions.length;
  await runAndSettle(studio, COMMAND_ID, Uri.file(first));
  assert.deepEqual(fake.controls.shownTextOptions[alone], { preview: false }, "without a side preview, in the active group");
});

/**
 * Keeps the flush requests of `session` unanswered until the test releases them, one release
 * function per request.
 */
function holdFlush(session: PreviewSession): Array<() => void> {
  const releases: Array<() => void> = [];
  const original = session.postToPage.bind(session);
  session.postToPage = ((value: { type: string; flushId?: string }) => {
    if (value.type === "previewFlushEdit") {
      releases.push(() => session.edits.flushWaiters.get(value.flushId!)?.());
    }
    return original(value as never);
  }) as never;
  return releases;
}

// @tests_req SwRS-MDOKFSTUDIO-WORK-007#S6
test("A, then B, then A before the flush of the page ends: the preview stays on A and asks its open editor again", async (t) => {
  const studio = start(t);
  const fileA = writeFile("# A\n");
  const fileB = writeFile("# B\n");
  const { panel } = await studio.openSide(fileA);
  await studio.ready(panel);
  const session = studio.manager.active!;
  session.edits.lock.openPageEditor("e1");
  const releases = holdFlush(session);
  const stages = session.probe.renderedStages;
  for (const file of [fileB, fileA]) {
    await fake.controls.showDocument(file);
    fake.controls.events.changeActiveEditor.fire(fake.vscode.window.activeTextEditor);
  }
  await studio.until(() => releases.length > 0, "the flush request");
  assert.equal(session.documentUri, Uri.file(fileA).toString(), "nothing switches while the flush runs");
  releases[0]!();
  await studio.until(() => releases.length > 1, "the request that watches the page's editor again");
  assert.equal(session.documentUri, Uri.file(fileA).toString(), "the preview ends on A");
  releases[1]!();
  await studio.settle();
  assert.equal(session.documentUri, Uri.file(fileA).toString());
  assert.equal(session.probe.renderedStages, stages, "B is never rendered");
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-012#S2
test("a good render says Preview ready, and Preview recovered after a failure", async (t) => {
  const studio = start(t);
  const { panel, document } = await studio.openSide(writeFile("# Good\n\nText.\n"));
  await studio.advance(100);
  const label = (): string | undefined => /<strong>(Preview[^<]*)<\/strong>/u.exec(lastRendered(panel))?.[1];
  assert.equal(label(), "Preview ready", "a successful first render");
  await studio.ready(panel);
  const session = studio.manager.active!;
  const shown: string[] = [];
  const post = session.postToPage.bind(session);
  session.postToPage = ((value: { label?: unknown; type: string }) => {
    if (value.type === "previewContentPatch") shown.push(String(value.label));
    return post(value as never);
  }) as never;
  const assignments = panel.htmlAssignments.length;
  const latest = (): string | undefined => panel.htmlAssignments.length > assignments && shown.length === 0 ? label() : shown.at(-1);
  setRenderOverrideForTests(() => Promise.reject(new Error("broken")));
  fake.controls.changeDocument(document, "# Good\n\nBroken.\n");
  await studio.advance(300);
  await arrived(studio, () => session.status === "stale", "the stale page");
  setRenderOverrideForTests(undefined);
  fake.controls.changeDocument(document, "# Good\n\nMended.\n");
  await studio.advance(300);
  await arrived(studio, () => session.status === "recovery", "the recovered render");
  assert.equal(latest(), "Preview recovered");
  await studio.ready(panel);
  fake.controls.changeDocument(document, "# Good\n\nAgain.\n");
  await studio.advance(300);
  await arrived(studio, () => session.status === "success", "the next render");
  assert.equal(latest(), "Preview ready", "a render after a successful one");
});


// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S2
// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S6
test("with incrementalUpdates off a render assigns the page document instead of a content patch", async (t) => {
  const studio = start(t);
  const { document, panel } = await studio.openSide(writeFile("# Patch\n\nBefore.\n"));
  await studio.advance(100);
  await studio.ready(panel);
  const session = studio.manager.active!;
  assert.equal(session.configuration.incrementalUpdates, true, "on by default");
  const patches = (): number => panel.posted.filter((message) => message.type === "previewContentPatch").length;
  const loaded = panel.htmlAssignments.length;
  fake.controls.changeDocument(document, "# Patch\n\nMiddle.\n");
  await studio.advance(300);
  await arrived(studio, () => patches() > 0, "the patch");
  assert.equal(patches(), 1, "with the setting on the render is a patch");
  // @tests_req SwRS-MDOKFSTUDIO-WORK-015#S1
  const patch = panel.posted.find((message) => message.type === "previewContentPatch")!;
  assert.match(String(patch.contentHtml), /Middle\./u, "the patch carries the inner HTML of the content");
  assert.doesNotMatch(String(patch.contentHtml), /<main|<html|<body/u, "not a page document");
  assert.equal(panel.htmlAssignments.length, loaded, "no new page document is assigned");
  await studio.ready(panel);
  session.configuration = { ...session.configuration, incrementalUpdates: false };
  const assignments = panel.htmlAssignments.length;
  fake.controls.changeDocument(document, "# Patch\n\nAfter.\n");
  await studio.advance(300);
  await arrived(studio, () => panel.htmlAssignments.length > assignments, "the page of the next render");
  assert.equal(patches(), 1, "with the setting off no patch is posted");
  assert.ok(panel.htmlAssignments.length > assignments, "the page document is assigned again");
  assert.match(lastRendered(panel), /After\./u);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-058#S2
test("a single restored panel follows the active editor", async (t) => {
  const studio = start(t);
  const first = writeFile("# First\n");
  const second = writeFile("# Second\n");
  const panel = newPanel("markdown-okf-schema-studio.preview");
  await restore(studio, panel, { documentId: Uri.file(first).toString(), sourceFile: first });
  const session = studio.manager.active!;
  assert.equal(session.followsActiveEditor, true);
  await fake.controls.showDocument(second);
  fake.controls.events.changeActiveEditor.fire(fake.vscode.window.activeTextEditor);
  await studio.until(() => session.documentUri === Uri.file(second).toString(), "the switch of the restored panel");
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-038#S2
test("of several following side previews only the latest marks a jump", async (t) => {
  const studio = start(t);
  const file = writeFile("# Jump\n\nText.\n");
  const state = { documentId: Uri.file(file).toString(), sourceFile: file };
  await restore(studio, newPanel("markdown-okf-schema-studio.preview", 2), state);
  const older = studio.manager.active!;
  await restore(studio, newPanel("markdown-okf-schema-studio.preview", 3), state);
  const newer = studio.manager.active!;
  older.followsActiveEditor = true;
  studio.manager.events.onEditorJumped(Uri.file(file).toString(), 3);
  const marked = (session: typeof newer): unknown => session.scroll.markedLine ?? session.scroll.pendingRevealLine;
  assert.ok(marked(newer), "the latest marks");
  assert.equal(marked(older), undefined, "the older one does not");
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-020#S5
test("lines inserted above the anchor move the anchor of each preview of that document", async (t) => {
  const studio = start(t);
  const text = Array.from({ length: 80 }, (_, index) => `line ${index}\n`).join("");
  const file = writeFile(text);
  const { document, panel } = await studio.openSide(file);
  await studio.ready(panel);
  const side = studio.manager.active!;
  await fake.controls.showDocument(file);
  const second = newPanel("markdown-okf-schema-studio.editor");
  await captured.provider!.resolveCustomTextEditor(document, second);
  await studio.renderDone(second);
  const tab = studio.manager.active!;
  assert.notEqual(tab, side);
  for (const session of [side, tab]) {
    session.scroll.anchor = { line: 50, owner: "preview", documentId: session.documentUri };
  }
  fake.controls.editDocument(document, text.indexOf("line 11\n"), 0, "new one\nnew two\n");
  assert.deepEqual([side.scroll.anchor?.line, tab.scroll.anchor?.line], [52, 52]);
});
