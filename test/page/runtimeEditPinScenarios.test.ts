import * as assert from "node:assert/strict";
import { test } from "node:test";

import { createRuntimeHarness, type RuntimeElement } from "./runtimeHarness";
import {
  blockEditorOf, cellEditorOf, insertPointAfterLine, openBlockEditorWithSource, openTableCellEditorForTab, plainClick,
} from "./runtimeTestSupport";

/** The pin a final save carries: where the edited element sits on screen (features/scrollCore.ts). */

const KEY = { preventDefault: () => undefined, stopPropagation: () => undefined };

/** Types in the first body cell of a table with rectangle `rect`, commits with Enter, returns the save. */
function saveCell(rect: { top: number; height: number }, editorTop?: number) {
  const harness = createRuntimeHarness();
  let table: RuntimeElement | undefined;
  const { input } = openTableCellEditorForTab(harness, {
    beforeSource: (element) => {
      table = element;
    },
  });
  table!.rectProvider = () => ({ ...rect, bottom: rect.top + rect.height });
  if (editorTop !== undefined) {
    cellEditorOf(harness).rectProvider = () => ({ top: editorTop, height: 30, bottom: editorTop + 30 });
  }
  input().value = "typed";
  input().dispatch("input");
  input().dispatch("keydown", { key: "Enter", ...KEY });
  const save = harness.messages.filter((message) => message.type === "previewEditSave").at(-1);
  assert.equal(save?.final, true);
  return save!;
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-035#S2
test("a cell save carries the line and viewport top of its table, the editor's when the table is hidden", () => {
  const visible = saveCell({ top: 140, height: 100 });
  assert.equal(visible.pinLine, 20);
  assert.equal(visible.pinViewportTop, 140);

  const hidden = saveCell({ top: 0, height: 0 }, 260);
  assert.equal(hidden.pinLine, 20);
  assert.equal(hidden.pinViewportTop, 260);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-035#S3
test("a viewport top beyond 100000 px, or not finite, leaves the save without pin fields", () => {
  for (const top of [100_001, -100_001, Number.NaN, Number.POSITIVE_INFINITY]) {
    const harness = createRuntimeHarness();
    const textarea = openBlockEditorWithSource(harness);
    harness.mappings[1].rectProvider = () => ({ top, height: 40, bottom: top + 40 });
    textarea.value = "Changed";
    textarea.dispatch("input");
    textarea.dispatch("keydown", { key: "Enter", ctrlKey: true, ...KEY });
    const save = harness.messages.filter((message) => message.type === "previewEditSave").at(-1);
    assert.equal(save?.final, true, String(top));
    assert.equal("pinLine" in save!, false, String(top));
    assert.equal("pinViewportTop" in save!, false, String(top));
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-035#S1
test("the pin of a hidden paragraph is its frame top plus the palette shift; an insertion pins the line after its bar", () => {
  const harness = createRuntimeHarness();
  harness.windowState.scrollY = 200;
  harness.dispatchWindow("scroll");
  harness.flushFrames();
  harness.windowState.paletteHeight = 40;
  const textarea = openBlockEditorWithSource(harness);
  assert.equal(harness.windowState.scrollY, 240, "opening scrolled by the palette shift");
  textarea.value = "Changed";
  textarea.dispatch("input");
  harness.mappings[1].rectProvider = () => ({ top: 0, height: 0, bottom: 0 });
  // The frame is the host of the palette and the editor.
  blockEditorOf(harness.mappings[1]).parentElement!.rectProvider = () => ({ top: 180, height: 80, bottom: 260 });
  textarea.dispatch("keydown", { key: "Enter", ctrlKey: true, ...KEY });
  const save = harness.messages.filter((message) => message.type === "previewEditSave").at(-1);
  assert.equal(save?.final, true);
  assert.equal(save?.pinLine, 50);
  assert.equal(save?.pinViewportTop, 220);

  const inserting = createRuntimeHarness();
  inserting.editModeButton.dispatch("click");
  insertPointAfterLine(inserting, 52).childElements[0]!.dispatch("click", plainClick());
  if (!inserting.createdElements.some((element) => element.tagName === "TEXTAREA")) {
    inserting.dispatchMessage({
      type: "previewEditSource", documentId: "file:///active.md", revision: 7, requestId: 11,
      editId: inserting.messages.at(-1)?.editId, originalText: "",
    });
  }
  const box = inserting.createdElements.filter((element) => element.tagName === "TEXTAREA").at(-1)!;
  box.value = "New block";
  box.dispatch("input");
  box.dispatch("keydown", { key: "Enter", ctrlKey: true, ...KEY });
  const added = inserting.messages.filter((message) => message.type === "previewEditSave").at(-1);
  assert.equal(added?.final, true);
  assert.equal(added?.pinLine, 53, "the line after the bar");
});
