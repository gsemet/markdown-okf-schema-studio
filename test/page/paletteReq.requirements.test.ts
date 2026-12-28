/**
 * Requirement tests of the palette that need the whole page runtime: the paste into a table cell
 * editor and the stale submit of the figure form. Each test asserts the behaviour of the current code.
 */

import * as assert from "node:assert/strict";
import { test } from "node:test";

import { createRuntimeHarness, RuntimeElement, type RuntimeHarness } from "./runtimeHarness";
import {
  figureHarness, openBlockEditorWithSource, openTableCellEditorForTab, paletteButton, stubExecCommand, typeKey,
} from "./runtimeTestSupport";

// @tests_req SwRS-MDOKFSTUDIO-EDIT-112#S3
test("pasting into the text box of a table cell editor stays a native paste, whatever the clipboard holds", () => {
  const harness = createRuntimeHarness({ initialPaletteMode: "myst" });
  const control = openTableCellEditorForTab(harness).input();
  const before = harness.messages.length;
  let prevented = false;
  const event = (clipboardData: Record<string, unknown>): Record<string, unknown> => ({
    clipboardData, preventDefault: () => { prevented = true; },
  });
  const png = { type: "image/png", size: 8, dataUrl: "data:image/png;base64,aGVsbG8=" };
  control.dispatch("paste", event({
    getData: () => "",
    items: [{ kind: "file", type: "image/png", getAsFile: () => png }],
  }));
  control.dispatch("paste", event({
    getData: (type: string) => (type === "text/html" ? "<b>rich</b>" : "rich"),
    items: [],
  }));
  assert.equal(prevented, false, "the browser pastes");
  assert.equal(harness.messages.length, before, "no image and no conversion request reach the host");
});

const figureSource = [":::{figure} images/chip.png", ":alt: A chip", ":width: 60%", "", "The chip.", ":::"].join("\n");

const live = (harness: RuntimeHarness, attribute: string, name: string) =>
  harness.createdElements.find((element) => element.getAttribute(attribute) === name && !element.removed);

