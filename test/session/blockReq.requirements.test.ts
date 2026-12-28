/**
 * Host side of the block editing requirements (BLOCK scope): the refusals, the failure answers, the
 * coalescing of autosaves and the pins of the block edit and source edit controllers. The real
 * `PreviewManager` runs over an in-memory document store, a scripted clipboard and a preview session
 * whose page is a recorder; every message goes through `handlePageMessage`, like a page message.
 */

import * as assert from "node:assert/strict";
import { test } from "node:test";

import { deferred, fixture, MARKDOWN, settle } from "./blockFixture";

/** The save of the second paragraph (source line 5) with the edited text. */
const SECOND = { editId: "e1", line: 5, endLine: 5, originalText: "Second paragraph.\n" };

// @tests_req SwRS-MDOKFSTUDIO-TRUST-003#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-034#S1
test("a restricted-reads preview opens, saves and cancels a block like a writable one", async () => {
  const restricted = fixture({ restrictedReads: true });
  await restricted.send("previewEditOpen", { editId: "e1", line: 5, endLine: 5 });
  assert.equal(restricted.of("previewEditSource")[0]!.originalText, "Second paragraph.\n");
  assert.equal(restricted.of("previewEditSource")[0]!.error, undefined);
  await restricted.send("previewEditSave", { ...SECOND, editedText: "Changed.\n" });
  assert.ok(restricted.document.getText().includes("Changed."), "Restricted Mode and a standalone file edit the document");
  assert.equal(restricted.applyCalls.length, 1);
  // The open's answer, then the `done` of the final save (this fixture renders nothing after the write): no error.
  assert.deepEqual(restricted.of("previewEditSource").map((answer) => answer.error), [undefined, undefined]);
  assert.deepEqual(restricted.of("previewEditSource").map((answer) => answer.done), [undefined, true]);

  const writable = fixture();
  await writable.send("previewEditOpen", { editId: "e1", line: 5, endLine: 5 });
  assert.equal(writable.of("previewEditSource")[0]!.originalText, "Second paragraph.\n");
  assert.equal(writable.of("previewEditSource")[0]!.error, undefined);
});

