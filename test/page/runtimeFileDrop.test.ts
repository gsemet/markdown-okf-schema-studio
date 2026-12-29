import * as assert from "node:assert/strict";
import { test } from "node:test";

import { createRuntimeHarness, type RuntimeElement, type RuntimeHarness } from "./runtimeHarness";
import { insertPointAfterLine, insertPointsOf, MOVE_IDENTIFIERS, openBlockEditorWithSource } from "./runtimeTestSupport";

/** Files dragged from the Explorer onto the page: the drop marker and the message to the host (features/fileDrop.ts). */

const MARKER = "sphinx-preview-insert-point--drop";

function explorerDrag(files: string[], extra: Record<string, unknown> = {}) {
  const data = { "text/uri-list": files.join("\r\n") };
  const counts = { prevented: 0 };
  return {
    counts,
    event: {
      dataTransfer: { types: Object.keys(data), getData: (format: string) => (data as Record<string, string>)[format] ?? "" },
      clientY: 0,
      relatedTarget: {},
      preventDefault: () => { counts.prevented += 1; },
      ...extra,
    },
  };
}

function marked(harness: RuntimeHarness): Array<string | null> {
  return harness.createdElements
    .filter((element) => element.className.split(" ").includes(MARKER))
    .map((element) => element.getAttribute("data-sphinx-insert-after-line"));
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-075#S1
test("files dragged over the page mark the nearest insertion bar and the drop posts their addresses", () => {
  const harness = createRuntimeHarness({ savedState: { editMode: true } });
  const before = harness.messages.length;
  const second = insertPointAfterLine(harness, 52);
  const y = second.getBoundingClientRect().top + 3;
  const over = explorerDrag(["file:///w/a.md", "file:///w/b.png"], { clientY: y });
  harness.dispatchDocument("dragover", over.event);
  assert.equal(over.counts.prevented > 0, true, "the page accepts the drop");
  assert.deepEqual(marked(harness), ["52"]);
  const drop = explorerDrag(["file:///w/a.md", "file:///w/b.png"], { clientY: y });
  harness.dispatchDocument("drop", drop.event);
  assert.deepEqual(marked(harness), [], "the marker goes away on the drop");
  const sent = harness.messages.slice(before).filter((message) => message.type === "previewDropFiles");
  assert.equal(sent.length, 1);
  assert.equal(JSON.stringify([sent[0]!.insertAfterLine, sent[0]!.uris]), JSON.stringify([52, ["file:///w/a.md", "file:///w/b.png"]]));
  assert.equal(sent[0]!.documentId, "file:///active.md");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-075#S3
test("a drag without files, or outside edit mode is left to the browser", () => {
  const plain = createRuntimeHarness({ savedState: { editMode: true } });
  const text = { dataTransfer: { types: ["text/plain"], getData: () => "x" }, clientY: 0, preventDefault: () => { throw new Error("prevented"); } };
  plain.dispatchDocument("dragover", text);
  plain.dispatchDocument("drop", text);
  assert.deepEqual(marked(plain), []);

  const reading = createRuntimeHarness({ savedState: { editMode: false } });
  const read = explorerDrag(["file:///w/a.md"]);
  reading.dispatchDocument("dragover", read.event);
  reading.dispatchDocument("drop", read.event);
  assert.equal(read.counts.prevented, 0);
  assert.deepEqual(marked(reading), []);
  assert.equal(reading.messages.some((message) => message.type === "previewDropFiles"), false);
});

test("leaving the window takes the marker away", () => {
  const harness = createRuntimeHarness({ savedState: { editMode: true } });
  const over = explorerDrag(["file:///w/a.md"], { clientY: 0 });
  harness.dispatchDocument("dragover", over.event);
  assert.equal(marked(harness).length, 1);
  harness.dispatchDocument("dragleave", { relatedTarget: null });
  assert.deepEqual(marked(harness), []);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-075#S3
test("a drag over the page with a block editor or a property editor open shows no marker and posts nothing", () => {
  const block = createRuntimeHarness();
  openBlockEditorWithSource(block);
  const property = createRuntimeHarness();
  property.frontmatterRow.setAttribute("data-okf-field", "title");
  property.frontmatterRow.setAttribute("data-okf-type", "text");
  property.frontmatterRow.setAttribute("data-okf-value", JSON.stringify("old"));
  property.frontmatterRow.setAttribute("data-okf-value-yaml", "old\n");
  property.editModeButton.dispatch("click");
  property.dispatchDocument("click", {
    target: property.frontmatterValueCell,
    preventDefault: () => undefined,
    stopPropagation: () => undefined,
  });
  assert.ok(property.createdElements.some((element) => element.tagName === "TEXTAREA"), "the property editor is open");
  for (const harness of [block, property]) {
    const before = harness.messages.length;
    const drag = explorerDrag(["file:///w/a.md"]);
    harness.dispatchDocument("dragover", drag.event);
    harness.dispatchDocument("drop", drag.event);
    assert.equal(drag.counts.prevented, 0);
    assert.deepEqual(marked(harness), []);
    assert.equal(harness.messages.slice(before).some((message) => message.type === "previewDropFiles"), false);
  }
});

const NOTICE = "sphinx-preview-drop-notice";
const OUTSIDE = "Only files inside a workspace folder can be dropped.";

/** The drop notices the page shows: those still attached to an element of the page. */
function notices(harness: RuntimeHarness): RuntimeElement[] {
  return harness.createdElements.filter((element) => element.className === NOTICE && element.parentElement !== undefined);
}

/** Drops a file at the bar after source line 52. */
function dropAtSecondBar(harness: RuntimeHarness): RuntimeElement {
  const bar = insertPointAfterLine(harness, 52);
  harness.dispatchDocument("drop", explorerDrag(["file:///w/a.md"], { clientY: bar.getBoundingClientRect().top + 3 }).event);
  return bar;
}

/** The drops the page sent, in order. */
function drops(harness: RuntimeHarness): Array<Record<string, unknown>> {
  return harness.messages.filter((message) => message.type === "previewDropFiles");
}

/** The host's answer to a drop (the last one unless `sent` names another): it echoes the drop's id. */
function answer(harness: RuntimeHarness, result: Record<string, unknown>, sent = drops(harness).at(-1)): void {
  harness.dispatchMessage({ type: "previewBlocksResult", ...MOVE_IDENTIFIERS, op: "drop", dropId: sent?.dropId, ...result });
}

/** Drops a file on a bar, found by its own position. */
function dropOn(harness: RuntimeHarness, bar: RuntimeElement): void {
  harness.dispatchDocument("drop", explorerDrag(["file:///w/a.md"], { clientY: bar.getBoundingClientRect().top + 3 }).event);
}

/** The reason a drop next to an included block is refused with. */
const INCLUDED = "Text cannot be pasted next to a block that comes from an included file.";

// @tests_req SwRS-MDOKFSTUDIO-EDIT-075#S5
test("among bars that share one line, as those of included blocks do, the notice shows at the bar of the drop", () => {
  const harness = createRuntimeHarness({ savedState: { editMode: true } });
  // Two included blocks: both carry the lines of the include directive.
  for (const block of [harness.mappings[1]!, harness.mappings[2]!]) {
    block.setAttribute("data-sphinx-preview-included", "true");
    block.setAttribute("data-sphinx-source-line", "50");
    block.setAttribute("data-sphinx-source-end-line", "52");
  }
  harness.editModeButton.dispatch("click");
  harness.editModeButton.dispatch("click");
  const [first, second] = insertPointsOf(harness).filter((point) => point.getAttribute("data-sphinx-insert-after-line") === "52");
  assert.ok(first && second && first.getBoundingClientRect().top < second.getBoundingClientRect().top);
  dropOn(harness, second);
  answer(harness, { ok: false, reason: INCLUDED });
  assert.equal(notices(harness).length, 1);
  assert.equal(notices(harness)[0]!.parentElement, second);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-075#S5
test("a refusal that arrives after a second drop shows at the bar of its own drop", () => {
  const harness = createRuntimeHarness({ savedState: { editMode: true } });
  const early = insertPointAfterLine(harness, 1);
  dropOn(harness, early);
  dropAtSecondBar(harness);
  answer(harness, { ok: false, reason: OUTSIDE }, drops(harness)[0]);
  assert.equal(notices(harness).length, 1);
  assert.equal(notices(harness)[0]!.parentElement, early);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-075#S5
test("the late answer of an accepted earlier drop leaves the notice of a later refused one", () => {
  const harness = createRuntimeHarness({ savedState: { editMode: true } });
  dropOn(harness, insertPointAfterLine(harness, 1));
  const bar = dropAtSecondBar(harness);
  answer(harness, { ok: false, reason: OUTSIDE });
  answer(harness, { ok: true }, drops(harness)[0]);
  assert.equal(notices(harness).length, 1);
  assert.equal(notices(harness)[0]!.parentElement, bar);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-075#S5
test("bars built again within the 6 seconds keep the notice, at the bar of the same block, for the rest of its time", () => {
  const harness = createRuntimeHarness({ savedState: { editMode: true } });
  const bar = dropAtSecondBar(harness);
  answer(harness, { ok: false, reason: OUTSIDE });
  harness.advanceTimers(2_000);
  // Edit mode off takes every bar away, on makes new ones.
  harness.editModeButton.dispatch("click");
  harness.editModeButton.dispatch("click");
  const rebuilt = insertPointAfterLine(harness, 52);
  assert.notEqual(rebuilt, bar);
  assert.equal(notices(harness)[0]!.parentElement, rebuilt);
  harness.advanceTimers(3_999);
  assert.equal(notices(harness).length, 1);
  harness.advanceTimers(1);
  assert.equal(notices(harness).length, 0, "gone after 6 seconds");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-075#S5
test("a refused drop shows one notice with the reason at the bar that took the files", () => {
  const harness = createRuntimeHarness({ savedState: { editMode: true } });
  const bar = dropAtSecondBar(harness);
  assert.equal(notices(harness).length, 0, "nothing before the answer");
  answer(harness, { ok: false, reason: OUTSIDE });
  const shown = notices(harness);
  assert.equal(shown.length, 1);
  assert.equal(shown[0]!.parentElement, bar);
  assert.equal(shown[0]!.textContent, "Drop refused: " + OUTSIDE);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-075#S5
test("the drop notice goes away after 6 seconds, a new refusal replaces it, an accepted drop removes it", () => {
  const harness = createRuntimeHarness({ savedState: { editMode: true } });
  dropAtSecondBar(harness);
  answer(harness, { ok: false, reason: OUTSIDE });
  harness.advanceTimers(5_999);
  assert.equal(notices(harness).length, 1);
  harness.advanceTimers(1);
  assert.equal(notices(harness).length, 0);

  dropAtSecondBar(harness);
  answer(harness, { ok: false, reason: OUTSIDE });
  harness.advanceTimers(4_000);
  dropAtSecondBar(harness);
  answer(harness, { ok: false, reason: "This file is read-only in VS Code." });
  assert.deepEqual(notices(harness).map((element) => element.textContent), ["Drop refused: This file is read-only in VS Code."]);
  harness.advanceTimers(5_999);
  assert.equal(notices(harness).length, 1, "the new notice has its own 6 seconds");

  dropAtSecondBar(harness);
  answer(harness, { ok: true });
  assert.equal(notices(harness).length, 0);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-075#S5
test("the drop notice is text hidden from screen readers, takes no focus, and the reason is announced once", () => {
  const harness = createRuntimeHarness({ savedState: { editMode: true }, trackFocus: true });
  dropAtSecondBar(harness);
  const focused = harness.document.activeElement;
  answer(harness, { ok: false, reason: "<b>not markup</b>" });
  const notice = notices(harness)[0]!;
  assert.equal(notice.textContent, "Drop refused: <b>not markup</b>");
  assert.equal(notice.innerHTML, "");
  assert.equal(notice.getAttribute("aria-hidden"), "true");
  assert.equal(notice.getAttribute("role"), null);
  assert.equal(notice.getAttribute("aria-live"), null);
  assert.equal(notice.getAttribute("tabindex"), null);
  assert.equal(harness.document.activeElement, focused);
  const status = harness.createdElements.find((element) => element.className === "sphinx-preview-selection-status")!;
  assert.equal(status.textContent, "<b>not markup</b>", "the status element keeps the reason as before");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-075#S3
// @tests_req SwRS-MDOKFSTUDIO-EDIT-075#S5
test("a refused paste of blocks and an ignored drag show no drop notice", () => {
  const harness = createRuntimeHarness({ savedState: { editMode: true } });
  dropAtSecondBar(harness);
  harness.dispatchMessage({ type: "previewBlocksResult", ...MOVE_IDENTIFIERS, op: "paste", ok: false, reason: OUTSIDE });
  assert.equal(notices(harness).length, 0);

  const reading = createRuntimeHarness({ savedState: { editMode: false } });
  reading.dispatchDocument("drop", explorerDrag(["file:///w/a.md"]).event);
  assert.equal(reading.messages.some((message) => message.type === "previewDropFiles"), false);
  assert.equal(notices(reading).length, 0);
});
