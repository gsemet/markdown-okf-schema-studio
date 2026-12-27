import * as assert from "node:assert/strict";
import { test } from "node:test";

import { createRuntimeHarness, RuntimeElement } from "./runtimeHarness";
import { altKey, patchMessage, sourceReply } from "./runtimeTestSupport";

/**
 * The handles of a table that a content patch keeps (CR 604, features/tableRowMove.ts): the same
 * elements stay in the page, only what changed is written, and the handles of a table that changed or
 * left are taken off.
 */

const SOURCE = "| H1 | H2 |\n| --- | --- |\n| a | 1 |\n| b | 2 |\n| c | 3 |\n";

type Harness = ReturnType<typeof createRuntimeHarness>;

interface FakeTable {
  table: RuntimeElement;
  rows: RuntimeElement[];
}

/** A pipe table of a header and `bodyRows` body rows, mapped from `line`, `top` pixels down the page. */
function pipeTable(harness: Harness, line: number, top: number, bodyRows = 3): FakeTable {
  const table = new RuntimeElement({
    "data-sphinx-source-end-line": String(line + 1 + bodyRows),
    "data-sphinx-source-file": "/workspace/active.md",
    "data-sphinx-source-line": String(line),
  }, harness.windowState, top, 30 * (bodyRows + 1), "table");
  const rows: RuntimeElement[] = [];
  for (let index = 0; index <= bodyRows; index += 1) addRow(harness, { table, rows }, index);
  table.rows = rows;
  harness.contentTables.push(table);
  return { table, rows };
}

/** A row at `index` of a fake table, with its two cells. */
function addRow(harness: Harness, fake: FakeTable, index: number): RuntimeElement {
  const head = index === 0;
  const row = new RuntimeElement({}, harness.windowState, 30 * index + fake.table.top, 30, "tr");
  row.rowIndex = index;
  const first = new RuntimeElement({}, harness.windowState, row.top, 30, head ? "th" : "td");
  const second = new RuntimeElement({}, harness.windowState, row.top, 30, head ? "th" : "td");
  second.cellIndex = 1;
  row.cells = [first, second];
  row.appendChild(first);
  row.appendChild(second);
  fake.table.appendChild(row);
  fake.rows.push(row);
  return row;
}

/** The handles of the table that starts at `line`, still in the page. */
const handlesOf = (harness: Harness, line: number): RuntimeElement[] => harness.createdElements.filter((element) =>
  !element.removed && !element.parentElement?.removed && (element.getAttribute("data-okf-row-handle") !== null || element.getAttribute("data-okf-col-handle") !== null)
  && (element.getAttribute("data-okf-row-table") ?? element.getAttribute("data-okf-col-table")) === String(line));

const layerOf = (harness: Harness): RuntimeElement | undefined => harness.createdElements
  .find((element) => !element.removed && element.getAttribute("data-okf-row-handle-layer") === "true");

let patches = 0;
/** A content patch of the page, as a live update gives: edit mode is applied again, the tables are looked at again. */
function patch(harness: Harness): void {
  const base = { revision: 7 + patches, requestId: 11 + patches, next: { revision: 8 + patches, requestId: 12 + patches } };
  patches += 1;
  harness.dispatchMessage(patchMessage(base));
  harness.flushFrames();
}

/** A resize of the content: the handles are placed again, with no width mode layout pass before it. */
function resize(harness: Harness): void {
  harness.triggerResizeObserver();
  harness.flushFrames();
}

/** A page of edit mode with two tables, the handles placed. */
function twoTables(): { harness: Harness; first: FakeTable; second: FakeTable } {
  patches = 0;
  const harness = createRuntimeHarness({ trackFocus: true, blurOnFocusChange: true });
  const first = pipeTable(harness, 20, 100);
  const second = pipeTable(harness, 40, 400);
  harness.editModeButton.dispatch("click");
  harness.flushFrames();
  return { harness, first, second };
}

const focusedOf = (harness: Harness): RuntimeElement | undefined => (harness.windowState as { focused?: RuntimeElement }).focused;

const same = (a: readonly unknown[], b: readonly unknown[]): boolean => a.length === b.length && a.every((item, at) => item === b[at]);

const dragEvent = (clientY: number, dataTransfer: Record<string, unknown>) => ({
  clientY, dataTransfer, preventDefault: () => undefined, stopPropagation: () => undefined,
});