test("a restricted-reads preview and a writable one both post a flush request before a switch", async () => {
  for (const options of [{ restrictedReads: true }, {}]) {
  const writable = fixture(options);
  const original = writable.preview.postToPage.bind(writable.preview);
  writable.preview.postToPage = ((value: { type: string; flushId?: string }) => {
    if (value.type === "previewFlushEdit") {
      // The page answers the flush at once.
      queueMicrotask(() => writable.preview.edits.flushWaiters.get(value.flushId!)?.());
    }
    return original(value as never);
  }) as never;
  await writable.manager.edits.flushPageEdits(writable.preview);
  assert.equal(writable.of("previewFlushEdit").length, 1);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-033#S4
test("a page that never reported ready, or a disposed preview, gets no flush request before a switch", async () => {
  const unready = fixture();
  unready.preview.page.readyRequestId = undefined;
  const disposed = fixture();
  disposed.preview.disposed = true;
  for (const run of [unready, disposed]) {
    let switchGoesOn = false;
    void run.manager.edits.flushPageEdits(run.preview).then(() => { switchGoesOn = true; });
    await settle();
    assert.equal(switchGoesOn, true, "the switch goes on without waiting for an answer");
    assert.deepEqual(run.of("previewFlushEdit"), []);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-033#S8
test("a flushed save the host refuses warns that the text was not saved; another refused save does not", async () => {
  const refused = { line: 5, endLine: 7, originalText: "x\n", editedText: "y\n", final: true };
  const flushed = fixture();
  await flushed.send("previewEditSave", { editId: "e1", ...refused, flush: true });
  const reason = flushed.of("previewEditSource")[0]!.error as string;
  assert.equal(reason, "The preview is stale. Reopen the block before saving.");
  assert.equal(flushed.warnings.length, 1);
  const warning = flushed.warnings[0]!;
  assert.ok(warning.startsWith(
    "Markdown OKF-Schema Studio could not save the text you typed in the block at lines 5-7"), warning);
  assert.ok(warning.includes(reason), warning);
  assert.ok(warning.endsWith("That text was not saved."), warning);

  const plain = fixture();
  await plain.send("previewEditSave", { editId: "e1", ...refused });
  assert.equal(plain.of("previewEditSource")[0]!.error, reason, "the editor shows the reason");
  assert.deepEqual(plain.warnings, []);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-132#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-132#S2
test("the guard on the editor's scroll lasts until 750 ms after the autosave settled", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 1000 });
  const run = fixture();
  const held: Array<() => void> = [];
  run.preview.edits.heldApplies = held;
  await run.send("previewEditSave", { ...SECOND, editedText: "Pasted.\n", final: false });
  await settle();
  assert.equal(run.preview.scroll.ownEditUntil, Infinity, "the guard is on from the start of the autosave");
  held.shift()!();
  await settle();
  assert.equal(run.preview.edits.lock.pageEditorOpen, true, "the editor stays open");
  assert.equal(run.document.getText(), MARKDOWN.replace("Second paragraph.", "Pasted."), "the autosave is applied");
  assert.equal(run.preview.scroll.ownEditUntil, 1750);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-034#S2
test("an open or a first save that no longer fits the document is refused and holds nothing", async () => {
  const openStale = "The preview is stale. Refresh it before editing this block.";
  const saveStale = "The preview is stale. Reopen the block before saving.";
  const answersOf = (run: ReturnType<typeof fixture>) => run.of("previewEditSource").map((answer) => answer.error);

  const beyond = fixture();
  await beyond.send("previewEditOpen", { editId: "e1", line: 40, endLine: 41 });
  assert.deepEqual(answersOf(beyond), [openStale]);
  assert.equal(beyond.preview.edits.lock.pageEditorOpen, false, "no page editor is registered");

  const edited = fixture();
  edited.store.applyEdits(edited.document, [{ start: 0, end: 0, text: "New line.\n\n" }]);
  await edited.send("previewEditOpen", { editId: "e1", line: 5, endLine: 5 });
  assert.deepEqual(answersOf(edited), [openStale], "the document was edited after the last render");
  assert.equal(edited.preview.edits.lock.pageEditorOpen, false);

  const older = fixture();
  await older.send("previewEditOpen", { editId: "e1", line: 5, endLine: 5, requestId: 0 });
  assert.deepEqual(answersOf(older), ["The preview is out of date. Try again once it has refreshed."]);
  assert.equal(older.preview.edits.lock.pageEditorOpen, false);

  const other = fixture();
  await other.send("previewEditSave", { ...SECOND, originalText: "Not the current source", editedText: "y\n" });
  assert.deepEqual(answersOf(other), ["The source block changed while it was being edited."]);
  assert.equal(other.document.getText(), MARKDOWN, "nothing is written");

  const revision = fixture();
  revision.store.applyEdits(revision.document, [{ start: 0, end: 0, text: "New line.\n\n" }]);
  await revision.send("previewEditSave", { ...SECOND, editedText: "y\n" });
  assert.deepEqual(answersOf(revision), [saveStale], "the revision of the save no longer fits the document");
  assert.equal(revision.document.getText(), "New line.\n\n" + MARKDOWN);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-034#S2
test("a save or a cancel that does not name the held edit is refused and changes nothing", async () => {
  const cases: Array<[string, (run: ReturnType<typeof fixture>) => Record<string, unknown>]> = [
    ["editId", () => ({ editId: "e2" })],
    ["range", () => ({ line: 3, endLine: 3 })],
    ["end line", () => ({ endLine: 6 })],
    // A newer render of the document than the one the edit was held for.
    ["revision", (run) => {
      run.preview.stage = { ...run.preview.stage, activeDocumentRevision: run.document.revision } as never;
      return { revision: run.document.revision };
    }],
    ["original text", () => ({ originalText: "Other.\n" })],
  ];
  for (const type of ["previewEditSave", "previewEditCancel"]) {
    // A cancel is matched by the edit, the render and the range; it writes nothing from its text.
    for (const [name, change] of cases.filter(([name]) => type === "previewEditSave" || name !== "original text")) {
      const run = fixture();
      await run.send("previewEditSave", { ...SECOND, editedText: "One.\n", final: false });
      const held = run.document.getText();
      const text = type === "previewEditSave" ? { editedText: "Two.\n", final: false } : {};
      await run.send(type, { ...SECOND, ...text, ...change(run) });
      assert.equal(
        run.of("previewEditSource").at(-1)?.error,
        `The preview block edit is stale. Reopen the block before ${type === "previewEditSave" ? "saving" : "cancelling"}.`,
        `${type} ${name}`,
      );
      assert.equal(run.document.getText(), held, `${type} ${name}`);
      assert.ok(run.preview.edits.active, "the edit is still held");
    }
    // A message that names another document is dropped: no answer, no write.
    const elsewhere = fixture();
    await elsewhere.send("previewEditSave", { ...SECOND, editedText: "One.\n", final: false });
    const held = elsewhere.document.getText();
    const text = type === "previewEditSave" ? { editedText: "Two.\n", final: false } : {};
    await elsewhere.send(type, { ...SECOND, ...text, documentId: "file:///w/b.md" });
    assert.deepEqual(elsewhere.of("previewEditSource"), []);
    assert.equal(elsewhere.document.getText(), held);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-031#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-034#S1
test("the first autosave holds the block read from the document; the second save uses the held edit", async () => {
  const run = fixture();
  await run.send("previewEditSave", { ...SECOND, editedText: "One.\n", final: false });
  const held = run.preview.edits.active;
  assert.equal(held?.editId, "e1");
  assert.equal(held?.sourceStartOffset, MARKDOWN.indexOf("Second paragraph."), "the offset of the block");
  assert.equal(held?.originalText, "Second paragraph.\n", "the original text comes from the document");
  await run.send("previewEditSave", { ...SECOND, editedText: "Two.\n", final: false });
  assert.equal(run.preview.edits.active, held, "the same held edit");
  assert.deepEqual(run.of("previewEditSource"), [], "not read again: the document now differs from the original, no refusal");
  assert.equal(run.document.getText(), MARKDOWN.replace("Second paragraph.", "Two."), "the last written text was replaced");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-034#S2
test("a first save for lines or an insertion point that do not exist is refused as stale", async () => {
  const stale = "The preview is stale. Reopen the block before saving.";
  const lines = fixture();
  await lines.send("previewEditSave", { editId: "e1", line: 40, endLine: 41, originalText: "x\n", editedText: "y\n" });
  assert.equal(lines.of("previewEditSource")[0]!.error, stale);
  const insertion = fixture();
  await insertion.send("previewEditSave", {
    editId: "e2", line: 99, endLine: 99, insertAfterLine: 99, originalText: "", editedText: "New\n",
  });
  assert.equal(insertion.of("previewEditSource")[0]!.error, stale);
  assert.equal(lines.document.getText(), MARKDOWN);
  assert.equal(insertion.document.getText(), MARKDOWN);

  const valid = fixture();
  await valid.send("previewEditSave", { ...SECOND, editedText: "Second changed.\n", final: false });
  assert.deepEqual(valid.of("previewEditSource"), []);
  assert.equal(valid.preview.edits.active?.editId, "e1");
  assert.match(valid.document.getText(), /Second changed\./u);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-005#S8
// @tests_req SwRS-MDOKFSTUDIO-EDIT-005#S9
test("an open for a document that changed since the render is refused and registers no editor", async () => {
  const changed = fixture();
  await changed.store.applyEdits(changed.document, [{ start: 0, end: 0, text: "Intro\n\n" }]);
  await changed.send("previewEditOpen", { editId: "e1", line: 5, endLine: 5 });
  const answers = changed.of("previewEditSource");
  assert.equal(answers.length, 1);
  assert.equal(answers[0]!.error, "The preview is stale. Refresh it before editing this block.");
  assert.equal(changed.preview.edits.lock.pageEditorOpen, false);

  const lines = fixture();
  await lines.send("previewEditOpen", { editId: "e1", line: 50, endLine: 50 });
  assert.equal(lines.of("previewEditSource")[0]!.error, "The preview is stale. Refresh it before editing this block.");

  const current = fixture();
  await current.send("previewEditOpen", { editId: "e1", line: 5, endLine: 5 });
  const answer = current.of("previewEditSource")[0]!;
  assert.equal(answer.originalText, "Second paragraph.\n");
  assert.equal(current.of("previewEditSource")[0]!.originalText, "Second paragraph.\n");
  assert.deepEqual([answer.editId, answer.line, answer.endLine], ["e1", 5, 5]);
  assert.equal(current.preview.edits.lock.pageEditorOpen, true);

  const insertion = fixture();
  await insertion.send("previewEditOpen", { editId: "e2", line: 5, endLine: 5, insertAfterLine: 5 });
  const inserted = insertion.of("previewEditSource")[0]!;
  assert.equal(inserted.error, undefined);
  assert.deepEqual([inserted.originalText, inserted.insertAfterLine, inserted.line, inserted.endLine], ["", 5, 5, 5]);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-018#S8
test("an insertion open beyond the last line holds no editor; on the last line it sends the empty source", async () => {
  const beyond = fixture();
  await beyond.send("previewEditOpen", { editId: "e1", line: 6, endLine: 6, insertAfterLine: 6 });
  assert.equal(beyond.of("previewEditSource")[0]!.error, "The preview is stale. Refresh it before editing this block.");
  assert.equal(beyond.preview.edits.active, undefined, "no editor is registered");
  assert.equal(beyond.preview.edits.lock.pageEditorOpen, false);

  const last = fixture();
  await last.send("previewEditOpen", { editId: "e1", line: 5, endLine: 5, insertAfterLine: 5 });
  const answer = last.of("previewEditSource")[0]!;
  assert.deepEqual([answer.error, answer.originalText, answer.insertAfterLine], [undefined, "", 5]);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-009#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-009#S2
// @tests_req SwRS-MDOKFSTUDIO-EDIT-005#S9
test("a second open while the host holds an edit is refused", async () => {
  const held = fixture();
  await held.send("previewEditSave", { ...SECOND, editedText: "Second A.\n", final: false });
  assert.ok(held.preview.edits.active);
  await held.send("previewEditOpen", { editId: "e2", line: 3, endLine: 3 });
  const answers = held.of("previewEditSource");
  assert.equal(answers.length, 1);
  assert.equal(answers[0]!.error, "Another Markdown block is already being edited.");
  assert.equal(answers[0]!.editId, "e2");

  const free = fixture();
  await free.send("previewEditOpen", { editId: "e2", line: 3, endLine: 3 });
  assert.equal(free.of("previewEditSource")[0]!.originalText, "First paragraph.\n");
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-013#S3
// @tests_req SwRS-MDOKFSTUDIO-TRUST-013#S5
test("an open, save or cancel from an older page of a preview is answered with an error", async () => {
  const stale = "The preview changed while this block was being edited. Copy your text, then reopen the block.";
  const writable = fixture();
  const old = (type: string, extra: Record<string, unknown>) => writable.manager.handlePageMessage(
    writable.preview,
    { ...writable.message(type, extra), requestId: 0 },
  );
  await old("previewEditSave", { ...SECOND, editedText: "Changed.\n" });
  await old("previewEditCancel", { editId: "e1", line: 5, endLine: 5 });
  await old("previewEditOpen", { editId: "e1", line: 5, endLine: 5 });
  await settle();
  const errors = writable.of("previewEditSource").map((entry) => entry.error);
  assert.deepEqual(errors, [stale, stale, "The preview is out of date. Try again once it has refreshed."]);
  assert.equal(writable.document.getText(), MARKDOWN);

  const restricted = fixture({ restrictedReads: true });
  await restricted.manager.handlePageMessage(
    restricted.preview,
    { ...restricted.message("previewEditSave", { ...SECOND, editedText: "Changed.\n" }), requestId: 0 },
  );
  await settle();
  assert.deepEqual(restricted.of("previewEditSource").map((entry) => entry.error), [stale]);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-013#S6
test("an edit that VS Code does not apply or rejects is reported and the final request is reset", async () => {
  const refused = fixture();
  refused.store.refuseEdits(true);
  await refused.send("previewEditSave", { ...SECOND, editedText: "Second A.\n" });
  assert.equal(refused.of("previewEditSource").at(-1)!.error, "VS Code could not apply the Markdown edit.");
  assert.equal(refused.preview.edits.active?.finalRequested, false);
  assert.equal(refused.document.getText(), MARKDOWN);
  // The held edit lets the next save go through.
  refused.store.refuseEdits(false);
  await refused.send("previewEditSave", { ...SECOND, editedText: "Second B.\n" });
  assert.match(refused.document.getText(), /Second B\./u);

  const rejected = fixture();
  rejected.hooks.rejectWith = new Error("The file is read-only.");
  await rejected.send("previewEditSave", { ...SECOND, editedText: "Second A.\n" });
  assert.equal(rejected.of("previewEditSource").at(-1)!.error, "The file is read-only.");
  assert.equal(rejected.preview.edits.active?.finalRequested, false);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-013#S7
// @tests_req SwRS-MDOKFSTUDIO-EDIT-013#S8
test("a block that changed in the document under the host is reported and the lock is released", async () => {
  const held = fixture();
  await held.send("previewEditSave", { ...SECOND, editedText: "Second A.\n", final: false });
  assert.ok(held.preview.edits.active);
  assert.equal(held.preview.edits.lock.pageEditorOpen, true);
  // The block is edited in the document, outside the preview (no tracking runs in this fixture).
  const start = held.document.getText().indexOf("Second A.");
  await held.store.applyEdits(held.document, [{ start, end: start + "Second".length, text: "Other" }]);
  await held.send("previewEditSave", { ...SECOND, editedText: "Second B.\n", final: false });
  assert.equal(held.of("previewEditSource").at(-1)!.error, "The source block changed while it was being edited.");
  assert.equal(held.preview.edits.active, undefined, "the host edit is released");
  assert.equal(held.preview.edits.lock.pageEditorOpen, true, "the editor of the page stays open");
  assert.match(held.document.getText(), /Other A\./u);

  // A change of the same length leaves the block's range inside the document: the text alone tells.
  const same = fixture();
  await same.send("previewEditSave", { ...SECOND, editedText: "Second A.\n", final: false });
  const at = same.document.getText().indexOf("Second A.");
  await same.store.applyEdits(same.document, [{ start: at, end: at + "Second".length, text: "Latest" }]);
  await same.send("previewEditSave", { ...SECOND, editedText: "Second B.\n", final: false });
  assert.equal(same.of("previewEditSource").at(-1)!.error, "The source block changed while it was being edited.");
  assert.equal(same.preview.edits.active, undefined);
  assert.match(same.document.getText(), /Latest A\./u);

  const unchanged = fixture();
  await unchanged.send("previewEditSave", { ...SECOND, editedText: "Second A.\n", final: false });
  await unchanged.send("previewEditSave", { ...SECOND, editedText: "Second B.\n", final: false });
  assert.deepEqual(unchanged.of("previewEditSource"), []);
  assert.match(unchanged.document.getText(), /Second B\./u);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-013#S5
test("a final save of the original text starts no render when no autosave changed the document", async () => {
  const run = fixture();
  let renders = 0;
  run.manager.rendering.refreshPreviewDocument = () => { renders += 1; return Promise.resolve() as never; };
  const unchanged = { ...SECOND, editedText: SECOND.originalText };
  await run.send("previewEditSave", { ...unchanged, final: false });
  assert.ok(run.preview.edits.active, "the edit is held");
  await run.send("previewEditSave", { ...unchanged, final: true });
  assert.equal(renders, 0);
  assert.equal(run.preview.edits.active, undefined);
  assert.equal(run.applyCalls.length, 0);
  assert.deepEqual(run.of("previewEditSource").map((answer) => [answer.done, answer.renderFollows]), [[true, undefined]]);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-023#S5
// @tests_req SwRS-MDOKFSTUDIO-EDIT-023#S8
test("copy, cut and a paste after the opening line of an include are refused and touch nothing", async () => {
  const text = "```{include} other.md\n```\n\nB\n";
  const run = fixture({ text });
  const written: string[] = [];
  run.hooks.writeClipboard = (value) => { written.push(value); return Promise.resolve(); };
  await run.send("previewBlocksCopy", { line: 1, endLine: 4 });
  await run.send("previewBlocksCut", { line: 1, endLine: 2 });
  await run.send("previewBlocksPaste", { insertAfterLine: 1 });
  const included = "A block that comes from an included file cannot be copied or cut.";
  assert.deepEqual(run.of("previewBlocksResult").map(({ op, ok, reason }) => [op, ok, reason]), [
    ["copy", false, included], ["cut", false, included],
    ["paste", false, "Text cannot be pasted next to a block that comes from an included file."],
  ]);
  assert.equal(run.document.getText(), text);
  assert.deepEqual(written, []);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-023#S9
test("a paste after the closing fence of an include directive is refused and touches nothing", async () => {
  const text = "```{include} other.md\n```\n\nB\n";
  const run = fixture({ text });
  let written = 0;
  run.hooks.writeClipboard = () => { written += 1; return Promise.resolve(); };
  const results = () => run.of("previewBlocksResult").map(({ op, ok, reason }) => ({ op, ok, reason }));
  await run.send("previewBlocksPaste", { insertAfterLine: 2 });
  assert.deepEqual(results(), [
    { op: "paste", ok: false, reason: "Text cannot be pasted next to a block that comes from an included file." },
  ]);
  assert.equal(run.document.getText(), text);
  assert.equal(written, 0, "the clipboard is untouched");
  await run.send("previewBlocksPaste", { insertAfterLine: 3 });
  assert.equal(results()[1]!.ok, true, "the blank line after the directive takes the paste");
  assert.match(run.document.getText(), /Pasted block\./u);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-010#S5
test("the host applies one edit at a time and keeps only the newest text received meanwhile", async () => {
  const running = fixture();
  const gate = deferred<void>();
  running.hooks.gate = gate.promise;
  await running.send("previewEditSave", { ...SECOND, editedText: "Second A.\n", final: false });
  await running.send("previewEditSave", { ...SECOND, editedText: "Second B.\n", final: false });
  await running.send("previewEditSave", { ...SECOND, editedText: "Second C.\n", final: false });
  assert.equal(running.applyCalls.length, 1, "one edit in flight");
  assert.equal(running.preview.edits.active?.pendingText, "Second C.\n");
  gate.resolve();
  await settle();
  assert.equal(running.applyCalls.length, 2, "the newest text is applied after the running edit");
  assert.match(running.document.getText(), /Second C\./u);
  assert.doesNotMatch(running.document.getText(), /Second B\./u);

  const same = fixture();
  const sameGate = deferred<void>();
  same.hooks.gate = sameGate.promise;
  await same.send("previewEditSave", { ...SECOND, editedText: "Second A.\n", final: false });
  await same.send("previewEditSave", { ...SECOND, editedText: "Second A.\n", final: false });
  sameGate.resolve();
  await settle();
  assert.equal(same.applyCalls.length, 1, "the pending text equals the text just written");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-009#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-009#S2
test("a block move is refused while a block edit is held and planned otherwise", async () => {
  const move = { line: 3, endLine: 3, neighbourLine: 5, neighbourEndLine: 5, direction: "down" };
  const held = fixture();
  await held.send("previewEditSave", { ...SECOND, editedText: "Second A.\n", final: false });
  const before = held.document.getText();
  await held.send("previewBlockMove", move);
  assert.deepEqual(held.of("previewBlockMoveResult").map(({ ok, reason }) => ({ ok, reason })), [
    { ok: false, reason: "Save or cancel the open Markdown edit before moving a block." },
  ]);
  assert.equal(held.document.getText(), before);

  const free = fixture();
  await free.send("previewBlockMove", move);
  assert.equal(free.of("previewBlockMoveResult")[0]!.ok, true);
  assert.equal(free.document.getText(), "# Title\n\nSecond paragraph.\n\nFirst paragraph.\n");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-013#S6
test("a move that VS Code does not apply or rejects is answered with ok false", async () => {
  const move = { line: 3, endLine: 3, neighbourLine: 5, neighbourEndLine: 5, direction: "down" };
  const refused = fixture();
  refused.store.refuseEdits(true);
  await refused.send("previewBlockMove", move);
  assert.deepEqual(refused.of("previewBlockMoveResult").map(({ ok, reason }) => ({ ok, reason })), [
    { ok: false, reason: "VS Code could not apply the move." },
  ]);
  const rejected = fixture();
  rejected.hooks.rejectWith = new Error("Edit rejected.");
  await rejected.send("previewBlockMove", move);
  assert.deepEqual(rejected.of("previewBlockMoveResult").map(({ ok, reason }) => ({ ok, reason })), [
    { ok: false, reason: "Edit rejected." },
  ]);
  assert.equal(rejected.document.getText(), MARKDOWN);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-009#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-009#S2
test("copy, cut and paste of blocks are refused while a block edit is held", async () => {
  const held = fixture();
  await held.send("previewEditSave", { ...SECOND, editedText: "Second A.\n", final: false });
  const before = held.document.getText();
  const written: string[] = [];
  held.hooks.writeClipboard = (text) => { written.push(text); return Promise.resolve(); };
  await held.send("previewBlocksCopy", { line: 3, endLine: 3 });
  await held.send("previewBlocksCut", { line: 3, endLine: 3 });
  await held.send("previewBlocksPaste", { insertAfterLine: 3 });
  const results = held.of("previewBlocksResult");
  assert.deepEqual(results.map(({ op, ok, reason }) => ({ op, ok, reason })), ["copy", "cut", "paste"].map((op) => ({
    op, ok: false, reason: "Save or cancel the open Markdown edit first.",
  })));
  assert.deepEqual(written, []);
  assert.equal(held.document.getText(), before);

  const free = fixture();
  const copied: string[] = [];
  free.hooks.writeClipboard = (text) => { copied.push(text); return Promise.resolve(); };
  await free.send("previewBlocksCopy", { line: 3, endLine: 3 });
  assert.equal(free.of("previewBlocksResult")[0]!.ok, true);
  assert.deepEqual(copied, ["First paragraph."]);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-022#S2
// @tests_req SwRS-MDOKFSTUDIO-EDIT-022#S4
test("a copy or cut outside the document or in the frontmatter is answered with ok false", async () => {
  const text = "---\ntitle: x\n---\n\nBody.\n";
  const run = fixture({ text });
  const written: string[] = [];
  run.hooks.writeClipboard = (value) => { written.push(value); return Promise.resolve(); };
  await run.send("previewBlocksCut", { line: 15, endLine: 99 });
  await run.send("previewBlocksCopy", { line: 1, endLine: 3 });
  await run.send("previewBlocksCut", { line: 2, endLine: 2 });
  await run.send("previewBlocksPaste", { insertAfterLine: 2 });
  const inFrontmatter = "Blocks of the frontmatter cannot be cut, copied or pasted into.";
  assert.deepEqual(run.of("previewBlocksResult").map(({ op, ok, reason }) => [op, ok, reason]), [
    ["cut", false, "The preview is out of date. Refresh it and try again."],
    ["copy", false, inFrontmatter], ["cut", false, inFrontmatter], ["paste", false, inFrontmatter],
  ]);
  assert.equal(run.document.getText(), text);
  assert.deepEqual(written, []);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-013#S6
test("a cut or paste that VS Code does not apply, and a failing clipboard, are answered with ok false", async () => {
  const cut = fixture();
  cut.store.refuseEdits(true);
  await cut.send("previewBlocksCut", { line: 3, endLine: 3 });
  assert.deepEqual(cut.of("previewBlocksResult").map(({ op, ok, reason }) => ({ op, ok, reason })), [
    { op: "cut", ok: false, reason: "VS Code could not apply the cut." },
  ]);
  const paste = fixture();
  paste.store.refuseEdits(true);
  await paste.send("previewBlocksPaste", { insertAfterLine: 3 });
  assert.deepEqual(paste.of("previewBlocksResult").map(({ op, ok, reason }) => ({ op, ok, reason })), [
    { op: "paste", ok: false, reason: "VS Code could not apply the paste." },
  ]);
  for (const [type, message] of [["previewBlocksCut", { line: 3, endLine: 3 }], ["previewBlocksPaste", { insertAfterLine: 3 }]] as const) {
    const rejected = fixture();
    rejected.hooks.rejectWith = new Error("Edit rejected.");
    await rejected.send(type, message);
    assert.equal(rejected.of("previewBlocksResult")[0]!.reason, "Edit rejected.", type);
    assert.equal(rejected.document.getText(), MARKDOWN);
  }
  const copy = fixture();
  copy.hooks.writeClipboard = () => Promise.reject(new Error("The clipboard is locked."));
  await copy.send("previewBlocksCopy", { line: 3, endLine: 3 });
  assert.deepEqual(copy.of("previewBlocksResult").map(({ op, ok, reason }) => ({ op, ok, reason })), [
    { op: "copy", ok: false, reason: "The clipboard is locked." },
  ]);
  const read = fixture();
  read.hooks.readClipboard = () => Promise.reject(new Error("No clipboard."));
  await read.send("previewBlocksPaste", { insertAfterLine: 3 });
  assert.equal(read.of("previewBlocksResult")[0]!.reason, "No clipboard.");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-030#S6
test("a paste of a blank clipboard is refused and leaves the document; a paragraph is inserted", async () => {
  const run = fixture();
  run.hooks.readClipboard = () => Promise.resolve("  \n");
  await run.send("previewBlocksPaste", { insertAfterLine: 3 });
  assert.deepEqual(run.of("previewBlocksResult").map(({ ok, reason }) => ({ ok, reason })), [
    { ok: false, reason: "The clipboard has no text to paste." },
  ]);
  assert.equal(run.document.getText(), MARKDOWN);
  run.hooks.readClipboard = () => Promise.resolve("Pasted block.\n");
  await run.send("previewBlocksPaste", { insertAfterLine: 3 });
  assert.equal(run.of("previewBlocksResult")[1]!.ok, true);
  assert.match(run.document.getText(), /First paragraph\.\n\nPasted block\.\n\nSecond/u);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-030#S7
test("a paste is refused when the document changed while the clipboard was read", async () => {
  const racing = fixture();
  const clipboard = deferred<string>();
  racing.hooks.readClipboard = () => clipboard.promise;
  const sending = racing.send("previewBlocksPaste", { insertAfterLine: 3 });
  await settle();
  await racing.store.applyEdits(racing.document, [{ start: 0, end: 0, text: "Intro\n\n" }]);
  clipboard.resolve("Pasted block.\n");
  await sending;
  assert.deepEqual(racing.of("previewBlocksResult").map(({ ok, reason }) => ({ ok, reason })), [
    { ok: false, reason: "The document changed while pasting. Try again." },
  ]);
  assert.equal(racing.document.getText(), `Intro\n\n${MARKDOWN}`);

  const calm = fixture();
  await calm.send("previewBlocksPaste", { insertAfterLine: 3 });
  assert.equal(calm.of("previewBlocksResult")[0]!.ok, true);
  assert.match(calm.document.getText(), /First paragraph\.\n\nPasted block\./u);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-029#S5
test("a cut is refused when the document changed while the clipboard was written", async () => {
  const racing = fixture();
  const write = deferred<void>();
  racing.hooks.writeClipboard = () => write.promise;
  const sending = racing.send("previewBlocksCut", { line: 3, endLine: 3, pinViewportTop: 200 });
  await settle();
  await racing.store.applyEdits(racing.document, [{ start: 0, end: 0, text: "Intro\n\n" }]);
  write.resolve();
  await sending;
  assert.deepEqual(racing.of("previewBlocksResult").map(({ ok, reason }) => ({ ok, reason })), [
    {
      ok: false,
      reason: "The document changed while cutting. The blocks are on the clipboard, nothing was removed.",
    },
  ]);
  assert.equal(racing.document.getText(), `Intro\n\n${MARKDOWN}`);
  assert.equal(racing.preview.scroll.pendingPin, undefined);

  const calm = fixture();
  await calm.send("previewBlocksCut", { line: 3, endLine: 3, pinViewportTop: 200 });
  assert.equal(calm.of("previewBlocksResult")[0]!.ok, true);
  assert.doesNotMatch(calm.document.getText(), /First paragraph/u);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-029#S4
test("a cut stores a pin for the first line of the span only when a block follows it", async () => {
  const following = fixture();
  await following.send("previewBlocksCut", { line: 3, endLine: 3, pinViewportTop: 200 });
  assert.equal(following.of("previewBlocksResult")[0]!.ok, true);
  const pin = following.preview.scroll.pendingPin;
  assert.ok(pin);
  assert.equal(pin.line, 3);
  assert.equal(pin.viewportTop, 200);
  assert.equal(pin.documentId, following.document.id);
  assert.deepEqual(
    following.manager.scroll.takePendingPin(following.preview, following.document.id, pin.minVersion),
    { line: 3, viewportTop: 200 },
    "the next render gets it",
  );

  const last = fixture();
  await last.send("previewBlocksCut", { line: 5, endLine: 5, pinViewportTop: 200 });
  assert.equal(last.of("previewBlocksResult")[0]!.ok, true);
  assert.equal(last.preview.scroll.pendingPin, undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-035#S4
// @tests_req SwRS-MDOKFSTUDIO-EDIT-035#S5
test("a final save with a pin stores it for five seconds, a save without the two fields stores none", async () => {
  const pinned = fixture();
  const before = Date.now();
  await pinned.send("previewEditSave", { ...SECOND, editedText: "Second A.\n", final: true, pinLine: 12, pinViewportTop: 180 });
  const pin = pinned.preview.scroll.pendingPin;
  assert.ok(pin);
  assert.equal(pin.line, 12);
  assert.equal(pin.viewportTop, 180);
  assert.ok(pin.expiresAt >= before + 5000 && pin.expiresAt <= Date.now() + 5000);

  const plain = fixture();
  await plain.send("previewEditSave", { ...SECOND, editedText: "Second A.\n", final: true });
  assert.equal(plain.preview.scroll.pendingPin, undefined);
  const half = fixture();
  await half.send("previewEditSave", { ...SECOND, editedText: "Second A.\n", final: true, pinLine: 12 });
  assert.equal(half.preview.scroll.pendingPin, undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-035#S4
test("the stored pin goes to the first render of the saved version or a later one, once", async () => {
  const run = fixture();
  await run.send("previewEditSave", { ...SECOND, editedText: "Second A.\n", final: true, pinLine: 12, pinViewportTop: 180 });
  const saved = run.preview.scroll.pendingPin!.minVersion;
  const take = (version: number) => run.manager.scroll.takePendingPin(run.preview, run.document.id, version);
  assert.equal(take(saved - 1), undefined, "a render of an older version does not get it");
  assert.deepEqual(take(saved + 1), { line: 12, viewportTop: 180 });
  assert.equal(take(saved + 1), undefined, "used once");
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-027#S3
// @tests_req SwRS-MDOKFSTUDIO-WORK-027#S4
test("the host stores the edit mode a writable preview reports and ignores the other reports", async () => {
  const updates: Array<[string, unknown]> = [];
  const store = {
    get: () => undefined,
    keys: (): string[] => [],
    update: (key: string, value: unknown) => { updates.push([key, value]); return Promise.resolve(); },
  };
  const writable = fixture();
  writable.manager.choices.load(store as never);
  await writable.send("previewEditModeChanged", { editMode: true });
  assert.deepEqual(updates, [["markdownOkfSchemaStudio.editMode", true]]);
  await writable.send("previewEditModeChanged", { editMode: "yes" });
  assert.equal(updates.length, 1, "a message whose editMode is not a boolean changes nothing");

  const restricted = fixture({ restrictedReads: true });
  restricted.manager.choices.load(store as never);
  await restricted.send("previewEditModeChanged", { editMode: false });
  assert.equal(updates.length, 2, "a restricted-reads preview stores the edit mode like any other");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-036#S2
test("a block edit keeps the line ending of the document and the next save is not refused", async () => {
  for (const eol of ["\n", "\r\n", "\r"]) {
    const name = JSON.stringify(eol);
    const text = `# Title${eol}${eol}- a${eol}- b${eol}${eol}Last${eol}`;
    const run = fixture({ text });
    // The list is source lines 3-4; the text box returns LF.
    const list = { editId: "e1", line: 3, endLine: 4, originalText: `- a${eol}- b${eol}` };
    await run.send("previewEditSave", { ...list, editedText: `- a\n- b\n- c${eol}`, final: false });
    assert.equal(run.document.getText(), `# Title${eol}${eol}- a${eol}- b${eol}- c${eol}${eol}Last${eol}`, name);
    await run.send("previewEditSave", { ...list, editedText: `- a\n- b\n- c\n- d${eol}`, final: false });
    assert.deepEqual(run.of("previewEditSource"), [], `${name}: the second save is not refused`);
    assert.equal(run.document.getText(), `# Title${eol}${eol}- a${eol}- b${eol}- c${eol}- d${eol}${eol}Last${eol}`, name);

    // A one-line paragraph with Enter pressed, and its trailing line ending kept.
    const single = fixture({ text });
    await single.send("previewEditSave", {
      editId: "e1", line: 6, endLine: 6, originalText: `Last${eol}`, editedText: `Last\nmore${eol}`, final: true,
    });
    assert.equal(single.document.getText(), `# Title${eol}${eol}- a${eol}- b${eol}${eol}Last${eol}more${eol}`, name);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-036#S2
test("a block edit in a document with mixed line endings writes the text box content as it is", async () => {
  const run = fixture({ text: "# Title\r\n\r\n- a\n- b\r\n\r\nLast\n" });
  await run.send("previewEditSave", {
    editId: "e1", line: 3, endLine: 4, originalText: "- a\n- b\r\n", editedText: "- a\n- b\n- c\r\n", final: false,
  });
  assert.deepEqual(run.of("previewEditSource"), []);
  assert.equal(run.document.getText(), "# Title\r\n\r\n- a\n- b\n- c\r\n\r\nLast\n");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-036#S2
test("the last block of a CRLF document without a final line break takes CR LF", async () => {
  const run = fixture({ text: "# Title\r\n\r\nLast" });
  await run.send("previewEditSave", {
    editId: "e1", line: 3, endLine: 3, originalText: "Last", editedText: "Last\nmore", final: true,
  });
  assert.equal(run.document.getText(), "# Title\r\n\r\nLast\r\nmore");
});

const READ_ONLY = "This file is read-only in VS Code.";

// @tests_req SwRS-MDOKFSTUDIO-TRUST-001#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-013#S6
test("a move, a cut and a paste on a file VS Code holds read-only answer the read-only reason, trusted or not", async () => {
  for (const restrictedReads of [false, true]) {
    const readOnly = fixture({ restrictedReads });
    readOnly.hooks.readOnly = true;
    await readOnly.send("previewBlockMove", { line: 3, endLine: 3, neighbourLine: 5, neighbourEndLine: 5, direction: "down" });
    await readOnly.send("previewBlocksCut", { line: 3, endLine: 3 });
    await readOnly.send("previewBlocksPaste", { insertAfterLine: 3 });
    assert.deepEqual(readOnly.of("previewBlockMoveResult").map(({ ok, reason }) => ({ ok, reason })), [{ ok: false, reason: READ_ONLY }]);
    assert.deepEqual(readOnly.of("previewBlocksResult").map(({ op, ok, reason }) => ({ op, ok, reason })), [
      { op: "cut", ok: false, reason: READ_ONLY },
      { op: "paste", ok: false, reason: READ_ONLY },
    ]);
    assert.equal(readOnly.document.getText(), MARKDOWN);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-001#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-013#S6
test("a block save on a file VS Code holds read-only is told, and the images pasted meanwhile are removed", async () => {
  for (const restrictedReads of [false, true]) {
    const readOnly = fixture({ restrictedReads });
    readOnly.hooks.readOnly = true;
    await readOnly.send("previewEditOpen", { editId: "e1", line: 5, endLine: 5 });
    // The image the page pasted into this editor was saved next to the document.
    readOnly.preview.edits.pastedImages = ["/w/image.png"];
    await readOnly.send("previewEditSave", { ...SECOND, editedText: "Changed ![](image.png)\n", final: true });
    const errors = readOnly.of("previewEditSource").map((entry) => entry.error).filter((error) => error !== undefined);
    assert.deepEqual(errors, [READ_ONLY]);
    assert.deepEqual(readOnly.deleted, ["/w/image.png"], "no orphan image is left");
    assert.equal(readOnly.document.getText(), MARKDOWN);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-012#S3
// @tests_req SwRS-MDOKFSTUDIO-EDIT-013#S2
test("a cancelled session that autosaved restores the original text as an ordinary edit", async () => {
  const run = fixture();
  await run.send("previewEditOpen", { editId: "e1", line: 5, endLine: 5 });
  await run.send("previewEditSave", { ...SECOND, editedText: "Second A.\n", final: false });
  assert.equal(run.document.getText(), "# Title\n\nFirst paragraph.\n\nSecond A.\n");
  const before = run.applyCalls.length;
  await run.send("previewEditCancel", { editId: "e1", line: 5, endLine: 5 });
  assert.equal(run.document.getText(), MARKDOWN, "the original text is back");
  assert.equal(run.applyCalls.length, before + 1, "the restore is one ordinary edit");
  assert.equal(run.preview.edits.active, undefined, "the host edit ends");

  // A new block that the autosave inserted goes away with the cancel.
  const insertion = fixture();
  const added = { editId: "e2", line: 5, endLine: 5, insertAfterLine: 5 };
  await insertion.send("previewEditSave", { ...added, originalText: "", editedText: "New block.\n", final: false });
  assert.match(insertion.document.getText(), /Second paragraph\.\n\nNew block\.\n/u);
  await insertion.send("previewEditCancel", added);
  assert.equal(insertion.document.getText(), MARKDOWN, "the inserted text is removed again");
  assert.equal(insertion.preview.edits.active, undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-018#S5
test("the final save of a new block of only whitespace writes nothing and ends the edit; a typed one is inserted", async () => {
  const added = { editId: "e2", line: 5, endLine: 5, insertAfterLine: 5 };
  const blank = fixture();
  await blank.send("previewEditOpen", added);
  await blank.send("previewEditSave", { ...added, originalText: "", editedText: "  \n", final: true });
  assert.equal(blank.document.getText(), MARKDOWN);
  assert.equal(blank.applyCalls.length, 0);
  assert.equal(blank.preview.edits.active, undefined);
  assert.equal(blank.preview.edits.lock.pageEditorOpen, false);

  const typed = fixture();
  await typed.send("previewEditOpen", added);
  await typed.send("previewEditSave", { ...added, originalText: "", editedText: "Hello\n", final: true });
  assert.equal(typed.document.getText(), `${MARKDOWN}\nHello\n`);
  assert.equal(typed.preview.edits.active, undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-013#S1
test("the writes of one block editor session ask for one undo step, which a cancel or another edit ends", async () => {
  const run = fixture();
  await run.send("previewEditOpen", { editId: "e1", line: 5, endLine: 5 });
  await run.send("previewEditSave", { ...SECOND, editedText: "One.\n", final: false });
  await run.send("previewEditSave", { ...SECOND, editedText: "Two.\n", final: false });
  // Someone else changes another line: the session's next write must not join that change's step.
  const end = run.document.getText().length;
  await run.store.applyEdits(run.document, [{ start: end, end, text: "<!-- note -->\n" }]);
  await run.send("previewEditSave", { ...SECOND, editedText: "Three.\n", final: false });
  await run.send("previewEditSave", { ...SECOND, editedText: "Four.\n", final: false });
  await run.send("previewEditCancel", { editId: "e1", line: 5, endLine: 5 });
  assert.deepEqual(run.applyCallOptions, ["start", "join", "start", "join", "start"].map((undoGroup) => ({ undoGroup })));
});

/** The autosave of the second paragraph, then the final save of the same text (nothing more to write). */
async function autosaveThenFinal(
  edit: ReturnType<typeof fixture>,
  between: () => void,
): Promise<void> {
  await edit.send("previewEditOpen", { editId: "e1", line: 5, endLine: 5 });
  await edit.send("previewEditSave", { ...SECOND, editedText: "Changed.\n", final: false });
  assert.ok(edit.document.getText().includes("Changed."), "the autosave was written");
  between();
  await edit.send("previewEditSave", { ...SECOND, editedText: "Changed.\n", final: true });
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-046#S2
test("a final save after an autosave, writing nothing, with the source unavailable is answered by done", async () => {
  const edit = fixture();
  edit.manager.sourceAvailable = () => false;
  await autosaveThenFinal(edit, () => undefined);
  assert.equal(edit.applyCalls.length, 1, "the final save wrote nothing");
  assert.deepEqual(edit.of("previewEditSource").map((answer) => answer.done), [undefined, true]);
  assert.equal(edit.of("previewEditSource")[1]!.editId, "e1");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-046#S2
test("a final save after an autosave, writing nothing, with its revision already rendered is answered by done", async () => {
  const edit = fixture();
  edit.manager.sourceAvailable = () => true;
  await autosaveThenFinal(edit, () => {
    edit.preview.stage = { ...edit.preview.stage!, activeDocumentRevision: edit.document.revision };
  });
  assert.equal(edit.applyCalls.length, 1, "the final save wrote nothing");
  assert.deepEqual(edit.of("previewEditSource").map((answer) => answer.done), [undefined, true]);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-046#S2
test("a cancel after an autosave gets no done", async () => {
  const edit = fixture();
  edit.manager.sourceAvailable = () => false;
  await edit.send("previewEditOpen", { editId: "e1", line: 5, endLine: 5 });
  await edit.send("previewEditSave", { ...SECOND, editedText: "Changed.\n", final: false });
  await edit.send("previewEditCancel", { editId: "e1" });
  assert.deepEqual(edit.of("previewEditSource").map((answer) => answer.done), [undefined]);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-013#S4
test("a final save with the autosaved text refreshes the preview once, with the pin of the save", async () => {
  const run = fixture();
  const pins: unknown[] = [];
  run.manager.sourceAvailable = () => true;
  run.manager.rendering.refreshPreviewDocument = () => {
    pins.push(run.preview.scroll.pendingPin && [run.preview.scroll.pendingPin.line, run.preview.scroll.pendingPin.viewportTop]);
    return Promise.resolve() as never;
  };
  await run.send("previewEditSave", { ...SECOND, editedText: "Second A.\n", final: false });
  assert.deepEqual(pins, [], "an autosave starts no render");
  await run.send("previewEditSave", { ...SECOND, editedText: "Second A.\n", final: true, pinLine: 12, pinViewportTop: 180 });
  assert.deepEqual(pins, [[12, 180]]);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-031#S2
test("the final save or a cancel releases the lock and runs the queued work in order, the last queued last", async () => {
  for (const end of ["previewEditSave", "previewEditCancel"]) {
    const run = fixture();
    await run.send("previewEditSave", { ...SECOND, editedText: "One.\n", final: false });
    const ran: string[] = [];
    run.preview.edits.lock.defer("links", () => ran.push("links"));
    run.preview.edits.lock.defer("theme", () => ran.push("theme"));
    assert.deepEqual(ran, []);
    await run.send(end, { ...SECOND, ...(end === "previewEditSave" ? { editedText: "Two.\n", final: true } : {}) });
    assert.equal(run.preview.edits.active, undefined, end);
    assert.equal(run.preview.edits.lock.isHeld, false, end);
    assert.deepEqual(ran, ["links", "theme"], end);
    assert.equal(run.document.getText(), end === "previewEditSave" ? MARKDOWN.replace("Second paragraph.", "Two.") : MARKDOWN, end);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-033#S2
test("a switch asks the page to save first and waits for its answer, from a switch request or a tab switch", async () => {
  for (const route of ["switch", "tab"] as const) {
    const f = fixture();
    const other = f.store.add("file:///w/b.md", "# Other\n", "/w/b.md");
    Object.defineProperty(f.preview, "followsActiveEditor", { value: true });
    // The switch itself (another document takes the panel) is only recorded here.
    const switched: string[] = [];
    (f.manager as unknown as { switchDocument: (session: unknown, to: { id: string }) => void }).switchDocument =
      (_session, to) => { switched.push(to.id); };
    if (route === "switch") f.manager.switchAfterFlush(f.preview, other);
    else f.manager.events.onActiveEditorChanged({ document: other } as never);
    await settle();
    assert.equal(f.of("previewFlushEdit").length, 1, "the page is asked to save before the switch");
    assert.deepEqual(switched, [], "the host waits for the answer");
    await f.send("previewEditFlushed", { flushId: f.of("previewFlushEdit")[0]!.flushId, flushed: true });
    assert.deepEqual(switched, [other.id], "the new document takes the preview");
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-033#S7
test("a silent page holds a switch for 1.5 seconds, and a save that stays pending for 1.5 seconds more", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const f = fixture();
  f.preview.edits.pendingSaves.add("stuck" as never);
  let done = false;
  void f.manager.edits.flushPageEdits(f.preview).then(() => { done = true; });
  await settle();
  const wait = async (ms: number): Promise<void> => {
    for (let waited = 0; waited < ms; waited += 5) t.mock.timers.tick(Math.min(5, ms - waited));
    await settle();
  };
  await wait(1499);
  assert.equal(done, false, "1499 ms: the page may still answer");
  await wait(1);
  assert.equal(done, false, "the answer wait is over; the pending save is waited for");
  await wait(1490);
  assert.equal(done, false, "the second wait is 1.5 seconds");
  await wait(15);
  assert.equal(done, true, "the switch goes on although the save is still pending");
});
