import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import * as vscode from "vscode";

import {
  COMMAND_ID,
  disposeActivePreviewForTests,
  getActivePreviewForTests,
  previewGroupUnlocksSettledForTests,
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

const pause = (ms: number): Promise<void> => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** The preview shows the current text of `document`: a comment message then names its current render. */
async function settled(document: vscode.TextDocument): Promise<void> {
  await waitFor("the preview to show the current document", () => {
    const now = getActivePreviewForTests();
    return now?.documentUri === document.uri.toString() && now.phase === "ready"
      && now.documentVersion === document.version && now.shownRequestId === now.requestId;
  });
}

function send(type: string, fields: Record<string, unknown>, version?: number) {
  const now = getActivePreviewForTests()!;
  return sendPreviewMessageForTests({
    type,
    documentId: now.documentUri,
    revision: version ?? now.documentVersion,
    requestId: now.requestId,
    ...fields,
  });
}

const result = () => getActivePreviewForTests()?.comments.result;

/** Sends one comment message once the preview is current, and gives back what the page is told. */
async function act(document: vscode.TextDocument, type: string, fields: Record<string, unknown>) {
  await settled(document);
  await send(type, fields);
  return result()!;
}

/** The 1-based line of the first line holding `text`. */
const lineOf = (document: vscode.TextDocument, text: string): number =>
  document.getText().split(/\r?\n/u).findIndex((line) => line.includes(text)) + 1;

/** A create message for `selected` inside the paragraph `text`, as the page sends it. */
function selectionOf(document: vscode.TextDocument, text: string, selected: string) {
  const line = lineOf(document, text);
  assert.ok(line > 0, `the document holds "${text}"`);
  const offset = text.indexOf(selected);
  return {
    kind: "range",
    start: { line, endLine: line, text, offset },
    end: { line, endLine: line, text, offset: offset + selected.length },
  };
}

/** The thread blocks of a text, read from the written form alone. */
function threadsIn(text: string) {
  return [...text.matchAll(/<!-- COMMENT:([A-Za-z0-9_-]+):thread( resolved)?\r?\n([\s\S]*?)-->/gu)].map((block) => ({
    id: block[1]!,
    resolved: block[2] !== undefined,
    messages: [...block[3]!.matchAll(/<comment id="([^"]*)" name="([^"]*)" date="([^"]*)">\r?\n([\s\S]*?)\r?\n<\/comment>/gu)]
      .map((message) => ({ id: message[1]!, author: message[2]!, date: message[3]!, body: message[4]! })),
  }));
}

const threadWith = (text: string, body: string) =>
  threadsIn(text).find((thread) => thread.messages.some((message) => message.body === body));

const readThreads = (file: string): any[] => JSON.parse(fs.readFileSync(file, "utf8")).threads;

const ORIGINAL = "# Notes\n\nThe first paragraph.\n\nThe second paragraph.\n\nThe third paragraph.\n";

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-008#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-008#S6
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-015#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-015#S2
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-015#S10
// @tests_req SwRS-MDOKFSTUDIO-TRUST-016#S7
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-004#S2
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-004#S6
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-016#S4
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-016#S6
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-017#S6
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-017#S11
// @tests_req SwRS-MDOKFSTUDIO-TRUST-013#S3
// @tests_req SwRS-MDOKFSTUDIO-TRUST-013#S4
/**
 * Creating, answering, resolving and deleting a thread edit the Markdown document in the real
 * editor: the buffer is left unsaved, one Undo takes one action back, and no comments file appears.
 * A thread still in `<name>.comments.json` moves into the document on its first reply or state
 * change and is deleted from the file alone. The author comes from the setting.
 */
export async function run(): Promise<void> {
  assert.equal(vscode.workspace.isTrusted, true);
  const extensionRoot = path.resolve(__dirname, "../../..");
  const directory = fs.mkdtempSync(path.join(extensionRoot, "test", "integration", "fixtures", "comment-write-"));
  const filePath = path.join(directory, "notes.md");
  const sidecarPath = path.join(directory, "notes.comments.json");
  fs.writeFileSync(filePath, ORIGINAL);
  const settings = vscode.workspace.getConfiguration("markdownOkfSchemaStudio.comments");
  const originalAuthor = settings.inspect<string>("authorName")?.globalValue;
  let document: vscode.TextDocument | undefined;
  const showSource = () => vscode.window.showTextDocument(document!, vscode.ViewColumn.One);
  try {
    await settings.update("authorName", "  Ada Reviewer  ", vscode.ConfigurationTarget.Global);
    document = await vscode.workspace.openTextDocument(vscode.Uri.file(filePath));
    await showSource();
    await vscode.commands.executeCommand(COMMAND_ID);
    await waitFor("the preview to be ready", () => {
      const preview = getActivePreviewForTests();
      return preview?.documentUri === document!.uri.toString() && preview.phase === "ready" && preview.webviewReady;
    });
    assert.match(getActivePreviewForTests()!.html, /"commentsEnabled":true/u, "a writable preview offers comments");

    // A new comment is written into the buffer only: nothing on disk, no comments file.
    // @tests_req SwRS-MDOKFSTUDIO-REVIEW-048#S1
    // @tests_req SwRS-MDOKFSTUDIO-REVIEW-048#S2
    // @tests_req SwRS-MDOKFSTUDIO-REVIEW-048#S3
    const create = () => act(document!, "previewCommentCreate",
      { selection: selectionOf(document!, "The first paragraph.", "first"), body: "  First remark  " });
    let outcome = await create();
    assert.deepEqual([outcome.ok, outcome.kind], [true, "create"]);
    assert.equal(document.isDirty, true, "the document is left unsaved");
    assert.equal(fs.readFileSync(filePath, "utf8"), ORIGINAL, "the file on disk is not written");
    assert.equal(fs.existsSync(sidecarPath), false, "no comments file is created");

    // One Undo takes the whole comment out.
    await showSource();
    await vscode.commands.executeCommand("undo");
    assert.equal(document.getText(), ORIGINAL, "one Undo removes the markers and the thread block");
    await waitFor("no thread to be shown", () => (getActivePreviewForTests()?.comments.last?.length ?? 0) === 0);

    outcome = await create();
    assert.equal(outcome.ok, true);
    let [first] = threadsIn(document.getText());
    assert.match(first!.id, /^t_[0-9a-f]{8}$/u);
    assert.match(first!.messages[0]!.id, /^c_[0-9a-f]{8}$/u);
    assert.match(first!.messages[0]!.date, /^\d{4}-\d\d-\d\dT[\d:.]+Z$/u);
    assert.deepEqual([first!.resolved, first!.messages[0]!.author, first!.messages[0]!.body], [false, "Ada Reviewer", "First remark"]);
    assert.ok(document.getText().includes(
      `The <!-- COMMENT:${first!.id}:start -->first<!-- COMMENT:${first!.id}:end --> paragraph.`,
    ), "the markers surround the selected word");
    await waitFor("the thread to be shown", () => {
      const posted = getActivePreviewForTests()?.comments.last;
      return posted?.length === 1 && posted[0]!.source === "document" && posted[0]!.orphaned === false;
    });
    assert.equal(await document.save(), true);
    assert.equal(fs.readFileSync(filePath, "utf8"), document.getText(), "the comment reaches the disk with a save");
    const threadId = first!.id;

    // Reply, resolve and reopen change the thread block only.
    outcome = await act(document, "previewCommentReply", { threadId, body: "Reply <b> & text" });
    assert.deepEqual([outcome.ok, outcome.kind, outcome.threadId], [true, "reply", threadId]);
    [first] = threadsIn(document.getText());
    assert.deepEqual(first!.messages.map((message) => message.body), ["First remark", "Reply &lt;b&gt; &amp; text"]);
    assert.equal(document.isDirty, true);
    outcome = await act(document, "previewCommentResolve", { threadId, resolved: true });
    assert.deepEqual([outcome.ok, outcome.kind], [true, "resolve"]);
    assert.equal(threadsIn(document.getText())[0]!.resolved, true);
    await act(document, "previewCommentResolve", { threadId, resolved: false });
    assert.equal(threadsIn(document.getText())[0]!.resolved, false);

    // Unknown threads and invalid messages change nothing.
    let text = document.getText();
    // A reply keeps its text in the page: it says so. Nothing is typed for the other actions.
    for (const [type, fields, reason] of [
      ["previewCommentReply", { threadId: "t_ffffffff", body: "Lost" }, /^This thread was removed\. Your reply was not sent\.$/u],
      ["previewCommentResolve", { threadId: "t_ffffffff", resolved: true }, /no longer exists/u],
      ["previewCommentDelete", { threadId: "t_ffffffff" }, /no longer exists/u],
    ] as const) {
      outcome = await act(document, type, fields);
      assert.deepEqual([outcome.ok, outcome.threadId], [false, "t_ffffffff"]);
      assert.match(outcome.reason ?? "", reason);
    }
    const selection = selectionOf(document, "The second paragraph.", "second");
    await act(document, "previewCommentCreate", { selection, body: "" });
    await act(document, "previewCommentCreate", { selection, body: "x".repeat(10_001) });
    await act(document, "previewCommentResolve", { threadId: "", resolved: true });
    await act(document, "previewCommentDelete", {});
    assert.equal(document.getText(), text, "unknown threads and invalid messages write nothing");
    assert.equal(fs.existsSync(sidecarPath), false, "and create no comments file");

    // A selection of an older render is refused when its text is no longer found, kept when it is.
    await settled(document);
    const gone = {
      kind: "range",
      start: { ...selection.start, text: "Nothing like this.", offset: 0 },
      end: { ...selection.end, text: "Nothing like this.", offset: 7 },
    };
    await send("previewCommentCreate", { selection: gone, body: "Stale" }, document.version - 1);
    assert.deepEqual([result()?.conflict, result()?.reason],
      [true, "The document changed and this passage can no longer be found for sure. Your text is kept."]);
    assert.equal(document.getText(), text);
    await send("previewCommentCreate", { selection, body: "Sent with an old version" }, document.version - 1);
    assert.deepEqual([result()?.ok, result()?.kind], [true, "create"]);
    assert.ok(threadWith(document.getText(), "Sent with an old version"));
    // A message meant for another document is dropped.
    await settled(document);
    text = document.getText();
    await sendPreviewMessageForTests({
      type: "previewCommentCreate", documentId: "file:///elsewhere.md", revision: document.version,
      requestId: getActivePreviewForTests()?.requestId, selection, body: "Wrong document",
    });
    assert.equal(document.getText(), text);

    // Delete takes the thread block and its markers with it.
    for (const thread of threadsIn(document.getText())) {
      outcome = await act(document, "previewCommentDelete", { threadId: thread.id });
      assert.deepEqual([outcome.ok, outcome.kind], [true, "delete"]);
    }
    assert.equal(document.getText().includes("COMMENT:"), false, "no marker or block is left");
    await waitFor("no thread to be shown", () => getActivePreviewForTests()?.comments.last?.length === 0);
    assert.equal(fs.existsSync(sidecarPath), false);

    await commentOnCode(document, filePath);

    // Threads still in a comments file are shown, and move or go one at a time.
    // @tests_req SwRS-MDOKFSTUDIO-REVIEW-049#S1
    // @tests_req SwRS-MDOKFSTUDIO-REVIEW-049#S2
    // @tests_req SwRS-MDOKFSTUDIO-REVIEW-049#S3
    const whole = new vscode.WorkspaceEdit();
    whole.replace(document.uri, new vscode.Range(0, 0, document.lineCount, 0), ORIGINAL);
    await vscode.workspace.applyEdit(whole);
    await document.save();
    const jsonThread = (id: string, quote: string) => ({
      id,
      anchor: { line: lineOf(document!, quote), endLine: lineOf(document!, quote), quote, prefix: "The ", suffix: " paragraph." },
      resolved: false,
      createdAt: "2026-01-02T03:04:05.000Z",
      comments: [{ id: `c_${id.slice(2)}`, author: "Lin", createdAt: "2026-01-02T03:04:05.000Z", body: `About ${quote}` }],
    });
    const writeSidecar = (threads: unknown[]) =>
      fs.writeFileSync(sidecarPath, `${JSON.stringify({ version: 1, document: "notes.md", threads }, null, 2)}\n`);
    const ids = () => readThreads(sidecarPath).map((thread) => thread.id);
    const postedFromFile = () =>
      (getActivePreviewForTests()?.comments.last ?? []).filter((thread) => thread.source === "json").map((thread) => thread.id);
    writeSidecar([jsonThread("t_000000a1", "first"), jsonThread("t_000000a2", "second"), jsonThread("t_000000a3", "third")]);
    await waitFor("the threads of the comments file", () => postedFromFile().length === 3);

    outcome = await act(document, "previewCommentReply", { threadId: "t_000000a1", body: "Moved by a reply" });
    assert.equal(outcome.ok, true);
    assert.deepEqual(threadsIn(document.getText()).map((thread) => [thread.id, thread.messages.map((message) => message.body)]),
      [["t_000000a1", ["About first", "Moved by a reply"]]]);
    assert.deepEqual(ids(), ["t_000000a2", "t_000000a3"], "removed from the file once the document holds it");
    assert.equal(document.isDirty, true);
    assert.equal(fs.readFileSync(filePath, "utf8"), ORIGINAL, "the document is not saved");
    outcome = await act(document, "previewCommentResolve", { threadId: "t_000000a2", resolved: true });
    assert.equal(outcome.ok, true);
    assert.equal(threadsIn(document.getText()).find((thread) => thread.id === "t_000000a2")?.resolved, true);
    assert.deepEqual(ids(), ["t_000000a3"]);

    text = document.getText();
    outcome = await act(document, "previewCommentDelete", { threadId: "t_000000a3" });
    assert.deepEqual([outcome.ok, outcome.kind], [true, "delete"]);
    assert.equal(document.getText(), text, "a delete of a file thread leaves the document alone");
    assert.deepEqual(ids(), [], "the file stays, with an empty list");

    // Two deletes sent together: the queue of the file keeps both.
    // @tests_req SwRS-MDOKFSTUDIO-REVIEW-079#S1
    writeSidecar([jsonThread("t_000000b1", "first"), jsonThread("t_000000b2", "second"), jsonThread("t_000000b3", "third")]);
    await waitFor("the new threads of the file", () => postedFromFile().length === 3);
    await settled(document);
    await Promise.all([
      send("previewCommentDelete", { threadId: "t_000000b1" }),
      send("previewCommentDelete", { threadId: "t_000000b2" }),
    ]);
    assert.deepEqual(ids(), ["t_000000b3"], "two quick changes of the file must both be saved");

    // Our own writes do not make the page re-post: wait for the watcher, count stays.
    await pause(1200);
    const posts = getActivePreviewForTests()?.comments.posts ?? 0;
    await pause(800);
    assert.equal(getActivePreviewForTests()?.comments.posts, posts, "the echo of our own write is skipped");

    // A comments file with unsaved changes in an editor is not overwritten, and nothing moves.
    const sidecarBytes = fs.readFileSync(sidecarPath, "utf8");
    const sidecarDocument = await vscode.workspace.openTextDocument(vscode.Uri.file(sidecarPath));
    const sidecarEditor = await vscode.window.showTextDocument(sidecarDocument, vscode.ViewColumn.Two);
    await sidecarEditor.edit((builder) => builder.insert(new vscode.Position(0, 0), " "));
    assert.equal(sidecarDocument.isDirty, true);
    outcome = await act(document, "previewCommentReply", { threadId: "t_000000b3", body: "Blocked" });
    assert.equal(outcome.ok, false);
    assert.match(outcome.reason ?? "", /unsaved changes/u);
    assert.equal(document.getText(), text);
    assert.equal(fs.readFileSync(sidecarPath, "utf8"), sidecarBytes);
    await vscode.window.showTextDocument(sidecarDocument, vscode.ViewColumn.Two);
    await vscode.commands.executeCommand("workbench.action.files.revert");
    await vscode.commands.executeCommand("workbench.action.closeActiveEditor");

    // An existing file that is not valid is never overwritten.
    for (const invalid of [
      "{ not json",
      JSON.stringify({ version: 1, document: "notes.md", threads: [jsonThread("t_000000c1", "third"), { id: "t_bad" }] }),
    ]) {
      fs.writeFileSync(sidecarPath, invalid);
      for (const [type, fields] of [
        ["previewCommentReply", { threadId: "t_000000c1", body: "Would overwrite" }],
        ["previewCommentDelete", { threadId: "t_000000c1" }],
      ] as const) {
        outcome = await act(document, type, fields);
        assert.equal(outcome.ok, false, "the page is told, so it keeps the typed text");
        assert.match(outcome.reason ?? "", /not valid/u);
      }
      assert.equal(fs.readFileSync(sidecarPath, "utf8"), invalid);
      assert.equal(document.getText(), text);
    }
    fs.rmSync(sidecarPath);

    // A workspace value overrides the user value (the setting is declared per resource).
    const authorOf = async (body: string): Promise<string> => {
      const line = lineOf(document!, "The third paragraph.");
      assert.equal((await act(document!, "previewCommentCreate", { selection: { kind: "block", line, endLine: line }, body })).ok, true);
      return threadWith(document!.getText(), body)!.messages[0]!.author;
    };
    await settings.update("authorName", "Workspace Alias", vscode.ConfigurationTarget.Workspace);
    assert.equal(await authorOf("Workspace author"), "Workspace Alias");
    await settings.update("authorName", undefined, vscode.ConfigurationTarget.Workspace);

    // Without the setting, the Git user name or the OS user name is stored (never empty).
    await settings.update("authorName", undefined, vscode.ConfigurationTarget.Global);
    assert.ok((await authorOf("Anonymous or OS")).length > 0);
    assert.equal(fs.existsSync(sidecarPath), false, "a new comment never creates a comments file");
    // repairOnSave needs no preview; its files.save and undo act on the focused editor group, and a
    // webview reports its focus late: it can take the group back after showTextDocument.
    disposeActivePreviewForTests();
    await previewGroupUnlocksSettledForTests();
    await repairOnSave(extensionRoot);
  } finally {
    await settings.update("authorName", undefined, vscode.ConfigurationTarget.Workspace).then(undefined, () => undefined);
    await settings.update("authorName", originalAuthor, vscode.ConfigurationTarget.Global);
    if (document?.isDirty) {
      await showSource();
      await vscode.commands.executeCommand("workbench.action.files.revert");
    }
    disposeActivePreviewForTests();
    await vscode.commands.executeCommand("workbench.action.closeAllEditors");
    fs.rmSync(directory, { recursive: true, force: true });
  }
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-048#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-058#S2
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-060#S1
/**
 * A thread on a passage of a code block: markers around the block and a target element, the code left
 * as it was. The page is told where the passage is after an edit above it, then that it is not found.
 */
async function commentOnCode(document: vscode.TextDocument, filePath: string): Promise<void> {
  const fence = "```py\nfirst = 1\nanswer = 42\n```";
  const edit = async (from: string, to: string): Promise<void> => {
    const change = new vscode.WorkspaceEdit();
    const start = document.getText().indexOf(from);
    assert.ok(start >= 0, `the document holds "${from}"`);
    change.replace(document.uri,
      new vscode.Range(document.positionAt(start), document.positionAt(start + from.length)), to);
    assert.equal(await vscode.workspace.applyEdit(change), true);
  };
  const posted = () => getActivePreviewForTests()?.comments.last?.[0];
  const passage = () => posted()?.target as { from?: number; to?: number } | undefined;
  await edit(document.getText(), `# Notes\n\n${fence}\n`);
  const outcome = await act(document, "previewCommentCreate", {
    selection: { kind: "block", line: 3, endLine: 6 },
    target: { kind: "code", block: 1, start: { line: 2, column: 1 }, end: { line: 2, column: 6 }, text: "answer" },
    body: "Why this value?",
  });
  assert.deepEqual([outcome.ok, outcome.kind], [true, "create"]);
  assert.equal(await document.save(), true);
  const saved = fs.readFileSync(filePath, "utf8").replace(/\r\n/gu, "\n");
  // A create result carries no thread ID: the document does.
  const id = threadsIn(saved)[0]!.id;
  assert.ok(saved.includes(`<!-- COMMENT:${id}:start -->\n`), "the start marker stands before the block");
  assert.ok(saved.includes(fence), "the code is unchanged");
  assert.ok(saved.includes('<target kind="code" block="1" start="2:1" end="2:6">\nanswer\n</target>'), saved);
  await waitFor("the passage to be found", () => passage()?.from === 10 && passage()?.to === 16);

  await edit("first = 1", "# a new first line\nfirst = 1");
  await waitFor("the passage to be found lower", () => passage()?.from === 29 && passage()?.to === 35);
  await edit("answer = 42", "reply = 42");
  await waitFor("the passage not to be found", () => posted()?.targetNotFound === true);
  assert.equal(passage()?.from, undefined);

  assert.equal((await act(document, "previewCommentDelete", { threadId: id })).ok, true);
  assert.equal(document.getText().includes("COMMENT:"), false);
  await waitFor("no thread to be shown", () => getActivePreviewForTests()?.comments.last?.length === 0);
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-055#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-055#S2
/**
 * A start marker the old planner wrote before a heading moves after its `#` marks when the dirty
 * document is saved: the file on disk holds the repair, the editor is not dirty after the save, and
 * one Undo brings the old marker back. A document with no misplaced marker is saved as typed.
 */
async function repairOnSave(extensionRoot: string): Promise<void> {
  const start = "<!-- COMMENT:t_1a2b3c4d:start -->";
  const end = "<!-- COMMENT:t_1a2b3c4d:end -->";
  const block = "<!-- COMMENT:t_1a2b3c4d:thread\n<comment id=\"c_1\" name=\"Ada\" date=\"2026-12-03T13:00:00.000Z\">\nwhy?\n</comment>\n-->";
  const old = `Scanner output.${start}\n\n## Title here${end}\n\n${block}\n`;
  const repaired = `Scanner output.\n\n## ${start}Title here${end}\n\n${block}\n`;
  const directory = fs.mkdtempSync(path.join(extensionRoot, "test", "integration", "fixtures", "comment-repair-"));
  try {
    for (const [name, text, expected, moved] of [
      ["old.md", old, repaired, true],
      ["clean.md", repaired, repaired, false],
    ] as const) {
      const filePath = path.join(directory, name);
      fs.writeFileSync(filePath, text);
      const document = await vscode.workspace.openTextDocument(vscode.Uri.file(filePath));
      const editor = await vscode.window.showTextDocument(document, vscode.ViewColumn.One);
      await editor.edit((edit) => edit.insert(new vscode.Position(document.lineCount - 1, 0), "Added.\n"));
      assert.equal(document.isDirty, true);
      await vscode.commands.executeCommand("workbench.action.files.save");
      await waitFor("the save to finish", () => !document.isDirty);
      assert.equal(fs.readFileSync(filePath, "utf8"), `${expected}Added.\n`, `${name}: the file holds the repair`);
      assert.equal(document.getText(), `${expected}Added.\n`);
      if (moved) {
        await vscode.commands.executeCommand("undo");
        assert.equal(document.getText(), `${old}Added.\n`, "one Undo brings the old marker back");
        await vscode.commands.executeCommand("workbench.action.files.revert");
      }
      await vscode.commands.executeCommand("workbench.action.closeActiveEditor");
    }
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
}

// @tests_req SwRS-MDOKFSTUDIO-TRUST-001#S2
// @tests_req SwRS-MDOKFSTUDIO-TRUST-003#S1
/** A preview in Restricted Mode offers comments and writes them into the document, like a trusted one. */
export async function runUntrusted(
  preview: NonNullable<ReturnType<typeof getActivePreviewForTests>>,
  document: vscode.TextDocument,
): Promise<void> {
  assert.match(preview.html, /"commentsEnabled":true/u, "Restricted Mode offers the Comment button");
  const sidecar = path.join(path.dirname(document.uri.fsPath), `${path.basename(document.uri.fsPath, ".md")}.comments.json`);
  assert.equal(fs.existsSync(sidecar), false);
  const onDisk = fs.readFileSync(document.uri.fsPath, "utf8");
  try {
    let outcome = await act(document, "previewCommentCreate",
      { selection: { kind: "block", line: 1, endLine: 1 }, body: "Written in Restricted Mode" });
    assert.equal(outcome.ok, true);
    const threadId = threadWith(document.getText(), "Written in Restricted Mode")!.id;
    // Reply, resolve and delete are written in Restricted Mode too.
    outcome = await act(document, "previewCommentReply", { threadId, body: "Reply in Restricted Mode" });
    assert.equal(outcome.ok, true);
    assert.deepEqual(threadsIn(document.getText())[0]!.messages.map((message) => message.body),
      ["Written in Restricted Mode", "Reply in Restricted Mode"]);
    await act(document, "previewCommentResolve", { threadId, resolved: true });
    assert.equal(threadsIn(document.getText())[0]!.resolved, true);
    outcome = await act(document, "previewCommentDelete", { threadId });
    assert.equal(outcome.ok, true);
    assert.deepEqual(threadsIn(document.getText()), []);
    assert.equal(fs.existsSync(sidecar), false, "no comments file is written");
    assert.equal(fs.readFileSync(document.uri.fsPath, "utf8"), onDisk, "and the document is not saved");
  } finally {
    // The earlier steps undid their changes: the file on disk is the text to go back to.
    await vscode.window.showTextDocument(document, vscode.ViewColumn.One);
    await vscode.commands.executeCommand("workbench.action.files.revert");
  }
}