// @tests_req SwRS-MDOKFSTUDIO-TABLE-027#S1
test("a patch that keeps a table and changes a row of another keeps the handles and the layer of the first", () => {
  const { harness, first, second } = twoTables();
  const before = handlesOf(harness, 20);
  const old = handlesOf(harness, 40);
  const layer = layerOf(harness);
  assert.equal(before.length, 3 + 2, "the handles of three body rows and two columns");
  assert.ok(layer && old.length === 5);
  addRow(harness, second, 4);
  patch(harness);
  assert.ok(same(handlesOf(harness, 20), before), "the first table keeps its row and column handles");
  assert.equal(layerOf(harness), layer, "the layer is the same element");
  assert.ok(old.every((handle) => handle.removed), "the handles of the changed table are taken off");
  const now = handlesOf(harness, 40);
  assert.equal(now.length, 4 + 2, "the changed table has handles for its four body rows and two columns");
  assert.ok(now.every((handle) => !old.includes(handle)));
  assert.ok(first.table.getAttribute("data-okf-row-handles") === "true" && second.table.getAttribute("data-okf-row-handles") === "true");
  assert.ok(now.every((handle) => handle.parentElement === layer), "every handle sits in the one layer");
});

// @tests_req SwRS-MDOKFSTUDIO-TABLE-027#S2
test("a patch that removes a table takes its handles off, and the last table takes the layer off", () => {
  const { harness, first, second } = twoTables();
  const before = handlesOf(harness, 20);
  const old = handlesOf(harness, 40);
  const layer = layerOf(harness)!;
  harness.contentTables.splice(harness.contentTables.indexOf(second.table), 1);
  patch(harness);
  assert.ok(old.every((handle) => handle.removed), "the handles of the removed table are gone");
  assert.ok(same(handlesOf(harness, 20), before), "the handles of the other table are the same elements");
  assert.equal(layerOf(harness), layer);
  harness.contentTables.splice(harness.contentTables.indexOf(first.table), 1);
  patch(harness);
  assert.equal(handlesOf(harness, 20).length, 0, "no handle is left");
  assert.equal(layerOf(harness), undefined, "the layer is taken off");
  assert.ok(layer.removed);
});

// @tests_req SwRS-MDOKFSTUDIO-TABLE-027#S3
test("lines added above a kept table give its handles the new line, and a drag saves the row at the new lines", () => {
  const { harness, first } = twoTables();
  const before = handlesOf(harness, 20);
  first.table.setAttribute("data-sphinx-source-line", "22");
  first.table.setAttribute("data-sphinx-source-end-line", "26");
  patch(harness);
  const now = handlesOf(harness, 22);
  assert.ok(same(now, before), "the handles are the same elements and carry the new line");
  assert.equal(handlesOf(harness, 20).length, 0);
  assert.ok(now.every((handle) => (handle.getAttribute("data-okf-row-table") ?? handle.getAttribute("data-okf-col-table")) === "22"));

  const handle = now.find((candidate) => candidate.getAttribute("data-okf-row") === "1")!;
  const transfer: Record<string, unknown> = { effectAllowed: "", dropEffect: "", setData: () => undefined };
  handle.dispatch("dragstart", { dataTransfer: transfer });
  harness.windowState.scrollY = 0;
  const target = first.rows[3]!;
  target.dispatch("dragover", dragEvent(target.top + 25, transfer));
  target.dispatch("drop", dragEvent(target.top + 25, transfer));
  handle.dispatch("dragend");
  const open = harness.messages.at(-1)!;
  assert.equal(open.type, "previewEditOpen");
  assert.equal(open.line, 22);
  assert.equal(open.endLine, 26);
  sourceReply(harness, SOURCE);
  const [save] = harness.messages.filter((message) => message.type === "previewEditSave");
  assert.equal(save?.editedText, "| H1 | H2 |\n| --- | --- |\n| b | 2 |\n| c | 3 |\n| a | 1 |\n");
});

