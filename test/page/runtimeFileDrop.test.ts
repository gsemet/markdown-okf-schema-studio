import * as assert from "node:assert/strict";
import { test } from "node:test";

import { createRuntimeHarness, type RuntimeHarness } from "./runtimeHarness";
import { insertPointAfterLine, openBlockEditorWithSource } from "./runtimeTestSupport";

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
