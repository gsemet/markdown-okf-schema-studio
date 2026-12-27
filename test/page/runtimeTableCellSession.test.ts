import * as assert from "node:assert/strict";
import { test } from "node:test";

import { createRuntimeHarness, RuntimeElement, type RuntimeHarness } from "./runtimeHarness";
import {
  allDescendants, cellEditorOf, findButton, messagesAfter, openTableCellEditorForTab, patchMessage,
} from "./runtimeTestSupport";

/**
 * One table cell session: opening a cell, moving to another one, leaving it, and the table bar that
 * lives as long as the editor (features/tableCellEditor.ts).
 */

const saves = (harness: RuntimeHarness): Array<Record<string, unknown>> =>
  harness.messages.filter((message) => message.type === "previewEditSave");

const type = (input: RuntimeElement, value: string): void => {
  input.value = value;
  input.dispatch("input");
};

const pressKey = (input: RuntimeElement, key: string, init: Record<string, unknown> = {}): void => {
  input.dispatch("keydown", { key, preventDefault: () => undefined, ...init });
};

const barOf = (harness: RuntimeHarness): RuntimeElement => {
  const bar = harness.createdElements.find((element) => element.getAttribute("data-sphinx-table-menu") === "true");
  assert.ok(bar);
  return bar;
};

const selected = (cell: RuntimeElement): string | null => cell.getAttribute("data-sphinx-preview-table-cell-selected");

/** Gives every cell of the helper's table a rendered child, before the editor opens. */
const rendered = (harness: RuntimeHarness) => (_table: RuntimeElement, cells: RuntimeElement[][]): void => {
  cells.forEach((row, rowIndex) => row.forEach((cell, columnIndex) => {
    const content = new RuntimeElement({}, harness.windowState, 100, 30, "strong");
    content.textContent = `${rowIndex}-${columnIndex}`;
    cell.appendChild(content);
  }));
};

// @tests_req SwRS-MDOKFSTUDIO-TABLE-001#S2
test("with edit mode off a click on a table cell opens no cell editor", () => {
  const harness = createRuntimeHarness();
  const table = new RuntimeElement({
    "data-sphinx-source-end-line": "23",
    "data-sphinx-source-file": "/workspace/active.md",
    "data-sphinx-source-line": "20",
  }, harness.windowState, 100, 100, "table");
  const row = new RuntimeElement({}, harness.windowState, 100, 30, "tr");
  row.rowIndex = 1;
  const cell = new RuntimeElement({}, harness.windowState, 100, 30, "td");
  cell.cellIndex = 0;
  table.appendChild(row);
  row.appendChild(cell);
  harness.dispatchDocument("click", { target: cell, preventDefault: () => undefined, stopPropagation: () => undefined });
  assert.deepEqual(harness.messages.filter((message) => message.type === "previewEditOpen"), []);
  assert.equal(harness.createdElements.some((element) => element.getAttribute("aria-label") === "Markdown table cell"), false);
});

// @tests_req SwRS-MDOKFSTUDIO-TABLE-001#S6
test("a click opens a table cell with the focus in the field and the caret after its last character", () => {
  for (const [text, caret] of [["alpha", 5], ["", 0]] as const) {
    const harness = createRuntimeHarness({ trackFocus: true });
    const { input } = openTableCellEditorForTab(harness, {}, `| A | B |\n| --- | --- |\n| ${text} | y |\n| p | q |\n`);
    assert.equal(input().value, text);
    assert.equal(harness.document.activeElement, input());
    assert.deepEqual([input().selectionStart, input().selectionEnd], [caret, caret], JSON.stringify(text));
  }
});

// @tests_req SwRS-MDOKFSTUDIO-TABLE-005#S1
test("typing in one table cell autosaves the whole table with only that cell changed", () => {
  const harness = createRuntimeHarness();
  const { input } = openTableCellEditorForTab(harness);
  type(input(), "new text");
  harness.flushTimers();
  assert.deepEqual(saves(harness).map((message) => [message.final, message.editedText]), [
    [false, "| A | B |\n| --- | --- |\n| new text | y |\n| p | q |\n"],
  ]);
});

// @tests_req SwRS-MDOKFSTUDIO-TABLE-005#S3
test("a click on the neighbouring cell moves the editor there within the same edit", () => {
  const harness = createRuntimeHarness();
  const { cells, click, input } = openTableCellEditorForTab(harness);
  const opened = harness.messages.filter((message) => message.type === "previewEditOpen");
  click(cells[1][1]);
  assert.equal(cellEditorOf(harness).parentElement, cells[1][1]);
  assert.equal(input().value, "y");
  assert.equal(harness.messages.filter((message) => message.type === "previewEditOpen").length, 1);
  type(input(), "why");
  harness.flushTimers();
  assert.equal(saves(harness).at(-1)?.editId, opened[0]!.editId);
});

