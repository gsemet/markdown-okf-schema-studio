import * as assert from "node:assert/strict";
import { test } from "node:test";

import { createRuntimeHarness, RuntimeElement, type RuntimeHarness } from "./runtimeHarness";
import { openBlockEditorWithSource, patchMessage } from "./runtimeTestSupport";

/** Block editor scenarios: the caret of a clicked word, and what a new page render does to the editor. */

/** Opens the editor of the second block with `source`, after a click at `offset` of its `rendered` text. */
function openAtClick(harness: RuntimeHarness, rendered: string, offset: number, source: string): RuntimeElement {
  const block = harness.mappings[1];
  const node = { data: rendered, nodeValue: rendered, nodeType: 3, topAt: () => 0 };
  block.textNodes = [node];
  block.textContent = rendered;
  block.contains = () => true;
  harness.document.caretRangeFromPoint = () => ({ startContainer: node, startOffset: offset });
  harness.editModeButton.dispatch("click");
  harness.dispatchDocument("click", { target: block, clientX: 10, clientY: 10, preventDefault: () => undefined });
  harness.dispatchMessage({
    type: "previewEditSource",
    documentId: "file:///active.md",
    revision: 7,
    requestId: 11,
    editId: harness.messages.at(-1)?.editId,
    originalText: source,
  });
  const textarea = harness.createdElements.find((element) => element.tagName === "TEXTAREA");
  assert.ok(textarea);
  return textarea;
}

/** The source of `text` with `|` where the caret is. */
function caretShown(textarea: RuntimeElement): string {
  assert.equal(textarea.selectionStart, textarea.selectionEnd);
  return textarea.value.slice(0, textarea.selectionStart) + "|" + textarea.value.slice(textarea.selectionStart);
}

const clicks: Array<[string, string, number, string, string]> = [
  // [name, rendered text, clicked offset, source, expected "a|b"]
  // @tests_req SwRS-MDOKFSTUDIO-EDIT-007#S1
  ["after a word in bold", "Some bold text", 7, "Some **bold** text\n", "Some **bo|ld** text"],
  // @tests_req SwRS-MDOKFSTUDIO-EDIT-007#S2
  ["inside a link label", "See the label here", 10, "See [the label](https://x.y/z) here\n",
    "See [the la|bel](https://x.y/z) here"],
  // @tests_req SwRS-MDOKFSTUDIO-EDIT-007#S3
  ["on a text found twice", "a a a", 3, "a a a a\n", "a a a a|"],
];

