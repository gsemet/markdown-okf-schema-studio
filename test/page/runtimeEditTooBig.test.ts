import * as assert from "node:assert/strict";
import { test } from "node:test";

import { EDIT_TOO_BIG_MESSAGE, MAX_EDIT_TEXT_LENGTH, MAX_FIELD_NAME_LENGTH } from "../../src/core/protocol/editLimits";
import { createRuntimeHarness, type RuntimeElement, type RuntimeHarness } from "./runtimeHarness";
import { findButton } from "./runtimeTestSupport";

/**
 * CR-606: a block edit above the cap the host accepts is not posted. The editor stays open with
 * its text and says the edit is too big, so the text is never lost to a refused message.
 */

function openWithSource(harness: RuntimeHarness, originalText: string): RuntimeElement {
  harness.editModeButton.dispatch("click");
  harness.dispatchDocument("click", { target: harness.mappings[1], preventDefault: () => undefined });
  harness.dispatchMessage({
    type: "previewEditSource",
    documentId: "file:///active.md",
    revision: 7,
    requestId: 11,
    editId: harness.messages.at(-1)?.editId,
    originalText,
  });
  const textarea = harness.createdElements.find((element) => element.tagName === "TEXTAREA");
  assert.ok(textarea);
  return textarea;
}

const saves = (harness: RuntimeHarness): Array<Record<string, unknown>> =>
  harness.messages.filter((message) => message.type === "previewEditSave");

// @tests_req SwRS-MDOKFSTUDIO-BLOCK-291#S1
test("a block edit over the cap posts no save, shows the too-big message and keeps the editor open with its text", () => {
  const harness = createRuntimeHarness();
  const textarea = openWithSource(harness, "short\n");
  const big = "x".repeat(MAX_EDIT_TEXT_LENGTH + 1);
  textarea.value = big;
  textarea.dispatch("input");
  harness.flushTimers();
  findButton(harness, "Done editing").dispatch("click");
  assert.deepEqual(saves(harness), [], "nothing over the cap is posted");
  assert.equal(harness.mappings[1].getAttribute("data-sphinx-preview-editing"), "true", "the editor stays open");
  assert.equal(textarea.value, big, "the text is kept");
  assert.ok(
    harness.createdElements.some((element) => element.textContent === EDIT_TOO_BIG_MESSAGE),
    "the message is shown",
  );
});

// @tests_req SwRS-MDOKFSTUDIO-BLOCK-291#S1
test("a block edit at the cap is still posted", () => {
  const harness = createRuntimeHarness();
  const textarea = openWithSource(harness, "short\n");
  textarea.value = "y".repeat(MAX_EDIT_TEXT_LENGTH - 1);
  textarea.dispatch("input");
  harness.flushTimers();
  findButton(harness, "Done editing").dispatch("click");
  assert.equal(saves(harness).length > 0, true);
});

const frontmatterSaves = (harness: RuntimeHarness): Array<Record<string, unknown>> =>
  harness.messages.filter((message) => message.type === "previewFrontmatterSave");

const tooBigShown = (harness: RuntimeHarness): boolean =>
  harness.createdElements.some((element) => element.textContent === EDIT_TOO_BIG_MESSAGE);

// @tests_req SwRS-MDOKFSTUDIO-BLOCK-291#S1
test("a frontmatter field value edit on a field name over the cap posts nothing and keeps the editor open with its text", () => {
  const harness = createRuntimeHarness();
  harness.frontmatterRow.setAttribute("data-okf-field", "k".repeat(MAX_FIELD_NAME_LENGTH + 1));
  harness.frontmatterRow.setAttribute("data-okf-type", "text");
  harness.frontmatterRow.setAttribute("data-okf-value", JSON.stringify("old"));
  harness.frontmatterRow.setAttribute("data-okf-value-yaml", "old\n");
  harness.editModeButton.dispatch("click");
  harness.dispatchDocument("click", {
    target: harness.frontmatterValueCell,
    preventDefault: () => undefined,
    stopPropagation: () => undefined,
  });
  const textarea = harness.createdElements.find((element) => element.tagName === "TEXTAREA");
  assert.ok(textarea);
  textarea.value = "new text";
  textarea.dispatch("input");
  textarea.dispatch("blur");
  assert.deepEqual(frontmatterSaves(harness), [], "nothing over the cap is posted");
  assert.equal(textarea.value, "new text", "the text is kept");
  assert.equal(textarea.disabled, false, "the editor is still usable");
  assert.equal(textarea.removed ?? false, false, "the editor stays open");
  assert.equal(tooBigShown(harness), true, "the message is shown");
});

// @tests_req SwRS-MDOKFSTUDIO-BLOCK-291#S1
test("a frontmatter key rename over the cap posts nothing and keeps the key editor open with its text", () => {
  const harness = createRuntimeHarness({ mapFrontmatter: true });
  harness.editModeButton.dispatch("click");
  harness.dispatchDocument("click", {
    target: harness.frontmatterNameCell,
    preventDefault: () => undefined,
    stopPropagation: () => undefined,
  });
  const keyInput = harness.createdElements.find((element) =>
    element.getAttribute("aria-label") === "Frontmatter key lifecycle");
  assert.ok(keyInput);
  const big = "n".repeat(MAX_FIELD_NAME_LENGTH + 1);
  keyInput.value = big;
  keyInput.dispatch("blur");
  assert.deepEqual(frontmatterSaves(harness), [], "nothing over the cap is posted");
  assert.equal(keyInput.value, big, "the text is kept");
  assert.equal(keyInput.disabled, false, "the editor is still usable");
  assert.equal(tooBigShown(harness), true, "the message is shown");

  keyInput.value = "n".repeat(MAX_FIELD_NAME_LENGTH);
  keyInput.dispatch("blur");
  assert.equal(frontmatterSaves(harness).length, 1, "a name at the cap is posted");
});
