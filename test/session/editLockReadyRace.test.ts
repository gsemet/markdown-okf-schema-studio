/**
 * The edit lock and the first ready report of a render (STAB-02): an edit that opens before the page
 * reported ready for its render keeps its lock through that report. The report is the page finishing
 * its load; it has no inline editor to report open, so reading its `blockEditOpen: false` as "the editor
 * is gone" released a lock the edit had just taken, and the next change event rendered over the edit.
 */

import * as assert from "node:assert/strict";
import { test } from "node:test";

import { fixture, settle } from "./blockFixture";

const FIRST = { editId: "e1", line: 3, endLine: 3, originalText: "First paragraph.\n" };
const AUTOSAVE = { ...FIRST, editedText: "Changed.\n", final: false };

type Run = ReturnType<typeof fixture>;

/** A fixture whose page has not reported ready for the render the edit opens on; the renders the host asks for are counted. */
function loadingPage() {
  const run = fixture();
  Object.assign(run.manager.host, { logger: { error: () => undefined, warn: () => undefined, info: () => undefined } });
  Object.assign(run.manager.scroll, { markEditorSelectionInPreview: () => undefined, postPageLiveState: () => undefined });
  Object.assign(run.manager.host, { editors: {} });
  run.manager.sourceAvailable = () => true;
  Object.assign(run.manager.frontmatter, { refresh: () => undefined });
  let renders = 0;
  run.manager.rendering.refreshPreviewDocument = () => { renders += 1; return Promise.resolve() as never; };
  run.preview.page.readyRequestId = undefined;
  return { run, renders: () => renders };
}

/** The writer's change of the shown document, reported to the host after the edit's own write. */
function changeEvent(run: Run): void {
  const text = run.document.getText();
  Reflect.set(run.document, "text", `${text}\nAppended.\n`);
  run.manager.events.onDocumentChanged({
    document: run.document,
    changes: [{ start: text.length, length: 0, text: "\nAppended.\n", startLine: 9, endLine: 9 }],
  } as never);
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-031#S6
test("the first ready report of the render an edit opened on keeps the edit, whatever blockEditOpen says", async () => {
  const { run, renders } = loadingPage();
  await run.send("previewEditOpen", FIRST);
  await run.send("previewEditSave", AUTOSAVE);
  assert.ok(run.preview.edits.active, "the edit began before the page reported ready");
  assert.equal(run.preview.edits.lock.isHeld, true);

  await run.send("previewReady", { blockEditOpen: false });
  assert.ok(run.preview.edits.active, "the page finishing its load is not an editor that closed");
  assert.equal(run.preview.edits.lock.isHeld, true);

  changeEvent(run);
  await settle();
  assert.equal(renders(), 0, "the edit still holds the document: no render replaces the page under it");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-031#S6
test("a later ready report of that render with no editor open releases the edit (STAB-02)", async () => {
  const { run } = loadingPage();
  await run.send("previewEditOpen", FIRST);
  await run.send("previewEditSave", AUTOSAVE);
  await run.send("previewReady", { blockEditOpen: false });
  assert.ok(run.preview.edits.active);
  await run.send("previewReady", { blockEditOpen: false });
  assert.equal(run.preview.edits.active, undefined, "the page that reported ready has no editor open: the lock is released");
  assert.equal(run.preview.edits.lock.isHeld, false);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-031#S6
test("an edit that opens on a page already ready is released by a ready report with no editor open (STAB-02)", async () => {
  const { run } = loadingPage();
  run.preview.page.readyRequestId = 1;
  await run.send("previewEditOpen", FIRST);
  await run.send("previewEditSave", AUTOSAVE);
  assert.ok(run.preview.edits.active);
  await run.send("previewReady", { blockEditOpen: false });
  assert.equal(run.preview.edits.active, undefined);
  assert.equal(run.preview.edits.lock.isHeld, false);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-031#S6
test("the report of a newer render still releases an edit that opened before the page was ready", async () => {
  const { run } = loadingPage();
  await run.send("previewEditOpen", FIRST);
  await run.send("previewEditSave", AUTOSAVE);
  run.preview.stage = { ...run.preview.stage, requestId: 2, activeDocumentRevision: run.document.revision } as never;
  const ran: string[] = [];
  run.preview.edits.lock.defer("links", () => ran.push("links"));
  await run.send("previewReady", { requestId: 2, blockEditOpen: false });
  assert.equal(run.preview.edits.active, undefined, "a page of another render has no inline editor");
  assert.deepEqual(ran, ["links"], "the queued work runs");
  const before = run.of("previewEditSource").length;
  await run.send("previewEditOpen", {
    requestId: 2, revision: run.document.revision, editId: "e2", line: 5, endLine: 5, originalText: "Second paragraph.\n",
  });
  assert.deepEqual(run.of("previewEditSource").slice(before).map((entry) => [entry.editId, entry.originalText, entry.error]),
    [["e2", "Second paragraph.\n", undefined]], "another block can be edited");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-031#S6
test("time alone releases no lock", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"] });
  const { run } = loadingPage();
  run.preview.page.readyRequestId = 1;
  await run.send("previewEditOpen", FIRST);
  await run.send("previewEditSave", AUTOSAVE);
  t.mock.timers.tick(3_600_000);
  await settle();
  assert.ok(run.preview.edits.active);
  assert.equal(run.preview.edits.lock.isHeld, true);
});