for (const [name, rendered, offset, source, expected] of clicks) {
  test(`the editor opened by a click ${name} puts the caret at the clicked source position`, () => {
    const harness = createRuntimeHarness();
    assert.equal(caretShown(openAtClick(harness, rendered, offset, source)), expected);
  });
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-014#S7
// @tests_req SwRS-MDOKFSTUDIO-EDIT-015#S10
test("Tab and Enter stay with the text box when no editor rule applies", () => {
  const harness = createRuntimeHarness();
  const textarea = openBlockEditorWithSource(harness);
  // [name, source, selection, key]
  const native: Array<[string, string, [number, number], Record<string, unknown>]> = [
    ["Tab with Ctrl", "- a", [3, 3], { key: "Tab", ctrlKey: true }],
    ["Tab with Cmd", "- a", [3, 3], { key: "Tab", metaKey: true }],
    ["Tab with Alt", "- a", [3, 3], { key: "Tab", altKey: true }],
    ["Tab during a composition", "- a", [3, 3], { key: "Tab", isComposing: true }],
    ["Shift+Enter at the end of a list item", "- a", [3, 3], { key: "Enter", shiftKey: true }],
    ["Enter with Alt", "- a", [3, 3], { key: "Enter", altKey: true }],
    ["Enter during a composition", "- a", [3, 3], { key: "Enter", isComposing: true }],
    ["Enter with a selection", "- abc", [2, 4], { key: "Enter" }],
    ["Enter before the marker", "- a", [0, 0], { key: "Enter" }],
    ["Enter inside the marker", "- a", [1, 1], { key: "Enter" }],
    ["Enter inside an option marker", "- ( ) a", [3, 3], { key: "Enter" }],
  ];
  for (const [name, source, [start, end], init] of native) {
    textarea.value = source;
    textarea.setSelectionRange(start, end);
    let handled = 0;
    textarea.dispatch("keydown", {
      ...init,
      preventDefault: () => { handled += 1; },
      stopPropagation: () => { handled += 1; },
    });
    assert.equal(handled, 0, `${name}: not handled, so Ctrl+Tab still reaches VS Code`);
    assert.equal(textarea.value, source, name);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-016#S8
test("a page replaced before the save of an arrow move is rendered opens the remembered block", () => {
  const first = createRuntimeHarness();
  const textarea = openBlockEditorWithSource(first);
  textarea.value = "Second paragraph, changed\n";
  textarea.dispatch("input");
  textarea.setSelectionRange(textarea.value.length, textarea.value.length);
  textarea.dispatch("keydown", { key: "ArrowDown", preventDefault: () => undefined });
  assert.equal(first.messages.at(-1)?.final, true, "the save is in flight");

  const next = createRuntimeHarness({ savedState: first.getWebviewState(), previewStatus: "success" });
  next.flushTimers();
  const opens = next.messages.filter((message) => message.type === "previewEditOpen");
  assert.deepEqual(opens.map((message) => message.line), [100], "the editor of the next block is asked for");
  assert.equal(next.getWebviewState().pendingBlockNavigation, undefined, "the entry is cleared");
  next.dispatchMessage({
    type: "previewEditSource",
    documentId: "file:///active.md",
    revision: 7,
    requestId: 11,
    editId: opens[0]!.editId,
    originalText: "Next block\n",
  });
  const opened = next.createdElements.find((element) => element.tagName === "TEXTAREA");
  assert.ok(opened);
  assert.deepEqual(opened.selectionRange, [0, 0], "with the caret at its start");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-032#S5
test("a content patch closes the open block editor without cancelling its autosaved text", () => {
  const harness = createRuntimeHarness();
  const textarea = openBlockEditorWithSource(harness);
  textarea.value = "Second paragraph. Autosaved.";
  textarea.dispatch("input");
  harness.flushTimers();
  assert.equal(harness.messages.at(-1)?.final, false);
  assert.equal(harness.messages.at(-1)?.editedText, "Second paragraph. Autosaved.\n");
  const posted = harness.messages.length;
  assert.equal(harness.mappings[1].getAttribute("data-sphinx-preview-editing"), "true");
  harness.dispatchMessage(patchMessage());
  harness.flushTimers();
  assert.equal(harness.mappings[1].getAttribute("data-sphinx-preview-editing"), null, "the editor is closed");
  // Neither a cancel, which would restore the old text, nor a save of anything else.
  assert.deepEqual(harness.messages.slice(posted)
    .filter((message) => message.type === "previewEditCancel" || message.type === "previewEditSave"), []);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-039#S2
test("an editor built while the find field held the focus is an open edit: replace is refused, a click edits it", () => {
  const harness = createRuntimeHarness({ trackFocus: true });
  const identity = { documentId: "file:///active.md", revision: 7, requestId: 11 };
  const part = (name: string): RuntimeElement => {
    const found = harness.createdElements.find((element) => element.getAttribute(name) !== null);
    assert.ok(found, name);
    return found;
  };
  harness.editModeButton.dispatch("click");
  harness.dispatchDocument("click", { target: harness.mappings[1], preventDefault: () => undefined });
  const editId = harness.messages.at(-1)?.editId;
  harness.dispatchMessage({ type: "previewFindCommand", ...identity, command: "open" });
  harness.dispatchMessage({ type: "previewEditSource", ...identity, editId, originalText: "Second paragraph.\n" });
  const textarea = harness.createdElements.find((element) => element.tagName === "TEXTAREA");
  assert.ok(textarea);
  assert.equal(harness.document.activeElement, part("data-find-input"), "the editor did not take the focus");

  part("data-find-toggle-replace").dispatch("click");
  assert.equal(part("data-find-note").textContent, "Save or cancel the open edit before replacing.");
  assert.equal(part("data-find-toggle-replace").getAttribute("aria-expanded"), "false");

  const before = harness.messages.length;
  harness.dispatchDocument("click", { target: textarea, preventDefault: () => undefined });
  textarea.focus();
  textarea.value = "Second paragraph, edited.";
  textarea.dispatch("input", { target: textarea });
  harness.flushTimers();
  const posted = harness.messages.slice(before);
  assert.deepEqual(posted.map((message) => [message.type, message.editId, message.editedText]),
    [["previewEditSave", editId, "Second paragraph, edited.\n"]]);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-016#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-016#S7
test("ArrowUp on a changed block saves it, remembers the previous block and opens it once the page is patched", () => {
  const harness = createRuntimeHarness();
  const textarea = openBlockEditorWithSource(harness);
  harness.mappings[0].setAttribute("data-sphinx-preview-block", "block-first");
  textarea.value = "Second paragraph, changed\n";
  textarea.dispatch("input");
  textarea.setSelectionRange(0, 0);
  const before = harness.messages.length;
  textarea.dispatch("keydown", { key: "ArrowUp", preventDefault: () => undefined });
  const posted = harness.messages.slice(before);
  assert.deepEqual(posted.map((message) => [message.type, message.final]), [["previewEditSave", true]],
    "the save comes first: no block is asked for before the render");
  const pending = harness.getWebviewState().pendingBlockNavigation as Record<string, unknown>;
  assert.deepEqual([pending.blockId, pending.sourceLine, pending.caretPosition, pending.tableRowIndex],
    ["block-first", 1, "end", undefined]);

  const sent = harness.messages.length;
  harness.dispatchMessage(patchMessage());
  const open = harness.messages.slice(sent).find((message) => message.type === "previewEditOpen");
  assert.ok(open, "the previous block is asked for after the patch");
  assert.equal(open.line, 1);
  assert.equal(harness.getWebviewState().pendingBlockNavigation, undefined);
  harness.dispatchMessage({
    type: "previewEditSource",
    documentId: open.documentId,
    revision: open.revision,
    requestId: open.requestId,
    editId: open.editId,
    originalText: "Previous block\n",
  });
  const opened = harness.createdElements.filter((element) => element.tagName === "TEXTAREA").at(-1)!;
  assert.deepEqual(opened.selectionRange, [opened.value.length, opened.value.length], "with the caret at its end");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-016#S5
test("ArrowUp in the first block and ArrowDown in the last block keep the editor", () => {
  for (const [index, key] of [[0, "ArrowUp"], [2, "ArrowDown"]] as const) {
    const harness = createRuntimeHarness();
    harness.editModeButton.dispatch("click");
    harness.dispatchDocument("click", { target: harness.mappings[index], preventDefault: () => undefined });
    harness.dispatchMessage({
      type: "previewEditSource",
      documentId: "file:///active.md",
      revision: 7,
      requestId: 11,
      editId: harness.messages.at(-1)?.editId,
      originalText: "Only line\n",
    });
    const textarea = harness.createdElements.find((element) => element.tagName === "TEXTAREA")!;
    const caret = key === "ArrowUp" ? 0 : textarea.value.length;
    textarea.setSelectionRange(caret, caret);
    const before = harness.messages.length;
    let prevented = false;
    textarea.dispatch("keydown", { key, preventDefault: () => { prevented = true; } });
    assert.equal(prevented, false, key);
    assert.deepEqual(harness.messages.slice(before), [], key);
    assert.equal(textarea.removed, false, key);
  }
});

/** Where the focus may sit when the source arrives, and whether the text box then takes it. */
const FOCUS_CASES = [
  { where: "a select outside the editor", tag: "select", inside: false, takes: false },
  { where: "an editable element outside the editor", tag: "div", inside: false, takes: false },
  { where: "a text area outside the editor", tag: "textarea", inside: false, takes: false },
  { where: "the clicked element itself", tag: undefined, inside: false, takes: true },
  { where: "a control inside the editor frame", tag: "input", inside: true, takes: true },
] as const;

/** Clicks `target`, moves the focus as `where` says, then answers with `source`. */
function focusThenSource(
  harness: RuntimeHarness, target: RuntimeElement, source: string, where: (typeof FOCUS_CASES)[number],
): RuntimeElement | undefined {
  harness.editModeButton.dispatch("click");
  if (where.tag === undefined) target.focus();
  harness.dispatchDocument("click", { target, preventDefault: () => undefined, stopPropagation: () => undefined });
  const editId = harness.messages.at(-1)?.editId;
  let other: RuntimeElement | undefined;
  if (where.tag !== undefined) {
    other = new RuntimeElement({}, harness.windowState, 0, 20, where.tag);
    if (where.tag === "div") (other as unknown as { isContentEditable: boolean }).isContentEditable = true;
    if (where.inside) {
      const frame = harness.createdElements.find((element) =>
        element.getAttribute("data-sphinx-preview-block-editor") === "true");
      assert.ok(frame, "the editor frame is there before the source");
      frame.appendChild(other);
    }
    other.focus();
  }
  harness.dispatchMessage({
    type: "previewEditSource", documentId: "file:///active.md", revision: 7, requestId: 11, editId,
    originalText: source,
  });
  return other;
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-039#S1
test("a late block source leaves the focus in any other field, and takes it from the block or the frame", () => {
  for (const where of FOCUS_CASES) {
    const harness = createRuntimeHarness({ trackFocus: true });
    const other = focusThenSource(harness, harness.mappings[1], "Second paragraph.\n", where);
    const textarea = harness.createdElements.find((element) => element.tagName === "TEXTAREA");
    assert.ok(textarea, `${where.where}: the editor is built`);
    assert.equal(harness.document.activeElement, where.takes ? textarea : other, where.where);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-039#S3
test("a late table source leaves the focus in any other field, and takes it from the cell or the frame", () => {
  for (const where of FOCUS_CASES) {
    const harness = createRuntimeHarness({ trackFocus: true });
    const table = new RuntimeElement({
      "data-sphinx-source-end-line": "23",
      "data-sphinx-source-file": "/workspace/active.md",
      "data-sphinx-source-line": "20",
    }, harness.windowState, 100, 100, "table");
    const row = new RuntimeElement({}, harness.windowState, 100, 30, "tr");
    row.rowIndex = 1;
    const cell = new RuntimeElement({}, harness.windowState, 100, 30, "td");
    cell.cellIndex = 1;
    table.appendChild(row);
    row.appendChild(cell);
    const other = focusThenSource(harness, cell, "| A | B |\n| --- | --- |\n| x | y |\n", where);
    const input = harness.createdElements.filter((element) =>
      element.getAttribute("aria-label") === "Markdown table cell").at(-1);
    assert.ok(input, `${where.where}: the cell editor is built`);
    assert.equal(harness.document.activeElement, where.takes ? input : other, where.where);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-132#S1
test("the autosave of a large paste leaves the editor open with the caret at the end of the paste and the page unmoved", () => {
  const harness = createRuntimeHarness();
  const textarea = openBlockEditorWithSource(harness);
  const pasted = Array.from({ length: 90 }, (_, at) => "Pasted line " + at).join("\n");
  textarea.value = pasted;
  textarea.setSelectionRange(pasted.length, pasted.length);
  textarea.dispatch("input", { inputType: "insertFromPaste" });
  const scrolled = [harness.window.scrollX, harness.window.scrollY];
  harness.flushTimers();
  const save = harness.messages.at(-1);
  assert.equal(save?.type, "previewEditSave");
  assert.equal(save?.final, false);
  assert.equal(textarea.parentElement !== undefined && textarea.parentElement !== null, true, "the editor stays open");
  assert.deepEqual([textarea.selectionStart, textarea.selectionEnd], [pasted.length, pasted.length]);
  assert.deepEqual([harness.window.scrollX, harness.window.scrollY], scrolled);
});
