import * as assert from "node:assert/strict";
import { test } from "node:test";

import { createRuntimeHarness, RuntimeElement, type RuntimeHarness } from "./runtimeHarness";

/**
 * Structural keyboard navigation: Right goes down one level of the document structure, Left and
 * Escape go up, the arrows walk the cells of a selected table (features/structuralNavigationView.ts,
 * wired from features/blockSelectionView.ts).
 */

const SELECTED = "data-sphinx-preview-block-selected";
const CELL_FOCUS = "data-sphinx-preview-cell-focus";

interface Page {
  harness: RuntimeHarness;
  table: RuntimeElement;
  cells: RuntimeElement[][];
  admonition: RuntimeElement;
  inner: RuntimeElement[];
}

function mapped(harness: RuntimeHarness, line: number, endLine: number, top: number, tag = "div"): RuntimeElement {
  const element = new RuntimeElement({
    "data-sphinx-preview-document": "file:///active.md",
    "data-sphinx-source-end-line": String(endLine),
    "data-sphinx-source-file": "/workspace/active.md",
    "data-sphinx-source-line": String(line),
  }, harness.windowState, top, 40, tag);
  harness.mappings.push(element);
  return element;
}

/** The two admonitions of the preview: a MyST directive and a rewritten GitHub alert. */
const ADMONITION_KINDS = [
  ["a MyST admonition", {}],
  ["a GitHub alert", { "data-okf-github-alert": "true" }],
] as const;

/** The rendered element of an admonition: an `aside` of class `admonition`. */
function mappedAdmonition(
  harness: RuntimeHarness, line: number, endLine: number, extra: Readonly<Record<string, string>> = {},
): RuntimeElement {
  const admonition = mapped(harness, line, endLine, line * 10, "aside");
  admonition.setAttribute("class", "admonition note");
  Object.entries(extra).forEach(([name, value]) => admonition.setAttribute(name, value));
  return admonition;
}

// The default page has blocks at lines 1, 50 and 100. This one adds a 2 x 3 table at line 60 and
// an admonition at line 70 that holds two paragraphs (lines 71 and 73).
function page(kind: Readonly<Record<string, string>> = {}): Page {
  const harness = createRuntimeHarness({ savedState: { editMode: true } });
  const table = mapped(harness, 60, 63, 600, "table");
  const rows = [0, 1].map((rowIndex) => {
    const row = new RuntimeElement({}, harness.windowState, 600 + rowIndex * 30, 30, "tr");
    row.rowIndex = rowIndex;
    table.appendChild(row);
    return row;
  });
  const cells = rows.map((row, rowIndex) => [0, 1, 2].map((cellIndex) => {
    const cell = new RuntimeElement({}, harness.windowState, row.top, 30, rowIndex === 0 ? "th" : "td");
    cell.cellIndex = cellIndex;
    row.appendChild(cell);
    return cell;
  }));
  rows.forEach((row, index) => { row.cells = cells[index]; });
  table.rows = rows;
  const admonition = mappedAdmonition(harness, 70, 75, kind);
  const inner = [mapped(harness, 71, 71, 710, "p"), mapped(harness, 73, 73, 730, "p")];
  inner.forEach((element) => admonition.appendChild(element));
  return { harness, table, cells, admonition, inner };
}

function key(name: string, extra: Record<string, unknown> = {}): Record<string, unknown> {
  const event: Record<string, unknown> = {
    key: name,
    preventDefault: () => undefined,
    stopPropagation: () => undefined,
    stopImmediatePropagation: () => { event.immediatePropagationStopped = true; },
    ...extra,
  };
  return event;
}

function press(harness: RuntimeHarness, name: string): void {
  harness.dispatchDocument("keydown", key(name));
}

function selectedLines(harness: RuntimeHarness): number[] {
  return harness.mappings
    .filter((block) => block.getAttribute(SELECTED) !== null)
    .map((block) => Number(block.getAttribute("data-sphinx-source-line")));
}

