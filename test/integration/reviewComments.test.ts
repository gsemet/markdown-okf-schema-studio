import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import * as vscode from "vscode";

import {
  COMMAND_ID,
  disposeActivePreviewForTests,
  getActivePreviewForTests,
  sendPreviewMessageForTests,
} from "./extensionApi";

async function waitFor(description: string, predicate: () => boolean, timeoutMs = 20_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) return;
    await new Promise<void>((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(`Timed out waiting for ${description}.`);
}

const SIDECAR = {
  version: 1,
  document: "notes.md",
  threads: [{
    id: "t1",
    anchor: { line: 3, endLine: 3, quote: "second paragraph", prefix: "The ", suffix: " has" },
    resolved: false,
    createdAt: "2026-10-21T10:00:00Z",
    comments: [{ id: "c1", author: "Ada", createdAt: "2026-10-21T10:00:00Z", body: "<b>Why?</b>" }],
  }],
};

async function openPreview(uri: vscode.Uri): Promise<void> {
  await vscode.window.showTextDocument(await vscode.workspace.openTextDocument(uri), vscode.ViewColumn.One);
  await vscode.commands.executeCommand(COMMAND_ID);
  await waitFor("the preview to be ready", () => {
    const preview = getActivePreviewForTests();
    return preview?.documentUri === uri.toString() && preview.phase === "ready" && preview.webviewReady;
  });
}

const pause = (ms: number): Promise<void> => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Sends one comment or thread message once the preview shows the current text of `document`. */
async function send(document: vscode.TextDocument, type: string, fields: Record<string, unknown>): Promise<void> {
  await waitFor("the preview to show the current document", () => {
    const now = getActivePreviewForTests();
    return now?.documentUri === document.uri.toString() && now.phase === "ready"
      && now.documentVersion === document.version && now.shownRequestId === now.requestId;
  });
  const now = getActivePreviewForTests()!;
  await sendPreviewMessageForTests({
    type, documentId: now.documentUri, revision: now.documentVersion, requestId: now.requestId, ...fields,
  });
}

const result = () => getActivePreviewForTests()?.comments.result;
const posted = () => getActivePreviewForTests()?.comments.last ?? [];

/** Runs `body` on an open preview of a fresh `review.md` holding `text`, and removes it again. */
async function withDocument(
  text: string,
  body: (context: { document: vscode.TextDocument; filePath: string; revert: () => Promise<void> }) => Promise<void>,
): Promise<void> {
  const extensionRoot = path.resolve(__dirname, "../../..");
  const directory = fs.mkdtempSync(path.join(extensionRoot, "test", "integration", "fixtures", "comments-"));
  const filePath = path.join(directory, "review.md");
  fs.writeFileSync(filePath, text);
  let document: vscode.TextDocument | undefined;
  const revert = async (): Promise<void> => {
    await vscode.window.showTextDocument(document!, vscode.ViewColumn.One);
    await vscode.commands.executeCommand("workbench.action.files.revert");
  };
  try {
    await openPreview(vscode.Uri.file(filePath));
    document = await vscode.workspace.openTextDocument(vscode.Uri.file(filePath));
    await body({ document, filePath, revert });
  } finally {
    if (document?.isDirty) await revert();
    disposeActivePreviewForTests();
    await vscode.commands.executeCommand("workbench.action.closeAllEditors");
    fs.rmSync(directory, { recursive: true, force: true });
  }
}

const blockOf = (line: number, body: string) => ({ selection: { kind: "block", line, endLine: line }, body });

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-230#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-012#S5
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-228#S1
/**
 * With no user setting a comment is written into the document. A rewrite of the file that keeps the
 * markers keeps the thread on its passage. A comment left unsaved never overwrites what another
 * program wrote to the file meanwhile, on a save or on auto save: VS Code keeps the buffer dirty.
 */
async function runDocumentThreads(): Promise<void> {
  await withDocument("# Review\n\nThe second paragraph has text.\n", async ({ document, filePath, revert }) => {
    const inspected = vscode.workspace.getConfiguration("markdownOkfSchemaStudio.preview", document.uri).inspect("showComments");
    assert.deepEqual([inspected?.globalValue, inspected?.workspaceValue, inspected?.workspaceFolderValue],
      [undefined, undefined, undefined], "the shipped default is under test");
    assert.match(getActivePreviewForTests()!.html, /"commentsEnabled":true/u);
    await send(document, "previewCommentCreate", blockOf(3, "Is it right?"));
    assert.equal(result()?.ok, true);
    assert.match(document.getText(), /<!-- COMMENT:t_[0-9a-f]{8}:thread\r?\n/u);
    await waitFor("the thread of the document", () => posted().length === 1);
    assert.deepEqual([posted()[0]!.source, posted()[0]!.orphaned], ["document", false]);
    assert.equal(await document.save(), true);

    // Another program moves the passage and keeps the markers: the thread follows.
    const moved = document.getText().replace("# Review\n\n", "# Review\n\nA new first paragraph.\n\n");
    const markerLine = moved.split(/\r?\n/u).findIndex((line) => line.includes(":start -->")) + 1;
    fs.writeFileSync(filePath, moved);
    await waitFor("the reloaded document", () => document.getText() === moved);
    await waitFor("the thread on its moved passage", () => posted()[0]?.anchor.line === markerLine);
    assert.equal(posted()[0]!.orphaned, false);

    // An unsaved comment, then a write by another program, then a save: the other text stays.
    const threadId = posted()[0]!.id;
    await send(document, "previewCommentReply", { threadId, body: "Left unsaved" });
    assert.equal(document.isDirty, true);
    const other = "# Review\n\nWritten by another program.\n";
    await pause(1100);
    fs.writeFileSync(filePath, other);
    await pause(2000);
    assert.equal(await document.save(), false, "VS Code reports the conflict");
    assert.equal(fs.readFileSync(filePath, "utf8"), other);
    assert.equal(document.isDirty, true);
    assert.ok(document.getText().includes("Left unsaved"), "the comment stays in the editor");
    await revert();
    await waitFor("the other program's text", () => document.getText() === other);

    // The same with auto save after a delay.
    const files = vscode.workspace.getConfiguration("files");
    const autoSave = files.inspect<string>("autoSave")?.globalValue;
    const delay = files.inspect<number>("autoSaveDelay")?.globalValue;
    try {
      await files.update("autoSaveDelay", 4000, vscode.ConfigurationTarget.Global);
      await files.update("autoSave", "afterDelay", vscode.ConfigurationTarget.Global);
      await send(document, "previewCommentCreate", blockOf(3, "Waiting for auto save"));
      assert.equal(result()?.ok, true);
      const again = "# Review\n\nWritten again by another program, differently.\n";
      fs.writeFileSync(filePath, again);
      await pause(8000);
      assert.equal(fs.readFileSync(filePath, "utf8"), again, "auto save does not overwrite the other text");
      assert.equal(document.isDirty, true);
    } finally {
      await files.update("autoSave", autoSave, vscode.ConfigurationTarget.Global);
      await files.update("autoSaveDelay", delay, vscode.ConfigurationTarget.Global);
    }
  });
}

const MARKED = [
  "# Off", "", "The second paragraph.", "",
  "<!-- THREAD", "Ada (2026-10-16 10:47):", "  first message", "-->", "",
  "<!-- COMMENT:t_00000001:start -->Marked<!-- COMMENT:t_00000001:end --> passage.", "",
  "<!-- COMMENT:t_00000001:thread",
  "<comment id=\"c_00000001\" name=\"Ada\" date=\"2026-12-03T10:00:00.000Z\">", "Why?", "</comment>",
  "-->", "",
].join("\n");
const OFF = "Review comments are turned off (preview.showComments).";

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-230#S3
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-230#S4
/** Turned off, no thread is shown and every comment and thread message leaves both files as they were. */
async function runSettingOff(): Promise<void> {
  await withDocument(MARKED, async ({ document, filePath }) => {
    const sidecarPath = filePath.replace(/\.md$/u, ".comments.json");
    const sidecar = `${JSON.stringify({ ...SIDECAR, document: "review.md" }, null, 2)}\n`;
    fs.writeFileSync(sidecarPath, sidecar);
    const settings = vscode.workspace.getConfiguration("markdownOkfSchemaStudio.preview");
    const original = settings.inspect<boolean>("showComments")?.globalValue;
    await waitFor("both threads", () => posted().length === 2, 30_000);
    try {
      await settings.update("showComments", false, vscode.ConfigurationTarget.Global);
      await waitFor("no thread to be shown", () => posted().length === 0);
      for (const [type, fields] of [
        ["previewCommentCreate", blockOf(3, "Not written")],
        ["previewCommentReply", { threadId: "t_00000001", body: "Not written" }],
        ["previewCommentReply", { threadId: "t1", body: "Not moved" }],
        ["previewCommentResolve", { threadId: "t_00000001", resolved: true }],
        ["previewCommentDelete", { threadId: "t_00000001" }],
        ["previewCommentDelete", { threadId: "t1" }],
      ] as const) {
        await send(document, type, fields);
        assert.deepEqual([result()?.ok, result()?.reason], [false, OFF], type);
      }
      await send(document, "previewThreadReply", { editId: "off", line: 5, endLine: 8, text: "Not written" });
      await send(document, "previewThreadDelete", { editId: "off", line: 5, endLine: 8 });
      await pause(1000);
      assert.equal(document.getText(), MARKED);
      assert.equal(document.isDirty, false);
      assert.equal(fs.readFileSync(filePath, "utf8"), MARKED);
      assert.equal(fs.readFileSync(sidecarPath, "utf8"), sidecar);
      assert.equal(posted().length, 0);
    } finally {
      await settings.update("showComments", original, vscode.ConfigurationTarget.Global);
    }
    await waitFor("both threads again", () => posted().length === 2);
  });
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-001#S2
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-004#S4
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-012#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-012#S4
/**
 * T42: a sidecar next to the document is posted to the page (and again when it changes); a
 * document without a sidecar gets no message; an invalid sidecar posts no threads. Then the
 * threads the document holds, and the setting turned off.
 */
export async function run(): Promise<void> {
  assert.equal(vscode.workspace.isTrusted, true);
  const extensionRoot = path.resolve(__dirname, "../../..");
  const directory = fs.mkdtempSync(path.join(extensionRoot, "test", "integration", "fixtures", "comments-"));
  const filePath = path.join(directory, "notes.md");
  const sidecarPath = path.join(directory, "notes.comments.json");
  const plainPath = path.join(directory, "plain.md");
  fs.writeFileSync(filePath, "# Notes\n\nThe second paragraph has text.\n");
  fs.writeFileSync(plainPath, "# Plain\n\nNothing to review.\n");
  // The sidecar starts invalid: a warning at most, and no message to the page.
  fs.writeFileSync(sidecarPath, "{ not json");
  try {
    await openPreview(vscode.Uri.file(filePath));
    await new Promise<void>((resolve) => setTimeout(resolve, 1000));
    assert.equal(getActivePreviewForTests()?.comments.posts, 0, "an invalid file posts nothing");

    // Made valid: the threads arrive with the data as stored.
    fs.writeFileSync(sidecarPath, `${JSON.stringify(SIDECAR, null, 2)}\n`);
    await waitFor("the threads to be posted", () => (getActivePreviewForTests()?.comments.last?.length ?? 0) === 1, 30_000);
    const posted = getActivePreviewForTests()?.comments.last?.[0];
    assert.equal(posted?.anchor.quote, "second paragraph");
    assert.equal(posted?.comments[0].body, "<b>Why?</b>", "the body is data, posted as stored");

    // A change of the file is followed.
    const afterChange = getActivePreviewForTests()?.comments.posts ?? 0;
    const edited = { ...SIDECAR, threads: [{ ...SIDECAR.threads[0], resolved: true }] };
    fs.writeFileSync(sidecarPath, `${JSON.stringify(edited, null, 2)}\n`);
    await waitFor("the changed thread to be posted", () =>
      (getActivePreviewForTests()?.comments.posts ?? 0) > afterChange
      && getActivePreviewForTests()?.comments.last?.[0].resolved === true, 30_000);

    // Deleting the file takes the threads back with an empty post.
    const beforeDelete = getActivePreviewForTests()?.comments.posts ?? 0;
    fs.rmSync(sidecarPath);
    await waitFor("an empty post after the sidecar is deleted", () =>
      (getActivePreviewForTests()?.comments.posts ?? 0) > beforeDelete
      && getActivePreviewForTests()?.comments.last?.length === 0, 30_000);

    // A document without a sidecar: no message at all.
    disposeActivePreviewForTests();
    await vscode.commands.executeCommand("workbench.action.closeAllEditors");
    await openPreview(vscode.Uri.file(plainPath));
    await new Promise<void>((resolve) => setTimeout(resolve, 1000));
    assert.equal(getActivePreviewForTests()?.comments.posts, 0);
  } finally {
    disposeActivePreviewForTests();
    await vscode.commands.executeCommand("workbench.action.closeAllEditors");
    fs.rmSync(directory, { recursive: true, force: true });
  }
  await runDocumentThreads();
  await runSettingOff();
}
