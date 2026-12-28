import * as assert from "node:assert/strict";
import { test } from "node:test";

import { EditLock, isUnchangedSave, needsRefresh } from "../../../src/core/state/editLock";

// @tests_req SwRS-MDOKFSTUDIO-EDIT-031#S6
test("a previewReady with another requestId releases the lock (STAB-02)", () => {
  const lock = new EditLock();
  lock.acquire(4);
  assert.equal(lock.isHeld, true);
  assert.equal(lock.onPreviewReady(4).released, false, "the page of the edit's own render keeps it");
  assert.equal(lock.isHeld, true);
  assert.equal(lock.onPreviewReady(5).released, true, "a newer page has no inline editor");
  assert.equal(lock.isHeld, false);
  assert.equal(lock.shouldDeferReload(), false);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-031#S6
test("an edit opened before the page was ready keeps its lock through the first ready report of its render", () => {
  const lock = new EditLock();
  lock.acquire(4, false);
  assert.equal(lock.onPreviewReady(4, false).released, false, "the page finishing its load has no editor to report");
  assert.equal(lock.isHeld, true);
  assert.equal(lock.onPreviewReady(4, false).released, true, "the next report of that render with no editor releases it");
  lock.acquire(4, false);
  assert.equal(lock.onPreviewReady(5, false).released, true, "a newer render releases it at once");
  lock.acquire(4, true);
  assert.equal(lock.onPreviewReady(4, false).released, true, "an edit opened on a ready page keeps nothing");
  lock.acquire(4, false);
  assert.equal(lock.onPreviewReady(4, true).released, false, "the first report keeps it whatever it says about an editor");
  assert.equal(lock.onPreviewReady(4, true).released, false, "a report of the same render with an open editor keeps it");
  assert.equal(lock.isHeld, true);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-031#S6
test("previewReady without a lock releases nothing", () => {
  const lock = new EditLock();
  assert.deepEqual(lock.onPreviewReady(1), { released: false, flush: [] });
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-031#S2
// @tests_req SwRS-MDOKFSTUDIO-DIAG-019#S7
test("reloads are deferred while held and flushed once on release", () => {
  const lock = new EditLock();
  const calls: string[] = [];
  lock.acquire(1);
  assert.equal(lock.shouldDeferReload(), true);
  lock.defer("plantuml", () => calls.push("plantuml-old"));
  lock.defer("plantuml", () => calls.push("plantuml"));
  lock.defer("links", () => calls.push("links"));
  lock.defer("render", () => calls.push("render"));
  lock.drop("render");
  for (const work of lock.release()) work();
  assert.deepEqual(calls, ["plantuml", "links"]);
  assert.deepEqual(lock.release(), [], "nothing is flushed twice");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-031#S6
test("a ready report of another render hands back the queued work", () => {
  const lock = new EditLock();
  let ran = 0;
  lock.acquire(1);
  lock.defer("render", () => { ran += 1; });
  const outcome = lock.onPreviewReady(2);
  assert.equal(outcome.released, true);
  outcome.flush.forEach((work) => work());
  assert.equal(ran, 1);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-031#S6
test("time alone never releases the lock", () => {
  const lock = new EditLock();
  lock.acquire(1);
  assert.equal(lock.shouldDeferReload(), true);
  // No API depends on a clock: only a ready report of another render or release() ends it.
  assert.equal(lock.onPreviewReady(1).released, false);
  assert.equal(lock.isHeld, true);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-010#S7
test("a save of an unchanged open buffer needs no render (PERF-06)", () => {
  assert.equal(isUnchangedSave({ isActiveDocument: true, documentVersion: 7, stageVersion: 7 }), true);
  assert.equal(isUnchangedSave({ isActiveDocument: true, documentVersion: 8, stageVersion: 7 }), false);
  assert.equal(isUnchangedSave({ isActiveDocument: true, documentVersion: undefined, stageVersion: 7 }), false);
  assert.equal(isUnchangedSave({ isActiveDocument: false, documentVersion: 7, stageVersion: 7 }), false);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-031#S6
test("a ready of the same render that reports no open editor releases the lock", () => {
  const lock = new EditLock();
  lock.acquire(3);
  assert.equal(lock.onPreviewReady(3, true).released, false);
  assert.equal(lock.onPreviewReady(3).released, false, "a message without the field keeps the old rule");
  assert.equal(lock.onPreviewReady(3, false).released, true);
  assert.equal(lock.isHeld, false);
});

test("a changed dependency always re-renders, whatever version the stage shows", () => {
  const rendered = { shownStatus: "success", documentVersion: 7, stageVersion: 7 };
  assert.equal(needsRefresh({ ...rendered, isDependencyChange: true }), true, "include target changed");
  assert.equal(needsRefresh({ ...rendered, shownStatus: "recovery", isDependencyChange: true }), true);
});

test("a save of the already rendered buffer is skipped (PERF-06), any other state renders", () => {
  const rendered = { isDependencyChange: false, shownStatus: "success", documentVersion: 7, stageVersion: 7 };
  assert.equal(needsRefresh(rendered), false);
  assert.equal(needsRefresh({ ...rendered, shownStatus: "recovery" }), false);
  assert.equal(needsRefresh({ ...rendered, stageVersion: 6 }), true, "buffer changed since the render");
  assert.equal(needsRefresh({ ...rendered, stageVersion: undefined }), true);
  assert.equal(needsRefresh({ ...rendered, shownStatus: "error" }), true, "the shown error is retried");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-032#S1
test("an editor the page opened defers page updates and finished renders until it closes (STAB-03)", () => {
  const lock = new EditLock();
  const calls: string[] = [];
  lock.openPageEditor("edit-1");
  assert.equal(lock.pageEditorOpen, true);
  assert.equal(lock.shouldDeferReload(), true, "before its first autosave too");
  assert.equal(lock.shouldDeferResult(), true, "a render that finishes now waits as well");
  lock.defer("theme", () => calls.push("theme"));
  lock.defer("render-result", () => calls.push("render-result"));
  assert.deepEqual(lock.closePageEditor("edit-other"), [], "another editor's close changes nothing");
  assert.equal(lock.pageEditorOpen, true);
  for (const work of lock.closePageEditor("edit-1")) work();
  assert.deepEqual(calls, ["theme", "render-result"]);
  assert.equal(lock.shouldDeferReload(), false);
  assert.equal(lock.shouldDeferResult(), false);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-032#S3
test("the host lock alone defers page work but lets a finished render through", () => {
  const lock = new EditLock();
  lock.acquire(2);
  assert.equal(lock.shouldDeferReload(), true);
  assert.equal(lock.shouldDeferResult(), false, "an explicit refresh still renders while the host holds an edit");
});

test("closing the page editor while the host edit is held keeps the queued work for the host release", () => {
  const lock = new EditLock();
  let ran = 0;
  lock.openPageEditor("edit-1");
  lock.acquire(4);
  lock.defer("render", () => { ran += 1; });
  assert.deepEqual(lock.closePageEditor("edit-1"), [], "the host still applies the edit");
  lock.release().forEach((work) => work());
  assert.equal(ran, 1);
});

test("a host edit that ends with an error keeps page work waiting while the editor stays open", () => {
  const lock = new EditLock();
  let ran = 0;
  lock.openPageEditor("edit-1");
  lock.acquire(4);
  lock.defer("render", () => { ran += 1; });
  assert.deepEqual(lock.releaseHostEdit(), [], "the editor still shows the error and its text");
  assert.equal(lock.shouldDeferReload(), true);
  lock.closePageEditor().forEach((work) => work());
  assert.equal(ran, 1);
  const alone = new EditLock();
  alone.acquire(1);
  alone.defer("links", () => { ran += 1; });
  alone.releaseHostEdit().forEach((work) => work());
  assert.equal(ran, 2, "without a page editor the work runs at once");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-032#S3
test("release forgets the page editor (the page was replaced) and a replaced deferral is discarded", () => {
  const lock = new EditLock();
  const discarded: string[] = [];
  lock.openPageEditor("edit-1");
  lock.defer("render-result", () => undefined, () => discarded.push("first"));
  lock.defer("render-result", () => undefined, () => discarded.push("second"));
  assert.deepEqual(discarded, ["first"], "the older result is freed when a newer one replaces it");
  lock.drop("render-result");
  assert.deepEqual(discarded, ["first", "second"], "a dropped result is freed too");
  lock.release();
  assert.equal(lock.pageEditorOpen, false);
  assert.equal(lock.shouldDeferReload(), false);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-032#S9
// @tests_req SwRS-MDOKFSTUDIO-EDIT-032#S10
test("a document switch forgets the page editor and drops the old document's work (STAB-03)", () => {
  // An editor opened and left unchanged closes silently when the host flushes it before a switch.
  // The next document's render must not wait for it, and the old document's work must not run.
  const lock = new EditLock();
  const ran: string[] = [];
  const discarded: string[] = [];
  lock.openPageEditor("edit-1");
  lock.defer("render-result", () => ran.push("old result"), () => discarded.push("old result"));
  lock.defer("theme-render", () => ran.push("old theme render"));
  lock.forgetPage();
  assert.equal(lock.pageEditorOpen, false);
  assert.equal(lock.shouldDeferResult(), false, "the next document's render reaches the page at once");
  assert.equal(lock.shouldDeferReload(), false);
  assert.deepEqual(discarded, ["old result"], "the old result frees its stage");
  assert.deepEqual(lock.release(), [], "nothing of the old document is left to run");
  assert.deepEqual(ran, []);
  const held = new EditLock();
  held.openPageEditor("edit-2");
  held.acquire(3);
  held.forgetPage();
  assert.equal(held.isHeld, true, "a final save the host still applies keeps its lock");
  assert.equal(held.shouldDeferResult(), false);
});

// @tests_req SwRS-MDOKFSTUDIO-TABLE-019#S1
// @tests_req SwRS-MDOKFSTUDIO-TABLE-019#S2
test("a table cell editor records its source range at open and clears it when it closes", () => {
  const lock = new EditLock();
  assert.equal(lock.pageCellEditorRange, undefined);
  lock.openPageEditor("block-1");
  assert.equal(lock.pageCellEditorRange, undefined, "a block editor has no cell range");
  lock.openPageEditor("cell-1", { start: 20, length: 30 });
  assert.deepEqual(lock.pageCellEditorRange, { start: 20, length: 30 });
  lock.closePageEditor("other");
  assert.deepEqual(lock.pageCellEditorRange, { start: 20, length: 30 }, "another editor's close keeps it");
  lock.closePageEditor("cell-1");
  assert.equal(lock.pageCellEditorRange, undefined);
  lock.openPageEditor("cell-2", { start: 1, length: 2 });
  lock.forgetPage();
  assert.equal(lock.pageCellEditorRange, undefined);
  lock.openPageEditor("cell-3", { start: 1, length: 2 });
  lock.release();
  assert.equal(lock.pageCellEditorRange, undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-TABLE-019#S1
// @tests_req SwRS-MDOKFSTUDIO-TABLE-019#S2
test("a change before the cell editor's table moves its range, one inside it overlaps", () => {
  const lock = new EditLock();
  assert.equal(lock.trackPageCellEditor([{ rangeOffset: 0, rangeLength: 0, text: "x" }]), "none", "no cell editor");
  lock.openPageEditor("cell-1", { start: 20, length: 30 });
  assert.equal(lock.trackPageCellEditor([{ rangeOffset: 0, rangeLength: 0, text: "intro\n" }]), "tracked");
  assert.deepEqual(lock.pageCellEditorRange, { start: 26, length: 30 });
  assert.equal(lock.trackPageCellEditor([{ rangeOffset: 60, rangeLength: 5, text: "" }]), "tracked", "after the table: nothing moves");
  assert.deepEqual(lock.pageCellEditorRange, { start: 26, length: 30 });
  assert.equal(lock.trackPageCellEditor([{ rangeOffset: 30, rangeLength: 2, text: "yy" }]), "overlap");
  assert.deepEqual(lock.pageCellEditorRange, { start: 26, length: 30 }, "the range is kept for the caller to decide");
});
