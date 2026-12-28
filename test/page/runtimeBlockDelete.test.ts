import * as assert from "node:assert/strict";
import { test } from "node:test";

import { createRuntimeHarness, RuntimeElement, type RuntimeHarness } from "./runtimeHarness";
import {
  findButton,
  insertPointAfterLine,
  insertPointsOf,
  moveButton,
  MOVE_IDENTIFIERS,
  openBlockEditorWithSource,
  patchMessage,
  openMoveTextarea,
  plainClick,
} from "./runtimeTestSupport";

/**
 * Delete block (CR-439): the button of the bar, Delete and Backspace on a block selection, the
 * selection after the delete, and the final save of an erased editor (features/blockMoves.ts,
 * blockSelectionView.ts, blockEditor.ts, modules/deleteBlockButton.ts).
 */

const SELECTED = "data-sphinx-preview-block-selected";

function selectedLines(harness: RuntimeHarness): number[] {
  return harness.mappings
    .filter((block) => block.getAttribute(SELECTED) !== null)
    .map((block) => Number(block.getAttribute("data-sphinx-source-line")));
}

function shiftClick(harness: RuntimeHarness, block: RuntimeElement): void {
  harness.dispatchDocument("click", {
    target: block, shiftKey: true, preventDefault: () => undefined, stopPropagation: () => undefined,
  });
}

const key = (name: string, extra: Record<string, unknown> = {}): Record<string, unknown> => ({
  key: name, preventDefault: () => undefined, stopPropagation: () => undefined, ...extra,
});

function deleteButton(harness: RuntimeHarness, afterLine: number): RuntimeElement | undefined {
  return insertPointAfterLine(harness, afterLine).childElements.find((element) =>
    element.className.split(" ").includes("sphinx-preview-delete"));
}

const deletes = (harness: RuntimeHarness, from = 0): Array<Record<string, unknown>> =>
  harness.messages.slice(from).filter((message) => message.type === "previewBlocksDelete");

const finalSaves = (harness: RuntimeHarness): Array<Record<string, unknown>> =>
  harness.messages.filter((message) => message.type === "previewEditSave" && message.final === true);

