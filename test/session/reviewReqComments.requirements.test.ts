/**
 * The comments controller on the host side (requirements REVIEW-016, REVIEW-064, REVIEW-122,
 * REVIEW-123, REVIEW-124, REVIEW-127, REVIEW-128, REVIEW-129): the sidecar reads, writes, anchors
 * and moves, against an in-memory file system and a stub preview.
 */

import * as assert from "node:assert/strict";
import { test } from "node:test";

import { readThreadSource } from "../../src/core/comments/inFileSource";
import {
  DOCUMENT, DOCUMENT_ID, results, setup, SIDECAR, sidecarOf, thread, threadsOf, w, type Setup,
} from "./commentHarness";

const MIB = 1024 * 1024;

/** A create message for the whole first line of the open document. */
const createLine = (revision: unknown) =>
  ({ selection: { kind: "block", line: 1, endLine: 1 }, body: "Hello", revision });

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-008#S7
test("a read of the comments file that a newer read overtook posts nothing", async () => {
  const s = setup();
  s.files.set(DOCUMENT, "a needle here\n");
  s.files.set(SIDECAR, sidecarOf("a.md", [thread("t_old", 1)]));
  const preview = s.preview();
  const post = (s.controller as any).post.bind(s.controller) as (value: unknown) => Promise<void>;

  // The first read stops at readFile; the file changes; the second read runs to the end.
  let release!: (data: Uint8Array) => void;
  const held = new Promise<Uint8Array>((resolve) => { release = resolve; });
  const oldBytes = new TextEncoder().encode(s.files.get(SIDECAR)!);
  let first = true;
  s.hooks.readFile = (path) => {
    if (path !== SIDECAR || !first) return undefined;
    first = false;
    return held;
  };
  const older = post(preview);
  s.files.set(SIDECAR, sidecarOf("a.md", [thread("t_new", 1)]));
  await post(preview);
  assert.equal(s.posted.length, 1, "the newer read posted");
  assert.deepEqual(threadsOf(s.posted[0]!).map((value) => value.id), ["t_new"]);
  release(oldBytes);
  await older;
  assert.equal(s.posted.length, 1, "nothing from the older read");

  // A single read posts its result.
  const single = setup();
  single.files.set(DOCUMENT, "a needle here\n");
  single.files.set(SIDECAR, sidecarOf("a.md", [thread("t_one", 1)]));
  await (single.controller as any).post(single.preview());
  assert.equal(single.posted.length, 1);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-008#S3
test("a preview of a document that is not a file posts nothing, a saved one posts its threads", async () => {
  const s = setup();
  s.files.set(DOCUMENT, "a needle here\n");
  s.files.set(SIDECAR, sidecarOf("a.md", [thread("t1", 1)]));
  const post = (s.controller as any).post.bind(s.controller) as (value: unknown) => Promise<void>;
  for (const documentUri of ["untitled:Untitled-1", "vscode-vfs://github/owner/repository/a.md"]) {
    await post(s.preview({ documentUri }));
    assert.deepEqual(s.posted, [], documentUri);
  }
  const saved = s.preview();
  await post(saved);
  assert.deepEqual(threadsOf(s.posted.at(-1)!).map((value) => value.id), ["t1"]);
  s.controller.clear(saved);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-015#S5
test("a comment for a document that is not a file is refused with 'save the document first.'", async () => {
  const s = setup();
  const document = s.openDocument("x\n");

  const untitled = s.preview({ documentUri: "untitled:Untitled-1" });
  await s.send("previewCommentCreate", createLine(document.revision), untitled);
  assert.deepEqual(results(s), [[false, "save the document first."]]);
  assert.equal(document.getText(), "x\n", "nothing is written");
  assert.deepEqual(s.writes, []);
  assert.deepEqual(s.warnings, ["Could not save the comment: save the document first."]);

  const saved = s.preview();
  await s.send("previewCommentCreate", createLine(document.revision), saved);
  assert.equal(results(s).at(-1)![0], true);
  assert.match(document.getText(), /COMMENT:t_[0-9a-f]{8}:thread/u, "a saved file gets its comment");
});

// The perf-547 measure reads this probe (`authorWait`); the stub preview starts without the field.
test("the probe holds how long each comment write waited for the Git user name, and none with the setting", async () => {
  const s = setup();
  const { host } = (s.controller as any).manager;
  const preview = s.preview();
  const create = async (): Promise<string> => {
    const document = s.openDocument("x\n");
    await s.send("previewCommentCreate", createLine(document.revision), preview);
    return (await readThreadSource(document.getText())).threads.at(-1)!.comments[0]!.author;
  };

  host.vcs.userName = () => new Promise((resolve) => setTimeout(() => resolve("Slow Git"), 40));
  assert.equal(await create(), "Slow Git");
  host.vcs.userName = async () => { throw new Error("no Git"); };
  assert.equal(await create(), "Os Name");
  const waits: number[] = [...preview.probe.authorWaitsMs];
  assert.equal(waits.length, 2, "one sample per write, a failed read included");
  assert.ok(waits[0]! >= 25, `the write waited for the slow read: ${waits[0]} ms`);

  host.settings = { section: () => ({ get: (key: string, fallback: unknown) => key === "authorName" ? "Alias" : fallback }) };
  assert.equal(await create(), "Alias");
  assert.deepEqual(preview.probe.authorWaitsMs, waits, "the setting never asks Git");
  s.controller.clear(preview);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-019#S8
test("a document without unsaved changes that changes drops the followed lines, a dirty one shifts them", () => {
  const s = setup();
  const view = () => ({ diskHash: "h", threads: [thread("t1", 4)], orphaned: new Set<string>() });
  const dirty = s.preview();
  dirty.comments.view = view();
  const clean = s.preview();
  clean.comments.view = view();
  const change = (isDirty: boolean) => ({
    document: { id: `file://${DOCUMENT}`, isDirty },
    changes: [{ start: 0, length: 0, startLine: 0, endLine: 0, text: "new line\n" }],
  });

  s.controller.shiftForEdits(change(true) as never);
  assert.equal(dirty.comments.view.threads[0].anchor.line, 5, "the line is shifted in memory");

  clean.comments.view = view();
  s.previews.splice(0, 1);
  s.controller.shiftForEdits(change(false) as never);
  assert.equal(clean.comments.view, undefined, "the lines are dropped: the threads are checked again against the text");
  s.controller.clear(dirty);
  s.controller.clear(clean);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-022#S6
test("a closed document over 8 MiB is not searched: the stored lines are posted", async () => {
  const quoted = thread("t1", 3, "gone quote");
  const bodyText = "first\nsecond\nthird\n";

  const large = setup();
  large.files.set(DOCUMENT, bodyText);
  large.sizes.set(DOCUMENT, 8 * MIB + 1);
  large.files.set(SIDECAR, sidecarOf("a.md", [quoted]));
  await (large.controller as any).post(large.preview());
  assert.equal(threadsOf(large.posted[0]!)[0]!.anchor.line, 3, "the stored line");
  assert.equal(threadsOf(large.posted[0]!)[0]!.orphaned, false, "not orphaned: the quote was never searched");

  // The same text under the limit is searched, and the missing quote orphans the thread.
  const small = setup();
  small.files.set(DOCUMENT, bodyText);
  small.files.set(SIDECAR, sidecarOf("a.md", [quoted]));
  await (small.controller as any).post(small.preview());
  assert.equal(threadsOf(small.posted[0]!)[0]!.orphaned, true);

  // An open document of the same size: the open text is used, whatever its size.
  const opened = setup();
  opened.files.set(DOCUMENT, "unrelated\n");
  opened.sizes.set(DOCUMENT, 8 * MIB + 1);
  opened.open.set(`file://${DOCUMENT}`, { path: DOCUMENT, isDirty: false, getText: () => "gone quote is here now\n" });
  opened.files.set(SIDECAR, sidecarOf("a.md", [quoted]));
  await (opened.controller as any).post(opened.preview());
  assert.equal(threadsOf(opened.posted[0]!)[0]!.anchor.line, 1, "re-anchored on the open text");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-023#S4
test("a comments file that names another document stays where it is, without a warning", async () => {
  const other = setup();
  other.files.set(w("move-me.comments.json"), sidecarOf("other.md", [thread("t1", 1)]));
  other.files.set(w("moved.md"), "x\n");
  await other.controller.moveSidecars([{ oldPath: w("move-me.md"), newPath: w("moved.md"), local: true }]);
  assert.deepEqual(other.renames, []);
  assert.deepEqual(other.warnings, []);
  assert.ok(other.files.has(w("move-me.comments.json")));
  assert.equal(other.files.has(w("moved.comments.json")), false);

  // Its own document: the file moves and names the new document.
  const own = setup();
  own.files.set(w("move-me.comments.json"), sidecarOf("move-me.md", [thread("t1", 1)]));
  own.files.set(w("moved.md"), "x\n");
  await own.controller.moveSidecars([{ oldPath: w("move-me.md"), newPath: w("moved.md"), local: true }]);
  assert.deepEqual(own.renames, [[w("move-me.comments.json"), w("moved.comments.json")]]);
  assert.match(own.files.get(w("moved.comments.json"))!, /"document": "moved\.md"/u);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-023#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-023#S5
test("a renamed document takes its comments file along and names itself in it", async () => {
  const s = setup();
  s.files.set(w("move-me.comments.json"), sidecarOf("move-me.md", [thread("t1", 1)]));
  s.files.set(w("moved.md"), "x\n");
  await s.controller.moveSidecars([{ oldPath: w("move-me.md"), newPath: w("moved.md"), local: true }]);
  assert.deepEqual(s.renames, [[w("move-me.comments.json"), w("moved.comments.json")]]);
  assert.match(s.files.get(w("moved.comments.json"))!, /"document": "moved\.md"/u);
  assert.match(s.files.get(w("moved.comments.json"))!, /"id": "t1"/u);
  assert.deepEqual(s.warnings, []);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-023#S2
test("a document moved to another folder takes its comments file there", async () => {
  const s = setup();
  s.files.set(w("move-me.comments.json"), sidecarOf("move-me.md", [thread("t1", 1)]));
  s.files.set(w("archive/move-me.md"), "x\n");
  await s.controller.moveSidecars([{ oldPath: w("move-me.md"), newPath: w("archive/move-me.md"), local: true }]);
  assert.deepEqual(s.renames, [[w("move-me.comments.json"), w("archive/move-me.comments.json")]]);
  assert.equal(s.files.has(w("move-me.comments.json")), false);
  assert.match(s.files.get(w("archive/move-me.comments.json"))!, /"id": "t1"/u);
  assert.deepEqual(s.warnings, []);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-023#S6
test("a folder, a comments file itself and a file that is not local move no comments file", async () => {
  const s = setup();
  s.files.set(w("dir.comments.json"), sidecarOf("dir", [thread("t1", 1)]));
  s.files.set(w("x.comments.json"), sidecarOf("x.comments.json", [thread("t1", 1)]));
  s.files.set(w("remote.comments.json"), sidecarOf("remote.md", [thread("t1", 1)]));
  s.directories.add(w("dir-renamed"));

  await s.controller.moveSidecars([
    { oldPath: w("dir"), newPath: w("dir-renamed"), local: true },
    { oldPath: w("x.comments.json"), newPath: w("y.comments.json"), local: true },
    { oldPath: w("remote.md"), newPath: w("remote2.md"), local: false },
  ]);
  assert.deepEqual(s.renames, []);
  assert.deepEqual(s.warnings, []);
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-003#S1
test("a comment of a standalone file or in Restricted Mode is written into the document", async () => {
  const s = setup();
  const document = s.openDocument("x\n");
  await s.send("previewCommentCreate", createLine(document.revision), s.preview({ restrictedReads: true }));
  const first = document.getText();
  assert.match(first, /COMMENT:t_[0-9a-f]{8}:thread/u);

  const other = s.openDocument("x\n");
  await s.send("previewCommentCreate", createLine(other.revision),
    s.preview({ restrictedReads: true, workspaceFolder: { path: "/ws" } }));
  assert.match(other.getText(), /COMMENT:t_[0-9a-f]{8}:thread/u);
  assert.deepEqual(results(s), [[true, undefined], [true, undefined]]);
  assert.deepEqual(s.warnings, []);
  assert.deepEqual(s.writes, [], "no file is written");
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-003#S1
test("a reply, a resolve and a delete of a Restricted Mode preview change the document or the comments file", async () => {
  const s = setup();
  const document = s.openDocument("needle\n");
  s.files.set(SIDECAR, sidecarOf("a.md", [thread("t_one", 1), thread("t_two", 1)]));
  const preview = s.preview({ restrictedReads: true });
  const stored = (): Array<Record<string, any>> => JSON.parse(s.files.get(SIDECAR)!).threads;

  await s.send("previewCommentReply", { threadId: "t_one", body: "Reply" }, preview);
  assert.match(document.getText(), /Reply\n<\/comment>/u, "the thread moved into the document with the reply");
  assert.deepEqual(stored().map((value) => value.id), ["t_two"]);
  await s.send("previewCommentResolve", { threadId: "t_one", resolved: true }, preview);
  assert.match(document.getText(), /COMMENT:t_one:thread resolved/u);
  await s.send("previewCommentDelete", { threadId: "t_two" }, preview);
  assert.equal(stored().length, 0, "the delete is written");
  assert.deepEqual(results(s).map(([ok]) => ok), [true, true, true]);
  assert.deepEqual(s.warnings, []);
  s.controller.clear(preview);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-008#S9
test("switching the sidecar and clearing a preview release the watcher and its three subscriptions", async () => {
  const s = setup();
  s.files.set(DOCUMENT, "a needle here\n");
  s.files.set(w("b.md"), "b needle here\n");
  const preview = s.preview();
  const post = (s.controller as any).post.bind(s.controller) as (value: unknown) => Promise<void>;
  await post(preview);
  assert.deepEqual(s.watching, { watchers: 1, subscriptions: 3 });

  // The same sidecar again keeps the watch; another document replaces it without growth.
  await post(preview);
  assert.deepEqual(s.watching, { watchers: 1, subscriptions: 3 });
  for (let round = 0; round < 5; round += 1) {
    const document = round % 2 === 0 ? w("b.md") : DOCUMENT;
    preview.stage = { ...preview.stage, activeDocumentPath: document, activeDocumentIdentity: `file://${document}` };
    await post(preview);
    assert.deepEqual(s.watching, { watchers: 1, subscriptions: 3 }, `after switch ${round}`);
  }

  s.controller.clear(preview);
  assert.deepEqual(s.watching, { watchers: 0, subscriptions: 0 });
  s.controller.clear(preview);
  assert.deepEqual(s.watching, { watchers: 0, subscriptions: 0 }, "clearing twice is harmless");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-008#S4
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-008#S8
test("a busy or denied read of the comments file posts no empty list", async () => {
  const s = setup();
  s.files.set(DOCUMENT, "a needle here\n");
  s.files.set(SIDECAR, sidecarOf("a.md", [thread("t1", 1)]));
  const preview = s.preview();
  const post = (s.controller as any).post.bind(s.controller) as (value: unknown) => Promise<void>;
  const lists = (): Array<Record<string, any>> => s.posted.filter((message) => message.type === "previewComments");
  const lastList = (): Record<string, any> => lists().at(-1)!;
  await post(preview);
  assert.deepEqual(threadsOf(lastList()).map((value) => [value.id, value.resolved]), [["t1", false]]);

  // The comments file is resolved by another writer: the controller posts the resolved thread.
  s.files.set(SIDECAR, sidecarOf("a.md", [{ ...thread("t1", 1), resolved: true }]));
  await post(preview);
  assert.deepEqual(threadsOf(lastList()).map((value) => [value.id, value.resolved]), [["t1", true]]);

  // The next post (the watcher event) cannot read the file this once: busy, not missing. A failed read could close the popover; the host must not post it as an empty list.
  s.hooks.readFile = (path) => {
    if (path !== SIDECAR) return undefined;
    s.hooks.readFile = undefined;
    return Promise.reject(Object.assign(new Error("resource busy"), { code: "EBUSY" }));
  };
  await post(preview);
  await post(preview);

  // The page closes an open popover when a post lists no thread: no post may.
  assert.ok(lists().every((message) => threadsOf(message).length > 0), "no post lists zero threads");
  assert.deepEqual(threadsOf(lastList()).map((value) => [value.id, value.resolved]), [["t1", true]]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-008#S4
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-008#S8
test("a comments file that is really gone still clears the threads of the page", async () => {
  const s = setup();
  s.files.set(DOCUMENT, "a needle here\n");
  s.files.set(SIDECAR, sidecarOf("a.md", [thread("t1", 1)]));
  const preview = s.preview();
  const post = (s.controller as any).post.bind(s.controller) as (value: unknown) => Promise<void>;
  await post(preview);
  s.files.delete(SIDECAR);
  await post(preview);
  assert.deepEqual(threadsOf(s.posted.at(-1)!), [], "the page is told the threads are gone");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-008#S7
test("a post overtaken while it checks the anchors leaves the newer post free to show the new thread", async () => {
  const s = setup();
  const text = "a needle here\n\nanother line\n\nthe added thread quotes this text\n";
  s.files.set(DOCUMENT, text);
  s.files.set(SIDECAR, sidecarOf("a.md", [thread("t_old", 1)]));
  const preview = s.preview();
  const post = (s.controller as any).post.bind(s.controller) as (value: unknown) => Promise<void>;
  await post(preview);
  assert.deepEqual(threadsOf(s.posted.at(-1)!).map((value) => value.id), ["t_old"]);

  // A thread is added; the first post stops while it reads the document to check the anchors.
  s.files.set(SIDECAR, sidecarOf("a.md", [thread("t_old", 1), thread("t_new", 5, "added thread")]));
  let release!: (data: Uint8Array) => void;
  const held = new Promise<Uint8Array>((resolve) => { release = resolve; });
  let first = true;
  s.hooks.readFile = (path) => {
    if (path !== DOCUMENT || !first) return undefined;
    first = false;
    return held;
  };
  const older = post(preview);
  // Let the first post read the comments file and reach the document read.
  for (let round = 0; round < 20 && first; round += 1) await new Promise<void>((resolve) => setImmediate(resolve));
  assert.equal(first, false, "the first post waits on the document read");
  await post(preview);
  release(new TextEncoder().encode(text));
  await older;
  assert.deepEqual(threadsOf(s.posted.at(-1)!).map((value) => [value.id, value.anchor.line, value.orphaned]),
    [["t_old", 1, false], ["t_new", 5, false]], "the newer post shows the added thread");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-019#S8
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-022#S5
test("a clean document that changes is checked again even when the comments file did not change", async () => {
  const s = setup();
  s.files.set(DOCUMENT, "first\n\nsee the needle\n");
  s.files.set(SIDECAR, sidecarOf("a.md", [thread("t1", 3)]));
  const preview = s.preview();
  const post = (s.controller as any).post.bind(s.controller) as (value: unknown) => Promise<void>;
  await post(preview);
  assert.equal(threadsOf(s.posted.at(-1)!)[0]!.anchor.line, 3);

  // The document is reloaded from disk with two lines more at the top; the comments file stays the same.
  s.files.set(DOCUMENT, "added\n\nfirst\n\nsee the needle\n");
  s.controller.shiftForEdits({
    document: { id: `file://${DOCUMENT}`, isDirty: false },
    changes: [{ start: 0, length: 0, startLine: 0, endLine: 0, text: "added\n\n" }],
  } as never);
  assert.equal(preview.comments.view, undefined, "the followed lines are dropped");
  await post(preview);
  assert.equal(threadsOf(s.posted.at(-1)!)[0]!.anchor.line, 5, "the page gets the line of the needle in the new text");
  assert.notEqual(preview.comments.view, undefined, "the followed lines are rebuilt, later edits shift them again");
  s.controller.clear(preview);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-019#S8
test("an undo or a redo shifts the followed lines and marks every thread to be checked again", () => {
  const s = setup();
  const view = () => ({ diskHash: "h", threads: [thread("t1", 4)], orphaned: new Set<string>(["t2"]) });
  const preview = s.preview();
  for (const reason of ["undo", "redo"] as const) {
    preview.comments.view = view();
    s.controller.shiftForEdits({
      document: { id: `file://${DOCUMENT}`, isDirty: true },
      changes: [{ start: 0, length: 0, startLine: 0, endLine: 0, text: "new line\n" }],
      reason,
    } as never);
    assert.equal(preview.comments.view?.recheck, true, `a ${reason} marks the threads to be checked again`);
    assert.equal(preview.comments.view?.threads[0]!.anchor.line, 5, `a ${reason} keeps the lines followed in memory`);
  }
  s.controller.clear(preview);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-019#S8
test("an unrelated undo keeps a short-quote thread on its followed line, far beyond the search window", async () => {
  const s = setup();
  const body = Array.from({ length: 12 }, (_, index) => `filler ${index}`);
  const before = `${body.join("\n")}\nbeta\n`;
  const buffer = openBuffer(s, before);
  s.files.set(SIDECAR, sidecarOf("a.md", [thread("t1", 13, "beta")]));
  const preview = s.preview();
  const post = (s.controller as any).post.bind(s.controller) as (value: unknown) => Promise<void>;
  await post(preview);
  assert.equal(threadsOf(s.posted.at(-1)!)[0]!.anchor.line, 13);

  // 60 lines pasted above in memory: the thread follows to line 73, then an unrelated undo.
  const pasted = Array.from({ length: 60 }, (_, index) => `pasted ${index}`).join("\n");
  buffer.set(`${pasted}\n${before}`);
  const document = { id: `file://${DOCUMENT}`, isDirty: true };
  s.controller.shiftForEdits({
    document, changes: [{ start: 0, length: 0, startLine: 0, endLine: 0, text: `${pasted}\n` }],
  } as never);
  buffer.set(`${pasted}\n${before}\n`);
  s.controller.shiftForEdits({
    document, changes: [{ start: 0, length: 0, startLine: 73, endLine: 73, text: "" }], reason: "undo",
  } as never);
  await post(preview);
  const last = threadsOf(s.posted.at(-1)!)[0]!;
  assert.equal(last.orphaned, false, "the thread stays anchored");
  assert.equal(last.anchor.line, 73, "on the line followed in memory");
  s.controller.clear(preview);
});

/** An open, dirty buffer whose text and revision the test changes. */
function openBuffer(s: Setup, initial: string): { set(text: string): void } {
  let text = initial;
  let revision = 1;
  const document = { path: DOCUMENT, isDirty: true, getText: () => text, get revision() { return revision; } };
  s.open.set(`file://${DOCUMENT}`, document as never);
  return { set: (next) => { text = next; revision += 1; } };
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-008#S2
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-039#S2
test("an orphaned thread whose quote returns is posted again on its lines, nothing is written", async () => {
  const s = setup();
  const buffer = openBuffer(s, "first\n\nno such word here\n");
  const stored = sidecarOf("a.md", [thread("t1", 3, "a long enough quote to find again")]);
  s.files.set(SIDECAR, stored);
  const preview = s.preview();
  const post = (s.controller as any).post.bind(s.controller) as (value: unknown) => Promise<void>;
  await post(preview);
  assert.equal(threadsOf(s.posted.at(-1)!)[0]!.orphaned, true, "the quote is absent: orphaned");
  assert.deepEqual([threadsOf(s.posted.at(-1)!)[0]!.anchor.line, threadsOf(s.posted.at(-1)!)[0]!.anchor.endLine], [3, 3], "with its stored lines");

  buffer.set("first\n\nsome text\nwith a long enough quote to find again\n");
  await post(preview);
  const last = threadsOf(s.posted.at(-1)!)[0]!;
  assert.equal(last.orphaned, false, "the quote is back: the thread leaves the orphans");
  assert.equal(last.anchor.line, 4, "on the line where the quote is found");
  assert.equal(s.files.get(SIDECAR), stored, "the comments file is not written");
  assert.deepEqual(s.writes, []);
  s.controller.clear(preview);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-039#S3
test("a short quote that reappears outside the window stays orphaned", async () => {
  const s = setup();
  const filler = Array.from({ length: 80 }, (_, index) => `filler ${index}`).join("\n");
  const buffer = openBuffer(s, `${filler}\n`);
  s.files.set(SIDECAR, sidecarOf("a.md", [thread("t1", 2, "beta")]));
  const preview = s.preview();
  const post = (s.controller as any).post.bind(s.controller) as (value: unknown) => Promise<void>;
  await post(preview);
  assert.equal(threadsOf(s.posted.at(-1)!)[0]!.orphaned, true);

  buffer.set(`${filler}\nbeta\n`);
  await post(preview);
  assert.equal(threadsOf(s.posted.at(-1)!)[0]!.orphaned, true, "the short quote is too far from the stored line");
  s.controller.clear(preview);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-039#S4
test("without an orphaned thread a text change costs no extra check of the document", async () => {
  const s = setup();
  const buffer = openBuffer(s, "first\n\nsee the needle\n");
  s.files.set(SIDECAR, sidecarOf("a.md", [thread("t1", 3)]));
  const preview = s.preview();
  const post = (s.controller as any).post.bind(s.controller) as (value: unknown) => Promise<void>;
  await post(preview);
  assert.equal(threadsOf(s.posted.at(-1)!)[0]!.orphaned, false);

  // The text moves the quote two lines down without a change event: a check would find it there.
  buffer.set("added\n\nfirst\n\nsee the needle\n");
  await post(preview);
  assert.equal(preview.comments.view?.threads[0]!.anchor.line, 3, "the anchored thread only follows the edits");
  assert.equal(s.posted.length, 1, "nothing new to tell");
  s.controller.clear(preview);
});
