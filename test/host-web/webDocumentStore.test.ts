/**
 * The document store of the web host (CR 596): one undo step per edit batch, the redo steps a new edit
 * drops, the history an outside text clears, and the application's text that is never written.
 */

import * as assert from "node:assert/strict";
import { test } from "node:test";

import type { DocumentChange } from "../../src/host-api/documentStore";
import { createWebDocumentStore, MAX_UNDO_STEPS } from "../../src/host-web/webDocumentStore";

const ID = "file:///project/a.md";

function fixture(text = "one\ntwo\nthree\n") {
  const store = createWebDocumentStore();
  const document = store.add(ID, text, "/project/a.md");
  const events: DocumentChange[] = [];
  store.onDidChange((event) => events.push(event));
  return { store, document, events };
}

// @tests_req SwRS-MDOKFSTUDIO-BLOCK-289#S1
test("one applyEdits is one undo step: undone whole, then redone, each with its change and reason", async () => {
  const { store, document, events } = fixture();
  assert.equal(await store.applyEdits(document, [{ start: 0, end: 3, text: "ONE" }, { start: 8, end: 13, text: "THREE" }]), true);
  assert.equal(document.getText(), "ONE\ntwo\nTHREE\n");
  assert.deepEqual(store.history(ID), { undo: 1, redo: 0 });
  assert.equal(store.undo(ID), true);
  assert.equal(document.getText(), "one\ntwo\nthree\n", "both edits of the batch go back together");
  assert.equal(events[events.length - 1]!.reason, "undo");
  assert.equal(store.redo(ID), true);
  assert.equal(document.getText(), "ONE\ntwo\nTHREE\n");
  assert.equal(events[events.length - 1]!.reason, "redo");
  assert.equal(store.isApplying(ID), false, "an undo is not one of the host's own edits in flight");
  assert.equal(store.redo(ID), false, "nothing is left to redo");
  assert.equal(store.undo(ID), true);
  assert.equal(store.undo(ID), false, "nothing is left to undo after one step");
});

// @tests_req SwRS-MDOKFSTUDIO-BLOCK-289#S1
test("every applyEdits is its own step, whether or not it asks for an own undo step, and fires its change while applying", async () => {
  const { store, document, events } = fixture("a");
  let applyingDuringChange: boolean | undefined;
  store.onDidChange(() => { applyingDuringChange = store.isApplying(ID); });
  await store.applyEdits(document, [{ start: 1, end: 1, text: "b" }]);
  await store.applyEdits(document, [{ start: 2, end: 2, text: "c" }], { ownUndoStep: true });
  assert.equal(applyingDuringChange, true, "the change of an edit of the host is told while it is applied");
  assert.equal(store.isApplying(ID), false);
  assert.deepEqual(store.history(ID), { undo: 2, redo: 0 });
  assert.equal(events.length, 2);
  assert.deepEqual(events[0]!.changes, [{ start: 1, length: 0, startLine: 0, endLine: 0, text: "b" }]);
  store.undo(ID);
  assert.equal(document.getText(), "ab");
});

// @tests_req SwRS-MDOKFSTUDIO-BLOCK-289#S2
test("a new edit drops the redo steps", async () => {
  const { store, document } = fixture("a");
  await store.applyEdits(document, [{ start: 1, end: 1, text: "b" }]);
  store.undo(ID);
  assert.deepEqual(store.history(ID), { undo: 0, redo: 1 });
  await store.applyEdits(document, [{ start: 1, end: 1, text: "c" }]);
  assert.deepEqual(store.history(ID), { undo: 1, redo: 0 });
  assert.equal(store.redo(ID), false);
  assert.equal(document.getText(), "ac");
});

// @tests_req SwRS-MDOKFSTUDIO-BLOCK-289#S3
test("an edit that leaves the text as it was succeeds, with no step and no change", async () => {
  const { store, document, events } = fixture("same");
  assert.equal(await store.applyEdits(document, [{ start: 0, end: 4, text: "same" }]), true);
  assert.equal(await store.applyEdits(document, []), true);
  assert.deepEqual(store.history(ID), { undo: 0, redo: 0 });
  assert.equal(events.length, 0);
  assert.equal(document.isDirty, false);
});

// @tests_req SwRS-MDOKFSTUDIO-BLOCK-289#S4
test("the history keeps the most recent steps only", async () => {
  const { store, document } = fixture("");
  for (let index = 0; index < MAX_UNDO_STEPS + 5; index += 1) await store.applyEdits(document, [{ start: index, end: index, text: "x" }]);
  assert.equal(store.history(ID).undo, MAX_UNDO_STEPS);
  let undone = 0;
  while (store.undo(ID)) undone += 1;
  assert.equal(undone, MAX_UNDO_STEPS);
  assert.equal(document.getText().length, 5, "the five oldest edits cannot be undone");
});

// @tests_req SwRS-MDOKFSTUDIO-BLOCK-289#S5
test("setText replaces the text as another's change, clears the history and refuses the same text", async () => {
  const { store, document, events } = fixture("hello world");
  await store.applyEdits(document, [{ start: 0, end: 5, text: "HELLO" }]);
  store.undo(ID);
  events.length = 0;
  assert.equal(store.setText(ID, "hello world"), false, "the same text changes nothing");
  assert.equal(events.length, 0);
  assert.equal(store.setText(ID, "hello there"), true);
  assert.equal(document.getText(), "hello there");
  assert.equal(events.length, 1);
  assert.equal(events[0]!.reason, undefined);
  assert.equal(store.isApplying(ID), false, "an outside change is not the host's own edit");
  assert.deepEqual(events[0]!.changes, [{ start: 6, length: 5, startLine: 0, endLine: 0, text: "there" }], "only the changed part is replaced");
  assert.deepEqual(store.history(ID), { undo: 0, redo: 0 });
  assert.equal(store.undo(ID), false);
});

test("save writes nothing and succeeds; a document unknown to the store has no edit, undo or text", async () => {
  const { store, document } = fixture();
  assert.equal(await store.save(document), true);
  assert.equal(await store.applyEdits({ ...document, id: "file:///project/none.md" }, []), false);
  assert.equal(store.undo("file:///project/none.md"), false);
  assert.equal(store.setText("file:///project/none.md", "x"), false);
  await assert.rejects(async () => store.open("file:///project/none.md"), /not in the store/u);
});

test("a document is opened through the loader once, and the ids of paths with special characters round-trip", async () => {
  let loads = 0;
  const store = createWebDocumentStore({ load: (id) => { loads += 1; return Promise.resolve(`text of ${store.pathOf(id)}`); } });
  const id = store.idOf("/project/a b#c%d.md");
  assert.equal(id, "file:///project/a%20b%23c%25d.md");
  assert.equal(store.pathOf(id), "/project/a b#c%d.md");
  const first = await store.open(id);
  const second = await store.open(id);
  assert.equal(first, second);
  assert.equal(loads, 1);
  assert.equal(first.getText(), "text of /project/a b#c%d.md");
  assert.equal(first.path, "/project/a b#c%d.md");
  assert.equal(first.lineCount, 1);
  assert.equal(first.eol, "\n");
});