// @tests_req SwRS-MDOKFSTUDIO-EDIT-048#S2
// @tests_req SwRS-MDOKFSTUDIO-EDIT-020#S4
test("every body bar holds a Delete block button right after the down arrow", () => {
  const harness = createRuntimeHarness({ savedState: { editMode: true } });
  for (const line of [1, 52, 100]) {
    const button = deleteButton(harness, line);
    assert.ok(button, `a Delete block button after line ${line}`);
    assert.equal(button.tagName, "BUTTON");
    assert.equal(button.getAttribute("type"), "button");
    assert.equal(button.getAttribute("aria-label"), "Delete block");
    assert.equal(button.getAttribute("title"), "Delete block");
    assert.equal(button.textContent, "×");
    const children = insertPointAfterLine(harness, line).childElements;
    assert.equal(children.indexOf(button), children.indexOf(moveButton(harness, line, "down")) + 1);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-048#S2
// @tests_req SwRS-MDOKFSTUDIO-EDIT-020#S3
test("the properties bar and the Start writing bar have no Delete block button", () => {
  const withProperties = createRuntimeHarness({
    mapFrontmatter: true, propertiesMapped: true, savedState: { editMode: true },
  });
  const empty = createRuntimeHarness({ savedState: { editMode: true }, emptyBody: true, previewStatus: "success" });
  for (const harness of [withProperties, empty]) {
    const withDelete = insertPointsOf(harness).filter((point) => point.childElements.some((element) =>
      element.className.split(" ").includes("sphinx-preview-delete")));
    for (const point of withDelete) {
      assert.notEqual(point.getAttribute("data-sphinx-insert-after-line"), "0");
      assert.equal(point.className.includes("--start"), false);
    }
  }
  const controls = (point: RuntimeElement): string[] =>
    point.childElements.filter((element) => element.tagName === "BUTTON").map((element) => element.textContent ?? "");
  assert.deepEqual(controls(insertPointAfterLine(withProperties, 0)), ["+"], "the bar after the properties table");
  assert.deepEqual(insertPointsOf(empty).map(controls), [["Start writing"]]);
  const frontmatterOnly = createRuntimeHarness({
    emptyBody: true, mapFrontmatter: true, propertiesMapped: true, previewStatus: "success", savedState: { editMode: true },
  });
  assert.deepEqual(insertPointsOf(frontmatterOnly).map(controls), [["Start writing"]]);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-048#S2
// @tests_req SwRS-MDOKFSTUDIO-EDIT-023#S6
// @tests_req SwRS-MDOKFSTUDIO-EDIT-020#S4
test("the bar of an included block has no Delete block button", () => {
  const harness = createRuntimeHarness({ savedState: { editMode: true } });
  harness.mappings[1]!.setAttribute("data-sphinx-preview-included", "true");
  harness.editModeButton.dispatch("click");
  harness.editModeButton.dispatch("click");
  const has = (line: number): boolean => deleteButton(harness, line) !== undefined;
  assert.equal(has(1), true);
  assert.equal(has(52), false);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-048#S1
test("a click on the button posts previewBlocksDelete for the block above the bar", () => {
  const harness = createRuntimeHarness({ savedState: { editMode: true } });
  const before = harness.messages.length;
  let prevented = 0;
  deleteButton(harness, 52)!.dispatch("click", { ...plainClick(), preventDefault: () => { prevented += 1; } });
  const sent = deletes(harness, before);
  assert.equal(sent.length, 1);
  assert.deepEqual([sent[0]!.line, sent[0]!.endLine], [50, 52]);
  assert.equal(typeof sent[0]!.pinViewportTop, "number");
  assert.equal(prevented, 1);
  // A second click waits for the answer.
  deleteButton(harness, 52)!.dispatch("click", plainClick());
  assert.equal(deletes(harness, before).length, 1);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-048#S1
test("the button of the last block of a selection deletes the whole selection", () => {
  const harness = createRuntimeHarness({ savedState: { editMode: true } });
  shiftClick(harness, harness.mappings[0]!);
  shiftClick(harness, harness.mappings[1]!);
  const before = harness.messages.length;
  deleteButton(harness, 52)!.dispatch("click", plainClick());
  assert.deepEqual(deletes(harness, before).map((message) => [message.line, message.endLine]), [[1, 52]]);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-048#S2
test("the button does nothing while a block editor is open", () => {
  const harness = createRuntimeHarness({ savedState: { editMode: true } });
  insertPointAfterLine(harness, 52).childElements[0]!.dispatch("click", plainClick());
  const before = harness.messages.length;
  deleteButton(harness, 52)!.dispatch("click", plainClick());
  assert.equal(deletes(harness, before).length, 0);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-048#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-004#S2
test("Delete and Backspace on a block selection post the delete of its lines", () => {
  for (const name of ["Delete", "Backspace"]) {
    const harness = createRuntimeHarness({ savedState: { editMode: true } });
    shiftClick(harness, harness.mappings[1]!);
    const before = harness.messages.length;
    let prevented = 0;
    harness.dispatchDocument("keydown", key(name, { target: harness.mappings[1], preventDefault: () => { prevented += 1; } }));
    const sent = deletes(harness, before);
    assert.deepEqual(sent.map((message) => [message.line, message.endLine]), [[50, 52]], name);
    assert.equal(prevented, 1);
    harness.dispatchDocument("keydown", key(name, { target: harness.mappings[1] }));
    assert.equal(deletes(harness, before).length, 1, "a held key sends one request");
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-004#S2
test("Delete and Backspace with the cursor on a cell, a list item or an inner block delete nothing", () => {
  const harness = createRuntimeHarness({ savedState: { editMode: true } });
  const before = harness.messages.length;
  for (const tag of ["td", "li", "p"]) {
    const inner = new RuntimeElement({}, harness.windowState, 0, 20, tag);
    harness.mappings[1]!.appendChild(inner);
    for (const name of ["Delete", "Backspace"]) harness.dispatchDocument("keydown", key(name, { target: inner }));
    assert.equal(deletes(harness, before).length, 0, `the structural cursor on a ${tag} is not a selection`);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-004#S2
test("Delete and Backspace with an open editor delete no block", () => {
  const harness = createRuntimeHarness({ savedState: { editMode: true } });
  openMoveTextarea(harness, "Current block\n");
  assert.ok(harness.documentElement.getAttribute("data-sphinx-preview-block-editing") !== null, "an editor is open");
  const before = harness.messages.length;
  for (const name of ["Delete", "Backspace"]) {
    harness.dispatchDocument("keydown", key(name, { target: harness.mappings[2] }));
  }
  assert.equal(deletes(harness, before).length, 0);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-048#S3
// @tests_req SwRS-MDOKFSTUDIO-EDIT-004#S2
test("Delete does nothing without a block selection, in a text box, with a chord or outside edit mode", () => {
  const harness = createRuntimeHarness({ savedState: { editMode: true } });
  const before = harness.messages.length;
  harness.dispatchDocument("keydown", key("Delete", { target: harness.mappings[1] }));
  harness.dispatchDocument("keydown", key("Backspace", { target: moveButton(harness, 52, "down") }));
  assert.equal(deletes(harness, before).length, 0, "a focused block or bar button is not a selection");

  shiftClick(harness, harness.mappings[1]!);
  const textbox = new RuntimeElement({}, harness.windowState, 0, 0, "textarea");
  harness.dispatchDocument("keydown", key("Delete", { target: textbox }));
  assert.equal(deletes(harness, before).length, 0, "a text box keeps the key");
  harness.dispatchDocument("keydown", key("Delete", { target: harness.mappings[1], shiftKey: true }));
  harness.dispatchDocument("keydown", key("Delete", { target: harness.mappings[1], ctrlKey: true }));
  assert.equal(deletes(harness, before).length, 0, "a chord is not ours");

  const reading = createRuntimeHarness();
  shiftClick(reading, reading.mappings[1]!);
  reading.dispatchDocument("keydown", key("Delete", { target: reading.mappings[1] }));
  assert.equal(deletes(reading).length, 0);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-048#S4
test("a refusal is announced and keeps the selection, and the key works again", () => {
  const harness = createRuntimeHarness({ savedState: { editMode: true } });
  shiftClick(harness, harness.mappings[1]!);
  const before = harness.messages.length;
  harness.dispatchDocument("keydown", key("Delete", { target: harness.mappings[1] }));
  harness.dispatchMessage({
    type: "previewBlocksResult", ...MOVE_IDENTIFIERS, op: "delete", ok: false,
    reason: "A block that comes from an included file cannot be deleted.",
  });
  const status = harness.createdElements.find((element) =>
    element.className.split(" ").includes("sphinx-preview-selection-status"))!;
  assert.equal(status.textContent, "A block that comes from an included file cannot be deleted.");
  assert.deepEqual(selectedLines(harness), [50]);
  harness.dispatchDocument("keydown", key("Delete", { target: harness.mappings[1] }));
  assert.equal(deletes(harness, before).length, 2);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-048#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-048#S4
test("a delete keeps the selection until the render, which selects the block that took its place", () => {
  const harness = createRuntimeHarness({ savedState: { editMode: true }, trackFocus: true });
  shiftClick(harness, harness.mappings[1]!);
  harness.dispatchDocument("keydown", key("Delete", { target: harness.mappings[1] }));
  harness.dispatchMessage({ type: "previewBlocksResult", ...MOVE_IDENTIFIERS, op: "delete", ok: true });
  assert.deepEqual(selectedLines(harness), [50], "kept until the render");
  harness.mappings.splice(1, 1);
  harness.dispatchMessage(patchMessage());
  assert.deepEqual(selectedLines(harness), [100], "the following block");
  assert.equal(harness.document.activeElement, harness.mappings[1]);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-048#S4
test("deleting the last block selects the block above it", () => {
  const harness = createRuntimeHarness({ savedState: { editMode: true } });
  shiftClick(harness, harness.mappings[2]!);
  harness.dispatchDocument("keydown", key("Backspace", { target: harness.mappings[2] }));
  harness.dispatchMessage({ type: "previewBlocksResult", ...MOVE_IDENTIFIERS, op: "delete", ok: true });
  harness.mappings.splice(2, 1);
  harness.dispatchMessage(patchMessage());
  assert.deepEqual(selectedLines(harness), [50]);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-048#S4
test("deleting the only block leaves the Start writing button focused", () => {
  const harness = createRuntimeHarness({ savedState: { editMode: true }, trackFocus: true });
  shiftClick(harness, harness.mappings[0]!);
  shiftClick(harness, harness.mappings[2]!);
  harness.dispatchDocument("keydown", key("Delete", { target: harness.mappings[2] }));
  harness.dispatchMessage({ type: "previewBlocksResult", ...MOVE_IDENTIFIERS, op: "delete", ok: true });
  harness.mappings.splice(0, harness.mappings.length);
  harness.dispatchMessage(patchMessage());
  assert.deepEqual(selectedLines(harness), []);
  const start = insertPointsOf(harness).find((point) => point.className.includes("--start"));
  assert.ok(start, "a Start writing bar");
  assert.equal(harness.document.activeElement, start.childElements.find((element) => element.tagName === "BUTTON"));
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-048#S4
test("the render clears the wait: a second delete after it is not held back", () => {
  const harness = createRuntimeHarness({ savedState: { editMode: true } });
  shiftClick(harness, harness.mappings[1]!);
  harness.dispatchDocument("keydown", key("Delete", { target: harness.mappings[1] }));
  harness.dispatchMessage({ type: "previewBlocksResult", ...MOVE_IDENTIFIERS, op: "delete", ok: true });
  harness.mappings.splice(1, 1);
  harness.dispatchMessage(patchMessage());
  const before = harness.messages.length;
  harness.dispatchDocument("keydown", key("Delete", { target: harness.mappings[1] }));
  assert.equal(deletes(harness, before).length, 1);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-048#S3
test("Delete and Backspace post nothing while the structural cursor is on a cell, a list item or an inner block", () => {
  const mapped = (harness: RuntimeHarness, line: number, endLine: number, top: number, tag: string): RuntimeElement => {
    const element = new RuntimeElement({
      "data-sphinx-preview-document": "file:///active.md",
      "data-sphinx-source-end-line": String(endLine),
      "data-sphinx-source-file": "/workspace/active.md",
      "data-sphinx-source-line": String(line),
    }, harness.windowState, top, 40, tag);
    harness.mappings.push(element);
    return element;
  };
  const press = (harness: RuntimeHarness, name: string): void => {
    const event: Record<string, unknown> = key(name, { stopImmediatePropagation: () => { event.immediatePropagationStopped = true; } });
    harness.dispatchDocument("keydown", event);
  };
  for (const kind of ["admonition", "table", "list"]) {
    for (const name of ["Delete", "Backspace"]) {
      const harness = createRuntimeHarness({ savedState: { editMode: true } });
      const holder = mapped(harness, 60, 65, 600, kind === "table" ? "table" : kind === "list" ? "ul" : "div");
      if (kind === "table") {
        const rows = [0, 1].map((rowIndex) => {
          const row = new RuntimeElement({}, harness.windowState, 600 + rowIndex * 30, 30, "tr");
          row.rowIndex = rowIndex;
          holder.appendChild(row);
          row.cells = [0, 1].map((cellIndex) => {
            const cell = new RuntimeElement({}, harness.windowState, row.top, 30, rowIndex === 0 ? "th" : "td");
            cell.cellIndex = cellIndex;
            row.appendChild(cell);
            return cell;
          });
          return row;
        });
        holder.rows = rows;
      } else {
        holder.appendChild(mapped(harness, 61, 61, 610, kind === "list" ? "li" : "p"));
      }
      for (let step = 0; step < 10 && !selectedLines(harness).includes(60); step += 1) press(harness, "ArrowDown");
      assert.deepEqual(selectedLines(harness), [60]);
      press(harness, "ArrowRight");
      if (kind === "table") press(harness, "ArrowRight");
      const before = harness.messages.length;
      press(harness, name);
      assert.equal(deletes(harness, before).length, 0, kind + ": " + name + " below the top level");
      press(harness, "Escape");
      assert.deepEqual(selectedLines(harness), [60], "back on the top-level block");
      press(harness, name);
      assert.equal(deletes(harness, before).length, 1, kind + ": " + name + " at the top level");
    }
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-048#S3
test("Delete with a bar button focused, or while a block editor is open, posts nothing", () => {
  const harness = createRuntimeHarness({ savedState: { editMode: true } });
  shiftClick(harness, harness.mappings[1]!);
  const before = harness.messages.length;
  harness.dispatchDocument("keydown", key("Delete", { target: moveButton(harness, 52, "down") }));
  harness.dispatchDocument("keydown", key("Backspace", { target: deleteButton(harness, 52) }));
  assert.equal(deletes(harness, before).length, 0, "a focused bar button");
  insertPointAfterLine(harness, 100).childElements[0]!.dispatch("click", plainClick());
  assert.ok(harness.messages.slice(before).some((message) => message.type === "previewEditOpen"), "an editor opened");
  assert.deepEqual(selectedLines(harness), [50], "the selection is still there");
  harness.dispatchDocument("keydown", key("Delete", { target: harness.mappings[1] }));
  assert.equal(deletes(harness, before).length, 0, "an open editor");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-047#S3
// @tests_req SwRS-MDOKFSTUDIO-EDIT-047#S4
test("the final save of an erased top-level editor carries deleteWhenEmpty, an autosave never does", () => {
  const harness = createRuntimeHarness();
  const textarea = openBlockEditorWithSource(harness);
  textarea.value = "";
  textarea.dispatch("input");
  harness.flushTimers();
  const autosave = harness.messages.filter((message) => message.type === "previewEditSave").at(-1);
  assert.equal(autosave?.final, false);
  assert.equal("deleteWhenEmpty" in autosave!, false);
  findButton(harness, "Done editing").dispatch("click", plainClick());
  const final = finalSaves(harness).at(-1);
  assert.ok(final);
  assert.equal(final.deleteWhenEmpty, true);
});

test("a final save of text that is not empty carries no deleteWhenEmpty", () => {
  const harness = createRuntimeHarness();
  const textarea = openBlockEditorWithSource(harness);
  textarea.value = "Changed";
  textarea.dispatch("input");
  findButton(harness, "Done editing").dispatch("click", plainClick());
  const final = finalSaves(harness).at(-1);
  assert.ok(final);
  assert.equal("deleteWhenEmpty" in final, false);
});

test("an erased list item editor carries deleteWhenEmpty, a block inside an admonition does not", () => {
  const MAPPED = { "data-sphinx-preview-document": "file:///active.md", "data-sphinx-source-file": "/workspace/active.md" };
  for (const [name, wrapper] of [
    // @tests_req SwRS-MDOKFSTUDIO-EDIT-047#S2
    ["list", undefined],
    // @tests_req SwRS-MDOKFSTUDIO-EDIT-047#S4
    ["admonition", "aside"],
  ] as const) {
    const harness = createRuntimeHarness({ savedState: { editMode: true } });
    const holder = wrapper === undefined ? undefined : new RuntimeElement({
      ...MAPPED, class: "admonition note", "data-sphinx-source-line": "20", "data-sphinx-source-end-line": "22",
    }, harness.windowState, 180, 60, wrapper);
    const list = new RuntimeElement({
      ...MAPPED, "data-sphinx-source-line": "30", "data-sphinx-source-end-line": "31",
    }, harness.windowState, 200, 40, "ul");
    const item = new RuntimeElement({
      ...MAPPED, "data-sphinx-source-line": "30", "data-sphinx-source-end-line": "30",
    }, harness.windowState, 200, 20, "li");
    list.appendChild(item);
    holder?.appendChild(list);
    harness.contentLists.push(holder ?? list);
    harness.mappings.push(...(holder ? [holder] : []), list, item);
    harness.dispatchDocument("click", { target: item, preventDefault: () => undefined });
    const open = harness.messages.filter((message) => message.type === "previewEditOpen").at(-1);
    assert.ok(open, name);
    harness.dispatchMessage({
      type: "previewEditSource", ...MOVE_IDENTIFIERS, editId: open.editId, originalText: "- a\n",
    });
    const textarea = harness.createdElements.filter((element) => element.tagName === "TEXTAREA").at(-1)!;
    textarea.value = "";
    textarea.dispatch("input");
    findButton(harness, "Done editing").dispatch("click", plainClick());
    const final = finalSaves(harness).at(-1);
    assert.ok(final, name);
    assert.equal(final.deleteWhenEmpty === true, name === "list", name);
  }
});

type Commit = (harness: RuntimeHarness, textarea: RuntimeElement) => void;

const COMMITS: ReadonlyArray<readonly [string, Commit]> = [
  ["Done", (harness) => findButton(harness, "Done editing").dispatch("click", plainClick())],
  ["Ctrl+Enter", (_harness, textarea) => textarea.dispatch("keydown", key("Enter", { ctrlKey: true }))],
  ["a click elsewhere", (harness) => harness.dispatchDocument("click",
    { target: harness.mappings[0], preventDefault: () => undefined })],
];

/**
 * Opens the editor of the innermost of the elements `tags` (outermost first) and returns its text
 * box. A click in a list item edits the item, so a paragraph of an item is reached from the keyboard.
 */
function openNested(harness: RuntimeHarness, tags: readonly string[]): RuntimeElement {
  const inItem = tags.join(" ") === "ul li p";
  const chain = tags.map((tag, depth) => new RuntimeElement({
    "data-sphinx-preview-document": "file:///active.md", "data-sphinx-source-file": "/workspace/active.md",
    "data-sphinx-source-line": inItem && tag === "p" ? "61" : "60",
    "data-sphinx-source-end-line": inItem ? "61" : "60",
    ...(tag === "aside" ? { class: "admonition note" } : {}),
  }, harness.windowState, 200 + depth, 20, tag));
  chain.reduce((parent, child) => { parent.appendChild(child); return child; });
  harness.contentLists.push(chain[0]!);
  harness.mappings.push(...chain);
  if (inItem) {
    const selected = (): boolean => chain[0]!.getAttribute("data-sphinx-preview-block-selected") !== null;
    for (let step = 0; step < 10 && !selected(); step += 1) harness.dispatchDocument("keydown", key("ArrowDown"));
    for (const name of ["ArrowRight", "ArrowRight", "Enter"]) harness.dispatchDocument("keydown", key(name));
  } else harness.dispatchDocument("click", { target: chain.at(-1)!, preventDefault: () => undefined });
  const opened = harness.messages.at(-1);
  assert.equal(opened?.line, inItem ? 61 : 60, "the innermost block opens");
  harness.dispatchMessage({
    type: "previewEditSource", ...MOVE_IDENTIFIERS, editId: opened?.editId, originalText: "Text.\n",
  });
  const textarea = harness.createdElements.filter((element) => element.tagName === "TEXTAREA").at(-1);
  assert.ok(textarea, "an editor opened");
  return textarea;
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-047#S4
// @tests_req SwRS-MDOKFSTUDIO-EDIT-047#S5
test("an erased block of a container, or an item left as a dash, is never deleted however it is committed", () => {
  const cases = [
    ["a paragraph of a quote", ["blockquote", "p"], ""],
    ["a paragraph of an alert", ["aside", "p"], ""],
    ["an item of a list in an alert", ["aside", "ul", "li"], ""],
    ["a paragraph of a list item", ["ul", "li", "p"], ""],
    ["a paragraph of another container", ["div", "p"], ""],
    ["an item left as a dash", ["ul", "li"], "- "],
  ] as const;
  for (const [name, tags, left] of cases) {
    for (const [way, commit] of COMMITS) {
      const harness = createRuntimeHarness({ savedState: { editMode: true } });
      const textarea = openNested(harness, tags);
      textarea.value = left;
      textarea.dispatch("input");
      commit(harness, textarea);
      const final = finalSaves(harness).at(-1);
      assert.ok(final, `${name}, ${way}`);
      assert.equal(final.editedText, `${left}\n`, `${name}, ${way}`);
      assert.equal("deleteWhenEmpty" in final, false, `${name}, ${way}`);
    }
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-047#S4
test("Escape and Cancel on an erased editor ask for no deletion", () => {
  for (const way of ["Escape", "Cancel"]) {
    const harness = createRuntimeHarness();
    const textarea = openBlockEditorWithSource(harness);
    textarea.value = "";
    textarea.dispatch("input");
    harness.flushTimers();
    const before = harness.messages.length;
    if (way === "Escape") textarea.dispatch("keydown", key("Escape"));
    else findButton(harness, "Cancel editing and restore the original text").dispatch("click", plainClick());
    const posted = harness.messages.slice(before);
    assert.equal(posted.filter((message) => message.type === "previewEditCancel").length, 1, way);
    assert.equal(posted.some((message) => message.deleteWhenEmpty === true), false, way);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-048#S1
test("the button with the second block selected deletes it and selects the block that took its place", () => {
  const harness = createRuntimeHarness({ savedState: { editMode: true } });
  shiftClick(harness, harness.mappings[1]!);
  const before = harness.messages.length;
  deleteButton(harness, 52)!.dispatch("click", plainClick());
  assert.deepEqual(deletes(harness, before).map((message) => [message.line, message.endLine]), [[50, 52]]);
  harness.dispatchMessage({ type: "previewBlocksResult", ...MOVE_IDENTIFIERS, op: "delete", ok: true });
  harness.mappings.splice(1, 1);
  harness.dispatchMessage(patchMessage());
  assert.deepEqual(selectedLines(harness), [100]);
});