// @tests_req SwRS-MDOKFSTUDIO-TABLE-005#S4
test("a click on a rendered cell that the table model lacks leaves the editor where it was", () => {
  const harness = createRuntimeHarness();
  const { cells, click, input } = openTableCellEditorForTab(harness, {}, "| A | B |\n| --- | --- |\n| x | y |\n");
  click(cells[2][0]);
  assert.equal(cellEditorOf(harness).parentElement, cells[1][0]);
  assert.equal(input().value, "x");
});

// @tests_req SwRS-MDOKFSTUDIO-TABLE-001#S5
test("the cell field holds the trimmed Markdown of the clicked cell, the header row included", () => {
  const source = "| a | **y** |\n| --- | --- |\n|   padded   | d |\n";
  const clicked: Array<[[number, number], string]> = [[[0, 1], "**y**"], [[1, 0], "padded"], [[1, 1], "d"]];
  for (const [start, expected] of clicked) {
    const harness = createRuntimeHarness();
    const { input } = openTableCellEditorForTab(harness, { start }, source);
    assert.equal(input().value, expected);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-TABLE-001#S4
// @tests_req SwRS-MDOKFSTUDIO-TABLE-005#S7
// @tests_req SwRS-MDOKFSTUDIO-TABLE-005#S8
test("only the cell that holds the editor is marked and hides its content", () => {
  const harness = createRuntimeHarness();
  const { cells, click, input } = openTableCellEditorForTab(harness, { beforeSource: rendered(harness) });
  click(cells[1][1]);
  assert.equal(selected(cells[1][0]), null);
  assert.equal(cells[1][0].childElements.length, 1, "the rendered content is back in the cell itself");
  assert.equal(cells[1][0].childElements[0]!.textContent, "1-0");
  assert.equal(cells[1][0].childElements[0]!.getAttribute("data-sphinx-table-cell-content"), null);
  assert.equal(selected(cells[1][1]), "true");
  assert.equal(cells[1][1].childElements[0]!.getAttribute("data-sphinx-table-cell-content"), "true");
  assert.equal(cells[1][1].childElements[0]!.getAttribute("aria-hidden"), "true");
  pressKey(input(), "Escape");
  assert.deepEqual(cells.flat().filter((cell) => selected(cell) !== null), []);
  assert.equal(cells[1][1].childElements.length, 1, "the rendered content is back after Escape");
  assert.equal(cells[1][1].childElements[0]!.getAttribute("data-sphinx-table-cell-content"), null);
});

// @tests_req SwRS-MDOKFSTUDIO-TABLE-006#S2
test("Enter chords and the Done button commit a typed table cell like Enter", () => {
  const expected = "| A | B |\n| --- | --- |\n| ab | y |\n| p | q |\n";
  for (const chord of [{ shiftKey: true }, { metaKey: true }, { ctrlKey: true }]) {
    const harness = createRuntimeHarness();
    const { input } = openTableCellEditorForTab(harness);
    type(input(), "ab");
    pressKey(input(), "Enter", chord);
    assert.deepEqual(saves(harness).map((message) => [message.final, message.editedText]), [[true, expected]],
      JSON.stringify(chord));
  }
  const harness = createRuntimeHarness({ trackFocus: true });
  const { input } = openTableCellEditorForTab(harness);
  type(input(), "ab");
  const done = allDescendants(cellEditorOf(harness)).find((element) => element.textContent === "Done");
  assert.ok(done);
  let prevented = false;
  done.dispatch("mousedown", { preventDefault: () => { prevented = true; } });
  assert.equal(prevented, true, "the press moves no focus");
  assert.equal(harness.document.activeElement, input());
  assert.deepEqual(saves(harness), []);
  done.dispatch("click");
  assert.deepEqual(saves(harness).map((message) => [message.final, message.editedText]), [[true, expected]]);
});

// @tests_req SwRS-MDOKFSTUDIO-TABLE-009#S2
test("the table bar sits before an anonymous wrapper, else in the body, and leaves with the editor", () => {
  const wrapped = createRuntimeHarness();
  const wrapper = new RuntimeElement({}, wrapped.windowState, 100, 100, "div");
  wrapped.body.appendChild(wrapper);
  openTableCellEditorForTab(wrapped, { beforeSource: (table) => { wrapper.appendChild(table); } });
  const siblings = wrapped.body.childElements;
  assert.equal(siblings.indexOf(barOf(wrapped)), siblings.indexOf(wrapper) - 1);

  for (const close of ["Escape", "Enter"]) {
    const harness = createRuntimeHarness();
    const { input } = openTableCellEditorForTab(harness);
    const bar = barOf(harness);
    assert.equal(bar.parentElement, harness.body, "a table with no parent");
    const status = bar.childElements.at(-1)!;
    const before = status.textContent;
    pressKey(input(), "Tab");
    assert.equal(barOf(harness), bar);
    assert.equal(harness.createdElements.filter((element) =>
      element.getAttribute("data-sphinx-table-menu") === "true").length, 1);
    assert.equal(bar.parentElement, harness.body);
    assert.notEqual(status.textContent, before);
    const count = harness.messages.length;
    pressKey(input(), close);
    // An unchanged cell saves nothing on Enter; a changed one closes on the page that follows.
    if (messagesAfter(harness, count).length > 0) harness.dispatchMessage(patchMessage());
    assert.equal(harness.body.childElements.includes(bar), false, close);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-TABLE-009#S3
test("the table bar holds seven labelled table operations, then the cell formatting group", () => {
  const harness = createRuntimeHarness();
  openTableCellEditorForTab(harness);
  const bar = barOf(harness);
  const operations = bar.childElements.filter((element) => element.getAttribute("data-sphinx-table-operation") !== null);
  const expected = [
    ["Row above", "Insert row before selected row"],
    ["Row below", "Insert row after selected row"],
    ["Row \u2212", "Delete selected row"],
    ["Col left", "Insert column before selected column"],
    ["Col right", "Insert column after selected column"],
    ["Col \u2212", "Delete selected column"],
    ["List table", "Convert to list-table"],
  ];
  assert.deepEqual(operations.map((button) => [button.childElements.at(-1)!.textContent, button.getAttribute("aria-label")]),
    expected);
  for (const button of operations) {
    const name = button.getAttribute("aria-label")!;
    assert.equal(button, findButton(harness, name));
    assert.equal(button.getAttribute("title"), name);
    assert.equal(button.getAttribute("data-tooltip"), name);
    assert.equal(button.getAttribute("data-sphinx-table-operation"), name);
    assert.match(button.innerHTML, /<svg /u, name);
  }
  const group = bar.childElements[bar.childElements.indexOf(operations.at(-1)!) + 1]!;
  assert.equal(group.className, "sphinx-preview-table-menu-cell-group");
  assert.equal(group.childElements[0]!.getAttribute("role"), "separator");
  assert.equal(allDescendants(group).some((element) => element.getAttribute("data-sphinx-table-operation") !== null), false);
  assert.ok(allDescendants(group).filter((element) => element.tagName === "BUTTON").length > 0);
});

// @tests_req SwRS-MDOKFSTUDIO-TABLE-023#S4
test("ArrowDown on the last line goes to the cell below, ArrowUp on the first line comes back to the end", () => {
  const harness = createRuntimeHarness();
  const { cells, input } = openTableCellEditorForTab(harness);
  input().setSelectionRange(1, 1);
  pressKey(input(), "ArrowDown");
  assert.equal(cellEditorOf(harness).parentElement, cells[2][0]);
  assert.deepEqual(input().selectionRange, [0, 0]);
  pressKey(input(), "ArrowUp");
  assert.equal(cellEditorOf(harness).parentElement, cells[1][0]);
  assert.deepEqual(input().selectionRange, [1, 1]);
});

// @tests_req SwRS-MDOKFSTUDIO-TABLE-023#S6
test("an arrow past the first or the last cell of a table hands over to the block above or below", () => {
  const cases: Array<{ start: [number, number]; key: string; caret: number; below: boolean }> = [
    { start: [0, 0], key: "ArrowUp", caret: 0, below: false },
    { start: [2, 1], key: "ArrowRight", caret: 1, below: true },
    { start: [2, 1], key: "ArrowDown", caret: 1, below: true },
  ];
  for (const { start, key, caret, below } of cases) {
    const harness = createRuntimeHarness();
    const { input } = openTableCellEditorForTab(harness, { mapped: true, start });
    input().setSelectionRange(caret, caret);
    const count = harness.messages.length;
    let prevented = false;
    input().dispatch("keydown", { key, preventDefault: () => { prevented = true; } });
    assert.equal(prevented, true, key);
    const opened = messagesAfter(harness, count).filter((message) => message.type === "previewEditOpen");
    assert.equal(opened.length, 1, key);
    assert.equal(Number(opened[0]!.line) > 20, below, `${key} opens line ${String(opened[0]!.line)}`);
  }
});
