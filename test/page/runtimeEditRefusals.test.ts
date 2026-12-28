import * as assert from "node:assert/strict";
import { test } from "node:test";

import { createRuntimeHarness, type RuntimeElement, type RuntimeHarness } from "./runtimeHarness";
import { openBlockEditorWithSource, paletteButton, stubExecCommand } from "./runtimeTestSupport";

/** A palette action in the running page: the edit without the native command, and what a refusal says. */

const status = (harness: RuntimeHarness): RuntimeElement =>
  harness.createdElements.find((element) => element.getAttribute("data-sphinx-preview-edit-status") !== null)!;

const slashMenuOpen = (harness: RuntimeHarness): boolean =>
  harness.createdElements.some((element) => element.getAttribute("data-slash-menu") === "true" && !element.removed);

/** Types `/` and `query` between `head` and `tail`, one input event per character. */
function typeQuery(textarea: RuntimeElement, head: string, query: string, tail: string): void {
  textarea.value = head + tail;
  let caret = head.length;
  for (const char of "/" + query) {
    textarea.value = textarea.value.slice(0, caret) + char + textarea.value.slice(caret);
    caret += 1;
    textarea.setSelectionRange(caret, caret);
    textarea.dispatch("input", { data: char, inputType: "insertText" });
  }
}

const enter = (textarea: RuntimeElement): void => {
  textarea.dispatch("keydown", { key: "Enter", preventDefault: () => undefined });
};

// @tests_req SwRS-MDOKFSTUDIO-EDIT-080#S2
test("without the native editing command, or when it declines, Bold splices the text and the editor reacts as to input", () => {
  for (const command of ["absent", "declines"]) {
    const harness = createRuntimeHarness();
    const textarea = openBlockEditorWithSource(harness);
    if (command === "declines") {
      stubExecCommand(harness, textarea);
      harness.document.execCommand = () => false;
    } else {
      assert.equal(harness.document.execCommand, undefined, "no native command on this page");
    }
    textarea.value = "say foo now";
    textarea.setSelectionRange(4, 7);
    const posted = harness.messages.length;
    paletteButton(harness, "bold").dispatch("click", { preventDefault: () => undefined });
    assert.equal(textarea.value, "say **foo** now", command);
    assert.deepEqual(textarea.selectionRange, [6, 9], command);
    harness.flushTimers();
    const saves = harness.messages.slice(posted).filter((message) => message.type === "previewEditSave");
    assert.deepEqual(saves.map((message) => [message.final, message.editedText]), [[false, "say **foo** now\n"]], command);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-080#S4
test("List table on a table that would lose content gives its reason in the editor's status line", () => {
  const harness = createRuntimeHarness({ initialPaletteMode: "myst" });
  const textarea = openBlockEditorWithSource(harness);
  const source = "| a | b |\n| - | - |\n| 1 | 2 | left over";
  textarea.value = source;
  textarea.setSelectionRange(3, 3);
  textarea.dispatch("keyup", { key: "ArrowRight" });
  paletteButton(harness, "listTable").dispatch("click", { preventDefault: () => undefined });
  assert.equal(textarea.value, source);
  assert.match(status(harness).textContent!, /text after its closing pipe that would be lost/u);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-080#S4
test("a slash command that refuses without a reason removes the query and leaves the status line", () => {
  const harness = createRuntimeHarness();
  const textarea = openBlockEditorWithSource(harness);
  typeQuery(textarea, "## Title ", "h2", "");
  assert.ok(slashMenuOpen(harness));
  status(harness).textContent = "as it was";
  enter(textarea);
  assert.equal(slashMenuOpen(harness), false);
  assert.equal(textarea.value, "## Title ", "the line is already a level 2 heading");
  assert.equal(status(harness).textContent, "as it was");
});