// @tests_req SwRS-MDOKFSTUDIO-TABLE-027#S4
test("a second placement of the handles writes no position and no push attribute when nothing moved", () => {
  const { harness, first, second } = twoTables();
  // The first table has no room on its left (pushed right); the second one has.
  const secondBox = { top: second.table.top, height: second.table.height, left: 80, bottom: second.table.top + second.table.height, width: 200 };
  second.table.rectProvider = () => secondBox;
  resize(harness);
  assert.equal(first.table.getAttribute("data-okf-row-shift"), "true");
  assert.equal(second.table.getAttribute("data-okf-row-shift"), null);
  const writes: string[] = [];
  const written = (): string[] => writes;
  for (const handle of [...handlesOf(harness, 20), ...handlesOf(harness, 40)]) {
    const setProperty = handle.style.setProperty;
    handle.style.setProperty = (name: string, value: string): void => {
      writes.push(`${handle.getAttribute("aria-label")} ${name}`);
      setProperty(name, value);
    };
  }
  for (const { table } of [first, second]) {
    for (const method of ["setAttribute", "removeAttribute"] as const) {
      const original = table[method].bind(table) as (name: string, value?: string) => void;
      table[method] = ((name: string, value?: string): void => {
        if (name === "data-okf-row-shift") writes.push(`${table.getAttribute("data-sphinx-source-line")} ${method} ${name}`);
        original(name, value);
      }) as never;
    }
  }
  resize(harness);
  resize(harness);
  assert.deepEqual(written(), [], "nothing moved, so nothing is written");

  // A push that changes: the first table gets room, the second one loses it.
  const firstBox = { top: first.table.top, height: first.table.height, left: 80, bottom: first.table.top + first.table.height, width: 200 };
  first.table.rectProvider = () => firstBox;
  second.table.rectProvider = undefined;
  resize(harness);
  assert.equal(first.table.getAttribute("data-okf-row-shift"), null, "the table that has room is not pushed any more");
  assert.equal(second.table.getAttribute("data-okf-row-shift"), "true", "the table that lost its room is pushed");
  assert.ok(written().some((write) => write.includes("20 removeAttribute")) && written().some((write) => write.includes("40 setAttribute")));
});

// @tests_req SwRS-MDOKFSTUDIO-TABLE-027#S5
test("a kept handle that holds the focus lets it go on a patch, and the handle of a moved row gets it back", () => {
  const { harness, first } = twoTables();
  const handle = handlesOf(harness, 20).find((candidate) => candidate.getAttribute("data-okf-row") === "1")!;
  handle.focus({ preventScroll: true });
  assert.equal(focusedOf(harness), handle);
  patch(harness);
  assert.ok(!handle.removed, "the handle is kept");
  assert.notEqual(focusedOf(harness), handle, "it lost the focus, as a rebuilt handle does");

  const moving = handlesOf(harness, 20).find((candidate) => candidate.getAttribute("data-okf-row") === "2")!;
  moving.dispatch("keydown", altKey("ArrowDown"));
  sourceReply(harness, SOURCE);
  assert.equal(harness.messages.filter((message) => message.type === "previewEditSave").length, 1);
  patch(harness);
  const next = handlesOf(harness, 20).find((candidate) => candidate.getAttribute("data-okf-row") === "3")!;
  assert.equal(focusedOf(harness), next, "the handle of the moved row has the focus");
  assert.equal(next.focusOptions?.preventScroll, true);
  assert.ok(first.table.getAttribute("data-okf-row-handles") === "true");
});

// @tests_req SwRS-MDOKFSTUDIO-TABLE-027#S6
test("a kept table gets new handles when its header cells change, loses them when it can no longer move", () => {
  const { harness, first, second } = twoTables();
  const inLayer = (): Array<string | null> => layerOf(harness)!.childElements.filter((handle) => !handle.removed)
    .map((handle) => handle.getAttribute("data-okf-row-table") ?? handle.getAttribute("data-okf-col-table"));
  const tables = (lines: Array<string | null>): string => lines.filter((line, at) => line !== lines[at - 1]).join();
  assert.equal(handlesOf(harness, 20).length, 5, "turning edit mode on builds every handle");

  const old = handlesOf(harness, 20);
  const header = new RuntimeElement({}, harness.windowState, first.rows[0]!.top, 30, "th");
  header.cellIndex = 0;
  first.rows[0]!.cells = [header, first.rows[0]!.cells![1]!];
  first.rows[0]!.appendChild(header);
  patch(harness);
  assert.ok(old.every((handle) => handle.removed), "another header cell: new handles");
  assert.equal(handlesOf(harness, 20).length, 5);
  assert.equal(tables(inLayer()), "20,40", "the handles stay in the order of the tables of the page");

  // A table captioned by a {table} directive sits in a figure and cannot move.
  const figure = new RuntimeElement({}, harness.windowState, second.table.top, 100, "figure");
  harness.body.appendChild(figure);
  figure.appendChild(second.table);
  const moving = handlesOf(harness, 40);
  patch(harness);
  assert.ok(moving.every((handle) => handle.removed), "a table that can no longer move loses its handles");
  assert.equal(handlesOf(harness, 40).length, 0);
});