function focusedCells(cells: RuntimeElement[][]): string[] {
  return cells.flatMap((row, r) => row.map((cell, c) => ({ cell, name: r + "," + c })))
    .filter(({ cell }) => cell.getAttribute(CELL_FOCUS) !== null)
    .map(({ name }) => name);
}

function announcement(harness: RuntimeHarness): string | undefined {
  return harness.createdElements.find((element) =>
    element.className.split(" ").includes("sphinx-preview-selection-status"))?.textContent;
}

function selectBlock(harness: RuntimeHarness, line: number): void {
  for (let step = 0; step < 10 && !selectedLines(harness).includes(line); step += 1) press(harness, "ArrowDown");
  assert.deepEqual(selectedLines(harness), [line]);
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-038#S2
test("CR 157: Right on a selected table selects its first header cell", () => {
  const { harness, cells } = page();
  selectBlock(harness, 60);
  press(harness, "ArrowRight");
  assert.deepEqual(focusedCells(cells), ["0,0"]);
  assert.deepEqual(selectedLines(harness), [], "the cell, not the table, carries the outline");
  assert.equal(announcement(harness), "Table cell row 1, column 1 selected");
  assert.equal(cells[0][0].focusOptions !== undefined, true, "the cell takes the focus");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-038#S2
test("CR 157: the four arrows move cell to cell and stop at the edges", () => {
  const { harness, cells } = page();
  selectBlock(harness, 60);
  press(harness, "ArrowRight");
  press(harness, "ArrowLeft");
  assert.deepEqual(focusedCells(cells), ["0,0"], "Left at the first column stays on the cell");
  press(harness, "ArrowUp");
  assert.deepEqual(focusedCells(cells), ["0,0"], "Up on the first row stays");
  press(harness, "ArrowRight");
  press(harness, "ArrowRight");
  assert.deepEqual(focusedCells(cells), ["0,2"]);
  press(harness, "ArrowRight");
  assert.deepEqual(focusedCells(cells), ["0,2"], "no wrap past the last column");
  press(harness, "ArrowDown");
  assert.deepEqual(focusedCells(cells), ["1,2"]);
  press(harness, "ArrowDown");
  assert.deepEqual(focusedCells(cells), ["1,2"], "no wrap past the last row");
  press(harness, "ArrowLeft");
  press(harness, "ArrowUp");
  assert.deepEqual(focusedCells(cells), ["0,1"]);
  assert.equal(announcement(harness), "Table cell row 1, column 2 selected");
  assert.deepEqual(selectedLines(harness), []);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-038#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-038#S2
test("CR 157: Escape on a cell returns to the table block, a second Escape leaves the selection", () => {
  const { harness, cells } = page();
  selectBlock(harness, 60);
  press(harness, "ArrowRight");
  press(harness, "ArrowRight");
  press(harness, "Escape");
  assert.deepEqual(focusedCells(cells), []);
  assert.deepEqual(selectedLines(harness), [60]);
  press(harness, "Escape");
  assert.deepEqual(selectedLines(harness), [], "Escape at the top level keeps clearing the selection");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-038#S2
test("CR 157: Enter on a selected cell opens the cell editor like a click", () => {
  const { harness, table, cells } = page();
  selectBlock(harness, 60);
  press(harness, "ArrowRight");
  press(harness, "ArrowRight");
  press(harness, "ArrowDown");
  const before = harness.messages.length;
  press(harness, "Enter");
  const opened = harness.messages.slice(before).filter((message) => message.type === "previewEditOpen");
  assert.equal(opened.length, 1);
  assert.equal(opened[0].line, 60);
  assert.equal(opened[0].endLine, 63);
  harness.dispatchMessage({
    type: "previewEditSource",
    documentId: "file:///active.md",
    revision: 7,
    requestId: 11,
    editId: opened[0].editId,
    originalText: "| A | B | C |\n| --- | --- | --- |\n| x | y | z |\n",
  });
  const editor = harness.createdElements.find((element) =>
    element.getAttribute("data-sphinx-preview-table-cell-editor") === "true");
  assert.ok(editor, "the table cell editor is open");
  assert.equal(editor.parentElement, cells[1][1]);
  assert.equal(table.getAttribute("data-sphinx-preview-editing"), null);
  assert.deepEqual(focusedCells(cells), [], "the editor replaces the cell highlight");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-038#S1
test("CR 157: Right on an admonition selects its first inner block, Left and Escape go back up", () => {
  const { harness, inner } = page();
  selectBlock(harness, 70);
  press(harness, "ArrowRight");
  assert.deepEqual(selectedLines(harness), [71]);
  assert.equal(inner[0].getAttribute(SELECTED), "true");
  press(harness, "ArrowLeft");
  assert.deepEqual(selectedLines(harness), [70]);
  press(harness, "ArrowRight");
  assert.deepEqual(selectedLines(harness), [71]);
  press(harness, "Escape");
  assert.deepEqual(selectedLines(harness), [70], "Escape goes up one level, not out of the selection");
  press(harness, "Escape");
  assert.deepEqual(selectedLines(harness), [], "at the top level Escape clears as before");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-038#S1
test("CR 157: Up and Down walk the inner blocks of a container and stop at its edges", () => {
  const { harness } = page();
  selectBlock(harness, 70);
  press(harness, "ArrowRight");
  press(harness, "ArrowUp");
  assert.deepEqual(selectedLines(harness), [71], "Up at the first inner block stays inside");
  press(harness, "ArrowDown");
  assert.deepEqual(selectedLines(harness), [73]);
  press(harness, "ArrowDown");
  assert.deepEqual(selectedLines(harness), [73], "Down at the last inner block stays inside");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-038#S5
test("CR 157: Enter on an inner block opens that block's editor", () => {
  for (const [kind, attributes] of ADMONITION_KINDS) {
    const { harness } = page(attributes);
    selectBlock(harness, 70);
    press(harness, "ArrowRight");
    const before = harness.messages.length;
    press(harness, "Enter");
    assert.deepEqual(opened(harness, before), [[71, 71]], kind);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-038#S5
test("Enter on an admonition selected as a whole opens the whole admonition, also after coming back to it", () => {
  for (const [kind, attributes] of ADMONITION_KINDS) {
    const { harness } = page(attributes);
    selectBlock(harness, 70);
    press(harness, "ArrowRight");
    press(harness, "ArrowLeft");
    const before = harness.messages.length;
    press(harness, "Enter");
    assert.deepEqual(opened(harness, before), [[70, 75]], kind);
  }
});

// An admonition at lines 70 to 80: a paragraph (71) and a list (73 to 78) of three items, the
// second (74 to 77) with a nested sub-list (75 to 77) of two items.
function admonitionListPage(kind: Readonly<Record<string, string>> = {}) {
  const harness = createRuntimeHarness({ savedState: { editMode: true } });
  const admonition = mappedAdmonition(harness, 70, 80, kind);
  const block = (parent: RuntimeElement, line: number, endLine: number, tag: string): RuntimeElement => {
    const element = mapped(harness, line, endLine, line * 10, tag);
    element.siblingsFromParent = true;
    parent.appendChild(element);
    return element;
  };
  const paragraph = block(admonition, 71, 71, "p");
  const list = block(admonition, 73, 78, "ul");
  const first = block(list, 73, 73, "li");
  const second = block(list, 74, 77, "li");
  const last = block(list, 78, 78, "li");
  block(first, 73, 73, "p");
  block(second, 74, 74, "p");
  const sublist = block(second, 75, 77, "ul");
  const nested = [block(sublist, 75, 75, "li"), block(sublist, 76, 77, "li")];
  return { harness, admonition, paragraph, list, first, second, last, nested };
}

/** Selects the admonition of `admonitionListPage` and presses `keys` one after the other. */
function walkFromAdmonition(harness: RuntimeHarness, keys: readonly string[]): void {
  selectBlock(harness, 70);
  keys.forEach((name) => press(harness, `Arrow${name}`));
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-038#S5
test("Right, Down, Right walk into a list item of an admonition and Enter opens that item only", () => {
  for (const [kind, attributes] of ADMONITION_KINDS) {
    const { harness, first } = admonitionListPage(attributes);
    walkFromAdmonition(harness, ["Right", "Down", "Right"]);
    assert.equal(first.getAttribute(SELECTED), "true", kind);
    const before = harness.messages.length;
    press(harness, "Enter");
    assert.deepEqual(opened(harness, before), [[73, 73]], kind);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-038#S5
test("the arrows walk on into a nested sub-list of an admonition and Enter opens that sub-item only", () => {
  for (const [kind, attributes] of ADMONITION_KINDS) {
    const { harness, nested } = admonitionListPage(attributes);
    // To the second item, into it (its paragraph), down to the sub-list and into it.
    walkFromAdmonition(harness, ["Right", "Down", "Right", "Down", "Right", "Down", "Right"]);
    assert.equal(nested[0].getAttribute(SELECTED), "true", kind);
    const before = harness.messages.length;
    press(harness, "Enter");
    assert.deepEqual(opened(harness, before), [[75, 75]], kind);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-038#S5
test("in a tab set Right selects the tab panel and Enter opens the tab item", () => {
  const { harness } = page();
  const set = mapped(harness, 80, 86, 800);
  set.setAttribute("class", "myst-tab-set");
  const panel = mapped(harness, 81, 83, 810);
  panel.setAttribute("class", "myst-tab-panel");
  set.appendChild(panel);
  selectBlock(harness, 80);
  press(harness, "ArrowRight");
  assert.deepEqual(selectedLines(harness), [81]);
  press(harness, "Enter");
  const opened = harness.messages.filter((message) => message.type === "previewEditOpen");
  assert.deepEqual(opened.map((message) => [message.line, message.endLine]), [[81, 83]]);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-016#S6
test("Down at the end of the last item and Up at the start of the first, of a list in an admonition, keep the editor", () => {
  const edges: ReadonlyArray<[string, "ArrowUp" | "ArrowDown", string[]]> = [
    ["the first item", "ArrowUp", ["Right", "Down", "Right"]],
    ["the last item", "ArrowDown", ["Right", "Down", "Right", "Down", "Down"]],
    ["the last item of the nested sub-list", "ArrowDown", ["Right", "Down", "Right", "Down", "Right", "Down", "Right", "Down"]],
    ["a block of the first item", "ArrowUp", ["Right", "Down", "Right", "Right"]],
  ];
  for (const [kind, attributes] of ADMONITION_KINDS) {
    for (const [name, arrow, keys] of edges) {
      const { harness } = admonitionListPage(attributes);
      walkFromAdmonition(harness, keys);
      assert.deepEqual(arrowAtEdge(harness, arrow), { prevented: false, opened: [] }, `${name} of ${kind}`);
      assert.deepEqual(harness.messages.filter((message) => message.type === "previewEditSave"), [], `${name} of ${kind}`);
      assert.equal(harness.createdElements.filter((element) => element.tagName === "TEXTAREA" && !element.removed).length, 1,
        `the editor of ${name} of ${kind} stays open`);
    }
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-016#S6
test("Down and Up between the items of a list in an admonition still open the next or previous item", () => {
  for (const [kind, attributes] of ADMONITION_KINDS) {
    const down = admonitionListPage(attributes);
    walkFromAdmonition(down.harness, ["Right", "Down", "Right"]);
    assert.deepEqual(arrowAtEdge(down.harness, "ArrowDown"), { prevented: true, opened: [[74, 77]] }, kind);
    const up = admonitionListPage(attributes);
    walkFromAdmonition(up.harness, ["Right", "Down", "Right", "Down", "Down"]);
    assert.deepEqual(arrowAtEdge(up.harness, "ArrowUp"), { prevented: true, opened: [[74, 77]] }, kind);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-038#S1
test("CR 157: Right with the whole page selected selects its first block", () => {
  const { harness } = page();
  assert.deepEqual(selectedLines(harness), []);
  let prevented = 0;
  harness.dispatchDocument("keydown", key("ArrowRight", { preventDefault: () => { prevented += 1; } }));
  assert.deepEqual(selectedLines(harness), [1]);
  assert.equal(prevented, 1);
  assert.equal(announcement(harness), "1 block selected");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-038#S1
test("CR 157: Right on a leaf block does nothing, Left at the top level does nothing", () => {
  const { harness } = page();
  selectBlock(harness, 50);
  press(harness, "ArrowRight");
  assert.deepEqual(selectedLines(harness), [50]);
  press(harness, "ArrowLeft");
  assert.deepEqual(selectedLines(harness), [50]);
  assert.equal(announcement(harness), "1 block selected");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-038#S1
test("CR 157: Left, Right and Escape with nothing selected, or outside edit mode, do nothing", () => {
  const { harness } = page();
  press(harness, "ArrowLeft");
  press(harness, "Escape");
  assert.deepEqual(selectedLines(harness), []);
  const reading = createRuntimeHarness();
  press(reading, "ArrowRight");
  assert.deepEqual(selectedLines(reading), []);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-038#S4
test("CR 157: the structural keys leave an open editor and modifier chords alone", () => {
  const { harness, cells } = page();
  selectBlock(harness, 60);
  press(harness, "ArrowRight");
  harness.dispatchDocument("keydown", key("ArrowRight", { shiftKey: true }));
  harness.dispatchDocument("keydown", key("ArrowRight", { metaKey: true }));
  harness.dispatchDocument("keydown", key("ArrowRight", { altKey: true }));
  assert.deepEqual(focusedCells(cells), ["0,0"]);
});

// A list at line 80 with two items: the first (lines 80 to 82) holds two paragraphs, the second
// (lines 84 and 85) one paragraph.
function listPage() {
  const harness = createRuntimeHarness({ savedState: { editMode: true } });
  const list = mapped(harness, 80, 85, 800, "ul");
  const first = mapped(harness, 80, 83, 800, "li");
  const second = mapped(harness, 84, 85, 840, "li");
  const paragraphs = [mapped(harness, 80, 80, 800, "p"), mapped(harness, 82, 82, 820, "p"), mapped(harness, 84, 85, 840, "p")];
  first.appendChild(paragraphs[0]);
  first.appendChild(paragraphs[1]);
  second.appendChild(paragraphs[2]);
  list.appendChild(first);
  list.appendChild(second);
  return { harness, list, first, second, paragraphs };
}

function opened(harness: RuntimeHarness, before: number): number[][] {
  return harness.messages.slice(before)
    .filter((message) => message.type === "previewEditOpen")
    .map((message) => [Number(message.line), Number(message.endLine)]);
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-038#S3
// @tests_req SwRS-MDOKFSTUDIO-EDIT-005#S3
test("Right walks a list down to its items and their blocks, Enter edits the selected level, Left goes back up", () => {
  const { harness, list, first, second, paragraphs } = listPage();
  selectBlock(harness, 80);
  assert.equal(list.getAttribute(SELECTED), "true");
  press(harness, "ArrowRight");
  assert.equal(first.getAttribute(SELECTED), "true", "Right on the list selects its first item");
  press(harness, "ArrowDown");
  assert.equal(second.getAttribute(SELECTED), "true");
  press(harness, "ArrowUp");
  let before = harness.messages.length;
  press(harness, "Enter");
  assert.deepEqual(opened(harness, before), [[80, 83]], "Enter on an item edits that item");

  const again = listPage();
  selectBlock(again.harness, 80);
  press(again.harness, "ArrowRight");
  press(again.harness, "ArrowRight");
  press(again.harness, "ArrowDown");
  assert.equal(again.paragraphs[1].getAttribute(SELECTED), "true", "Right on an item selects its first block");
  before = again.harness.messages.length;
  press(again.harness, "Enter");
  assert.deepEqual(opened(again.harness, before), [[82, 83]], "Enter on a block of an item edits that block only, up to the end of the item");
  assert.equal(paragraphs.length, 3);

  const up = listPage();
  selectBlock(up.harness, 80);
  press(up.harness, "ArrowRight");
  press(up.harness, "ArrowRight");
  press(up.harness, "ArrowLeft");
  assert.equal(up.first.getAttribute(SELECTED), "true", "Left goes back to the item");
  press(up.harness, "ArrowLeft");
  assert.equal(up.list.getAttribute(SELECTED), "true", "and then to the list");
  // A click on a list item opens the item, not the block under the pointer.
  const clicked = listPage();
  const clickedFrom = clicked.harness.messages.length;
  clicked.harness.dispatchDocument("click", { target: clicked.paragraphs[1], preventDefault: () => undefined });
  assert.deepEqual(opened(clicked.harness, clickedFrom), [[80, 83]], "a click opens the item");
  before = up.harness.messages.length;
  press(up.harness, "Enter");
  assert.deepEqual(opened(up.harness, before), [[80, 85]], "Enter on the selected list edits the whole list");
});

/** Opens the selected block's editor with Enter, puts the caret at the `edge` and presses `arrow`. */
function arrowAtEdge(harness: RuntimeHarness, arrow: "ArrowUp" | "ArrowDown"): { prevented: boolean; opened: number[][] } {
  press(harness, "Enter");
  harness.dispatchMessage({
    type: "previewEditSource", documentId: "file:///active.md", revision: 7, requestId: 11,
    editId: harness.messages.at(-1)?.editId, originalText: "Inner text\n",
  });
  const textarea = harness.createdElements.filter((element) => element.tagName === "TEXTAREA").at(-1)!;
  const position = arrow === "ArrowDown" ? textarea.value.length : 0;
  textarea.setSelectionRange(position, position);
  const before = harness.messages.length;
  let prevented = false;
  textarea.dispatch("keydown", { key: arrow, preventDefault: () => { prevented = true; } });
  return { prevented, opened: opened(harness, before) };
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-016#S6
test("the arrow at the edge of an admonition inner block editor stays with the text box", () => {
  for (const [arrow, line] of [["ArrowUp", 71], ["ArrowDown", 73]] as const) {
    const { harness } = page();
    selectBlock(harness, 70);
    press(harness, "ArrowRight");
    if (line === 73) press(harness, "ArrowDown");
    assert.deepEqual(selectedLines(harness), [line]);
    assert.deepEqual(arrowAtEdge(harness, arrow), { prevented: false, opened: [] }, arrow + " on the inner block at line " + line);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-016#S6
test("the arrow at the edge of a block inside a list item goes to the sibling item, then past the list", () => {
  const down = listPage();
  [down.first, down.second].forEach((item) => { item.siblingsFromParent = true; });
  selectBlock(down.harness, 80);
  press(down.harness, "ArrowRight");
  press(down.harness, "ArrowRight");
  press(down.harness, "ArrowDown");
  assert.deepEqual(arrowAtEdge(down.harness, "ArrowDown"), { prevented: true, opened: [[84, 85]] }, "to the next item");

  const past = listPage();
  [past.first, past.second].forEach((item) => { item.siblingsFromParent = true; });
  selectBlock(past.harness, 80);
  press(past.harness, "ArrowRight");
  press(past.harness, "ArrowDown");
  press(past.harness, "ArrowRight");
  assert.equal(past.paragraphs[2].getAttribute(SELECTED), "true");
  assert.deepEqual(arrowAtEdge(past.harness, "ArrowDown"), { prevented: true, opened: [[100, 100]] }, "past the list");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-038#S1
test("Up and Down on a top-level block select the block above and below, and an included block is never entered", () => {
  const { harness } = page();
  selectBlock(harness, 60);
  press(harness, "ArrowDown");
  assert.deepEqual(selectedLines(harness), [70]);
  press(harness, "ArrowUp");
  assert.deepEqual(selectedLines(harness), [60]);

  const first = page();
  first.harness.mappings.find((block) => block.getAttribute("data-sphinx-source-line") === "1")!
    .setAttribute("data-sphinx-preview-included", "true");
  press(first.harness, "ArrowRight");
  assert.deepEqual(selectedLines(first.harness), [50], "an included first block is passed over");

  const inside = page();
  inside.inner[0].setAttribute("data-sphinx-preview-included", "true");
  selectBlock(inside.harness, 70);
  press(inside.harness, "ArrowRight");
  assert.deepEqual(selectedLines(inside.harness), [73], "an included inner block is passed over");
  press(inside.harness, "ArrowUp");
  assert.deepEqual(selectedLines(inside.harness), [73], "Up never reaches the included inner block");
  inside.inner[1].setAttribute("data-sphinx-preview-included", "true");
  press(inside.harness, "Escape");
  press(inside.harness, "ArrowRight");
  assert.deepEqual(selectedLines(inside.harness), [70], "a block with only included content is not entered");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-038#S4
test("the arrows and Escape are not handled with edit mode off, a modifier, an editor open or a field as target", () => {
  const keys = ["ArrowRight", "ArrowLeft", "ArrowUp", "ArrowDown", "Escape"];
  const handled = (harness: RuntimeHarness, name: string, extra: Record<string, unknown>): boolean => {
    let prevented = false;
    harness.dispatchDocument("keydown", key(name, { preventDefault: () => { prevented = true; }, ...extra }));
    return prevented;
  };
  const reading = createRuntimeHarness();
  for (const name of keys) assert.equal(handled(reading, name, {}), false, name + " in reading mode");

  const { harness, cells } = page();
  selectBlock(harness, 60);
  press(harness, "ArrowRight");
  press(harness, "ArrowRight");
  const field = new RuntimeElement({}, harness.windowState, 0, 20, "textarea");
  const properties = new RuntimeElement({ "data-okf-properties": "" }, harness.windowState, 0, 20, "table");
  const cell = new RuntimeElement({}, harness.windowState, 0, 20, "td");
  properties.appendChild(cell);
  for (const name of keys.filter((key) => key !== "Escape")) {
    for (const modifier of ["altKey", "ctrlKey", "metaKey"]) {
      handled(harness, name, { [modifier]: true });
      assert.deepEqual(focusedCells(cells), ["0,1"], `${modifier} ${name}`);
    }
  }
  // Escape with a modifier or from a field still clears the selection (EDIT-004), but never goes
  // up to the table.
  for (const extra of [{ altKey: true }, { ctrlKey: true }, { metaKey: true }, { target: field }, { target: cell }]) {
    const modified = page();
    selectBlock(modified.harness, 60);
    press(modified.harness, "ArrowRight");
    handled(modified.harness, "Escape", extra);
    assert.deepEqual(selectedLines(modified.harness), [], `Escape ${Object.keys(extra).join()}`);
  }
  for (const name of keys.filter((key) => key !== "Escape")) {
    for (const target of [field, cell]) {
      assert.equal(handled(harness, name, { target }), false, name);
      assert.deepEqual(focusedCells(cells), ["0,1"], name);
    }
  }

  // Shift extends the run of blocks: the cell cursor never moves to a neighbour.
  for (const name of keys) {
    const shifted = page();
    selectBlock(shifted.harness, 60);
    press(shifted.harness, "ArrowRight");
    press(shifted.harness, "ArrowRight");
    handled(shifted.harness, name, { shiftKey: true });
    assert.equal(focusedCells(shifted.cells).some((focused) => focused !== "0,1"), false, "shift " + name);
  }

  const editing = page();
  selectBlock(editing.harness, 50);
  press(editing.harness, "Enter");
  for (const name of keys) {
    assert.equal(handled(editing.harness, name, {}), false, name + " with an editor open");
  }
  assert.deepEqual(focusedCells(editing.cells), []);
});
