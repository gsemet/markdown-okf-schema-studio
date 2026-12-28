import * as assert from "node:assert/strict";
import { test } from "node:test";

import { createRuntimeHarness } from "./runtimeHarness";
import { openBlockEditorWithSource, patchMessage } from "./runtimeTestSupport";

/** Turning edit mode on and off, and what leaving it saves and tidies up (features/editMode.ts). */

// @tests_req SwRS-MDOKFSTUDIO-EDIT-002#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-002#S2
test("the Edit button posts the new mode, then shows it on the page and on the button", () => {
  const harness = createRuntimeHarness();
  const page = harness.documentElement;
  const button = harness.editModeButton;
  const atSwitch: unknown[] = [];
  const setAttribute = page.setAttribute.bind(page);
  page.setAttribute = (name: string, value: string): void => {
    if (name === "data-sphinx-preview-edit-mode") atSwitch.push(harness.messages.at(-1));
    setAttribute(name, value);
  };
  for (const [on, tooltip] of [[true, "Exit edit mode"], [false, "Edit mode"]] as const) {
    button.dispatch("click");
    const posted = atSwitch.at(-1) as { type?: string; editMode?: boolean; documentId?: string };
    assert.deepEqual([posted.type, posted.editMode, posted.documentId],
      ["previewEditModeChanged", on, "file:///active.md"], "posted before the page changes");
    assert.equal(page.getAttribute("data-sphinx-preview-edit-mode"), on ? "on" : "off");
    assert.equal(button.getAttribute("data-edit-mode"), on ? "on" : "off");
    assert.equal(button.getAttribute("aria-pressed"), String(on));
    assert.equal(button.getAttribute("title"), tooltip);
    assert.equal(button.getAttribute("data-tooltip"), tooltip);
  }
  assert.equal(atSwitch.length, 2);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-002#S3
test("leaving edit mode posts the mode, then one final save of the typed text, and closes on the next render", () => {
  const harness = createRuntimeHarness();
  const textarea = openBlockEditorWithSource(harness);
  textarea.value = "typed before leaving";
  textarea.dispatch("input", { target: textarea });
  const before = harness.messages.length;
  harness.editModeButton.dispatch("click");
  const posted = harness.messages.slice(before);
  assert.deepEqual(posted.map((message) => message.type), ["previewEditModeChanged", "previewEditSave"]);
  assert.equal(posted[0].editMode, false);
  assert.deepEqual([posted[1].editedText, posted[1].final], ["typed before leaving\n", true]);
  assert.equal(textarea.parentElement?.removed, false, "the editor waits for the render");
  harness.flushTimers();
  assert.equal(harness.messages.length, before + 2, "no autosave follows the final save");
  harness.dispatchMessage(patchMessage());
  assert.equal(harness.documentElement.getAttribute("data-sphinx-preview-block-editing"), null);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-002#S4
test("turning edit mode off closes an editor still waiting for its source, without save or cancel", () => {
  const harness = createRuntimeHarness({ savedState: { editMode: true } });
  harness.dispatchDocument("click", { target: harness.mappings[1], preventDefault: () => undefined });
  assert.equal(harness.messages.at(-1)?.type, "previewEditOpen");
  assert.equal(harness.documentElement.getAttribute("data-sphinx-preview-block-editing"), "true");
  const before = harness.messages.length;
  harness.editModeButton.dispatch("click");
  assert.equal(harness.documentElement.getAttribute("data-sphinx-preview-block-editing"), null, "closed at once");
  assert.deepEqual(harness.messages.slice(before).map((message) => message.type), ["previewEditModeChanged"]);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-002#S6
test("turning edit mode off with nothing selected and no rename field changes nothing else", () => {
  const harness = createRuntimeHarness({ savedState: { editMode: true } });
  const before = harness.messages.length;
  const created = harness.createdElements.length;
  harness.editModeButton.dispatch("click");
  assert.deepEqual(harness.messages.slice(before).map((message) => message.type), ["previewEditModeChanged"]);
  assert.equal(harness.createdElements.slice(created).some((element) =>
    element.className.split(" ").includes("sphinx-preview-selection-status")), false, "no selection status");
  harness.dispatchDocument("mouseover", { target: harness.mappings[1] });
  harness.flushFrames();
  assert.equal(harness.mappings.some((block) => block.getAttribute("data-sphinx-preview-edit-hover") !== null), false);
});