// @tests_req SwRS-MDOKFSTUDIO-EDIT-105#S10
test("a figure with a YAML option block, and a block without a figure, open no form and say why", () => {
  const status = (harness: RuntimeHarness) =>
    harness.createdElements.find((element) => element.getAttribute("data-sphinx-preview-edit-status") !== null)!.textContent;
  const yaml = figureHarness(":::{figure} a.png\n---\nwidth: 50%\n---\nCaption\n:::", 5);
  const before = yaml.textarea.value;
  paletteButton(yaml.harness, "figure").dispatch("click", { preventDefault: () => undefined, stopPropagation: () => undefined });
  assert.equal(status(yaml.harness), "This figure uses a YAML option block: edit it in the text box.");
  assert.equal(live(yaml.harness, "data-sphinx-figure-panel", "true"), undefined);
  assert.equal(yaml.textarea.value, before);

  const plain = createRuntimeHarness({ initialPaletteMode: "myst" });
  plain.editModeButton.dispatch("click");
  const figure = new RuntimeElement({
    "data-sphinx-source-file": "/workspace/active.md",
    "data-sphinx-source-line": "20",
    "data-sphinx-source-end-line": "20",
  }, plain.windowState, 100, 80, "figure");
  plain.dispatchDocument("mouseover", { target: figure });
  plain.flushFrames();
  const edit = plain.createdElements.find((element) => element.getAttribute("data-sphinx-figure-edit") !== null)!;
  edit.dispatch("click", { preventDefault: () => undefined, stopPropagation: () => undefined });
  plain.dispatchMessage({
    type: "previewEditSource", documentId: "file:///active.md", revision: 7, requestId: 11,
    editId: plain.messages.at(-1)!.editId, originalText: "Just a paragraph.\n",
  });
  assert.equal(status(plain), "No figure at the caret.");
  assert.equal(live(plain, "data-sphinx-figure-panel", "true"), undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-105#S10
test("a figure form submitted on a text that changed is closed without writing", () => {
  const stale = figureHarness(figureSource, 5);
  paletteButton(stale.harness, "figure").dispatch("click", { preventDefault: () => undefined, stopPropagation: () => undefined });
  assert.ok(live(stale.harness, "data-sphinx-figure-panel", "true"), "the form opens");
  live(stale.harness, "data-figure-field", "width")!.value = "300px";
  // The text changes without an input event, so the form's range is stale.
  stale.textarea.value = stale.textarea.value + "\nExtra line";
  const changed = stale.textarea.value;
  live(stale.harness, "data-figure-action", "apply")!.dispatch("click", { preventDefault: () => undefined });
  assert.equal(stale.calls.length, 0, "nothing is written");
  assert.equal(stale.textarea.value, changed);
  assert.equal(live(stale.harness, "data-sphinx-figure-panel", "true"), undefined, "the form is closed");

  const fresh = figureHarness(figureSource, 5);
  paletteButton(fresh.harness, "figure").dispatch("click", { preventDefault: () => undefined, stopPropagation: () => undefined });
  live(fresh.harness, "data-figure-field", "width")!.value = "300px";
  live(fresh.harness, "data-figure-action", "apply")!.dispatch("click", { preventDefault: () => undefined });
  assert.equal(fresh.calls.length, 1);
  assert.match(fresh.textarea.value, /:width: 300px/u);
});

const imageItem = (type: string, data: string, size = 8) => {
  const file = { type, size, dataUrl: "data:" + type + ";base64," + data };
  return { kind: "file", type, getAsFile: () => file };
};

function paste(textarea: RuntimeElement, data: { items?: unknown[]; html?: string; text?: string }): boolean {
  let prevented = false;
  textarea.dispatch("paste", {
    clipboardData: {
      items: data.items ?? [],
      getData: (type: string) => (type === "text/html" ? data.html ?? "" : type === "text/plain" ? data.text ?? "" : ""),
    },
    preventDefault: () => { prevented = true; },
  });
  return prevented;
}

const statusOf = (harness: RuntimeHarness) =>
  harness.createdElements.find((element) => element.getAttribute("data-sphinx-preview-edit-status") !== null)!;

/** A block editor holding `value` with `[start, end)` selected, its native edits recorded. */
function pasteEditor(value: string, start: number, end = start) {
  const harness = createRuntimeHarness();
  const textarea = openBlockEditorWithSource(harness);
  textarea.value = value;
  textarea.setSelectionRange(start, end);
  return { harness, textarea, calls: stubExecCommand(harness, textarea) };
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-111#S1
test("a pasted screenshot goes over the selection of the paste, is autosaved and leaves the usual status", () => {
  const { harness, textarea } = pasteEditor("Replace this. Keep.", 0, "Replace this.".length);
  const usual = statusOf(harness).textContent;
  assert.equal(paste(textarea, { items: [imageItem("image/png", "aGVsbG8=")] }), true);
  const request = harness.messages.at(-1)!;
  assert.equal(statusOf(harness).textContent, "Saving image…");
  // The writer moves on while the host saves the file.
  textarea.setSelectionRange(textarea.value.length, textarea.value.length);
  harness.dispatchMessage({ type: "previewPasteImageResult", editId: request.editId, ok: true, fileName: "image.png" });
  assert.equal(textarea.value, "![image.png](image.png)\n\nKeep.");
  assert.equal(statusOf(harness).textContent, usual);
  harness.flushTimers();
  const save = harness.messages.at(-1)!;
  assert.deepEqual(
    { type: save.type, final: save.final, text: String(save.editedText).includes("![image.png](image.png)\n\nKeep.") },
    { type: "previewEditSave", final: false, text: true },
  );
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-111#S2
test("of several pasted image files the first one of an accepted type is sent, and an image of 1 MB is sent", () => {
  const several = pasteEditor("", 0);
  const before = several.harness.messages.length;
  assert.equal(paste(several.textarea, { items: [
    imageItem("image/svg+xml", "c3Zn"), imageItem("image/webp", "d2VicA=="), imageItem("image/png", "cG5n"),
  ] }), true);
  assert.deepEqual(
    several.harness.messages.slice(before).map((message) => [message.type, message.mime, message.dataBase64]),
    [["previewPasteImage", "image/webp", "d2VicA=="]],
  );
  for (const type of ["image/jpeg", "image/gif"]) {
    const one = pasteEditor("", 0);
    paste(one.textarea, { items: [imageItem(type, "eA==", 1024 * 1024)] });
    assert.deepEqual([one.harness.messages.at(-1)!.type, one.harness.messages.at(-1)!.mime], ["previewPasteImage", type]);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-111#S3
test("a refused image shows the host's reason, or The image was not saved., and inserts nothing", () => {
  for (const [result, expected] of [
    [{ ok: false, reason: "No room left." }, "No room left."],
    [{ ok: false }, "The image was not saved."],
  ] as const) {
    const { harness, textarea, calls } = pasteEditor("Keep.", 0);
    paste(textarea, { items: [imageItem("image/png", "aGVsbG8=")] });
    const { editId } = harness.messages.at(-1)!;
    harness.dispatchMessage({ type: "previewPasteImageResult", editId: "other-edit", ok: true, fileName: "image.png" });
    assert.equal(statusOf(harness).textContent, "Saving image…");
    harness.dispatchMessage({ type: "previewPasteImageResult", editId, ...result });
    assert.equal(statusOf(harness).textContent, expected);
    assert.equal(textarea.value, "Keep.");
    assert.equal(calls.length, 0);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-111#S3
test("an image answered after the editor closed or while it finishes inserts nothing and leaves the status", () => {
  const gone = [["Escape", {}], ["Enter", { ctrlKey: true }]] as const;
  for (const [key, modifiers] of gone) {
    for (const result of [{ ok: true, fileName: "image.png" }, { ok: false, reason: "boom" }]) {
      const { harness, textarea, calls } = pasteEditor("Keep.", 0);
      paste(textarea, { items: [imageItem("image/png", "aGVsbG8=")] });
      const { editId } = harness.messages.at(-1)!;
      const status = statusOf(harness);
      typeKey(textarea, key, modifiers);
      const before = status.textContent;
      harness.dispatchMessage({ type: "previewPasteImageResult", editId, ...result });
      assert.equal(status.textContent, before, key);
      assert.equal(textarea.value, "Keep.", key);
      assert.equal(calls.length, 0, key);
    }
  }
});

/** Pastes rich text over `[start, end)` and returns the answer to give the pending request. */
function richPaste(value: string, start: number, end = start, text = "plain") {
  const editor = pasteEditor(value, start, end);
  assert.equal(paste(editor.textarea, { html: "<b>rich</b>", text }), true);
  const { editId } = editor.harness.messages.at(-1)!;
  const answer = (result: Record<string, unknown>) =>
    editor.harness.dispatchMessage({ type: "previewPasteHtmlResult", editId, ...result });
  return { ...editor, answer };
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-112#S1
test("converted rich text goes over the selection of the paste in one native edit, caret after it, and is autosaved", () => {
  const rich = richPaste("say this now", 4, 8);
  rich.textarea.setSelectionRange(0, 0);
  rich.answer({ ok: true, markdown: "**that**" });
  assert.equal(rich.textarea.value, "say **that** now");
  assert.deepEqual([rich.textarea.selectionStart, rich.textarea.selectionEnd], [12, 12]);
  assert.equal(rich.calls.length, 1, "one native edit, so one undo restores the text");
  rich.harness.flushTimers();
  const save = rich.harness.messages.at(-1)!;
  assert.deepEqual(
    { type: save.type, final: save.final, text: String(save.editedText).includes("say **that** now") },
    { type: "previewEditSave", final: false, text: true },
  );
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-112#S3
test("no conversion is asked after Cmd or Ctrl+Shift+V, without usable html, or over 1,000,000 characters", () => {
  const asks = (data: { html?: string; text?: string }, ...keys: Array<[string, Record<string, boolean>]>) => {
    const { harness, textarea } = pasteEditor("", 0);
    for (const [key, modifiers] of keys) typeKey(textarea, key, modifiers);
    const before = harness.messages.length;
    const prevented = paste(textarea, data);
    assert.equal(harness.messages.length, before + (prevented ? 1 : 0));
    return prevented;
  };
  const rich = { html: "<b>x</b>", text: "x" };
  assert.equal(asks(rich), true);
  assert.equal(asks(rich, ["v", { shiftKey: true, metaKey: true }]), false);
  assert.equal(asks(rich, ["V", { shiftKey: true, ctrlKey: true }]), false);
  for (const modifier of ["Shift", "Meta", "Control", "Alt"]) {
    assert.equal(asks(rich, ["V", { shiftKey: true, ctrlKey: true }], [modifier, {}]), false, modifier);
  }
  assert.equal(asks(rich, ["V", { shiftKey: true, ctrlKey: true }], ["ArrowLeft", {}]), true);
  assert.equal(asks({ text: "only text" }), false);
  assert.equal(asks({ html: " \n\t ", text: "x" }), false);
  assert.equal(asks({ html: "x".repeat(1_000_001), text: "x" }), false);
  assert.equal(asks({ html: "x".repeat(1_000_000), text: "x" }), true);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-112#S4
// @tests_req SwRS-MDOKFSTUDIO-EDIT-113#S9
test("a failed or empty conversion pastes the plain text over the remembered selection, or nothing without one", () => {
  for (const result of [{ ok: false, reason: "boom" }, { ok: true, markdown: "" }]) {
    const rich = richPaste("say this now", 4, 8);
    rich.textarea.setSelectionRange(0, 0);
    rich.answer(result);
    assert.equal(rich.textarea.value, "say plain now");
    assert.equal(rich.calls.length, 1, "one native edit, so one undo step");
    const nothing = richPaste("say this now", 4, 8, "");
    nothing.answer(result);
    assert.equal(nothing.textarea.value, "say this now");
    assert.equal(nothing.calls.length, 0);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-112#S4
test("an answer for another edit is ignored, and positions beyond the text are brought back to its end", () => {
  const rich = richPaste("a long line of text", 7, 11);
  rich.harness.dispatchMessage({ type: "previewPasteHtmlResult", editId: "other-edit", ok: true, markdown: "**no**" });
  assert.equal(rich.textarea.value, "a long line of text");
  rich.textarea.value = "cut";
  rich.answer({ ok: true, markdown: "**rich**" });
  assert.equal(rich.textarea.value, "cut**rich**");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-112#S4
test("nothing is inserted when the editor was closed, replaced or is finishing as the answer arrives", () => {
  const gone: Array<[string, (editor: ReturnType<typeof richPaste>) => void]> = [
    ["closed", (editor) => { typeKey(editor.textarea, "Escape"); }],
    ["finishing", (editor) => { typeKey(editor.textarea, "Enter", { ctrlKey: true }); }],
    ["replaced", (editor) => {
      typeKey(editor.textarea, "Escape");
      openBlockEditorWithSource(editor.harness);
    }],
  ];
  for (const [name, leave] of gone) {
    const rich = richPaste("say this now", 4, 8);
    leave(rich);
    rich.answer({ ok: true, markdown: "**rich**" });
    assert.equal(rich.textarea.value, "say this now", name);
    assert.equal(rich.calls.length, 0, name);
    const latest = rich.harness.createdElements
      .filter((element) => element.getAttribute("aria-label") === "Raw Markdown block").at(-1)!;
    assert.ok(!latest.value.includes("**rich**"), name);
  }
});
