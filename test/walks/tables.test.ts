/**
 * Walks of the table use cases on the walk bench (`bench.ts`): one test per use-case path, each from
 * its starting state to its final result, with real clicks, keys and drags, as the writer goes
 * through it. A result is read in the page and in the document.
 */
import * as assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import type { Locator, Page } from "playwright-core";

import { hintOver } from "../page/chromiumPage";
import { fixtures, openWalk, TIMEOUT_MS, until, type Walk } from "./bench";

const CONTENT = "#sphinx-myst-preview-content";
const TABLE = `${CONTENT} table`;
const CELL_EDITOR = "[data-sphinx-preview-table-cell-editor]";
const CELL = `${CELL_EDITOR} textarea`;
const BAR = "[data-sphinx-table-menu]";
// The cell editor carries the block editor's attribute too.
const RAW_EDITOR = "[data-sphinx-preview-block-editor]:not([data-sphinx-preview-table-cell-editor])";
const RAW = `${RAW_EDITOR} textarea`;
// The raw text box and the palette above it.
const RAW_HOST = "[data-sphinx-preview-block-editor-host]";
const END_OF_TEXT = process.platform === "darwin" ? "Meta+ArrowDown" : "Control+End";

/** The walk on the document `text`, in edit mode. */
async function openEditing(t: TestContext, files: Record<string, string>, open: string): Promise<Walk | undefined> {
  const walk = await openWalk(t, { files, open });
  if (!walk) return undefined;
  await hintOver(walk.page);
  const toggle = walk.page.locator("[data-sphinx-preview-edit-toggle]");
  if ((await toggle.getAttribute("data-edit-mode")) !== "on") await toggle.click();
  await walk.page.locator("html[data-sphinx-preview-edit-mode='on']").waitFor({ timeout: TIMEOUT_MS });
  return walk;
}

const document1 = (lines: readonly string[]): string => `${lines.join("\n")}\n`;

const exactly = (text: string): RegExp => new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&")}$`, "u");

/** The rendered cell that shows exactly `text`. */
const cellShowing = (page: Page, text: string): Locator =>
  page.locator(`${TABLE} :is(th, td)`).filter({ hasText: exactly(text) });

/** The texts of the cells of the rendered table, row by row. */
const shownRows = (page: Page): Promise<string[][]> => page.locator(`${TABLE} tr`).evaluateAll((rows) =>
  rows.map((row) => Array.from(row.querySelectorAll("th, td"), (cell) => (cell.textContent ?? "").trim())));

const untilShown = (walk: Walk, rows: readonly string[][]): Promise<void> =>
  until(`the page to show the rows ${JSON.stringify(rows)}`, async () =>
    JSON.stringify(await shownRows(walk.page)) === JSON.stringify(rows));

const untilDocument = (walk: Walk, expected: string, what: string): Promise<void> =>
  until(`the document to hold ${what}: ${JSON.stringify(expected)}`, () => walk.documentText() === expected)
    .catch((error: unknown) => assert.fail(`${String(error)} It holds ${JSON.stringify(walk.documentText())}`));

const count = (page: Page, selector: string): Promise<number> => page.locator(selector).count();

const untilNoEditor = (walk: Walk): Promise<void> => until("every editor to close", async () =>
  await count(walk.page, CELL_EDITOR) === 0 && await count(walk.page, RAW_EDITOR) === 0);

/** Opens the cell editor of the cell that shows `text`, and waits for its table bar. */
async function openCell(walk: Walk, text: string): Promise<void> {
  await cellShowing(walk.page, text).click();
  await walk.page.locator(CELL).waitFor({ timeout: TIMEOUT_MS });
  await walk.page.locator(BAR).waitFor({ timeout: TIMEOUT_MS });
  assert.equal(await count(walk.page, RAW_EDITOR), 0, "the raw text box stays closed");
}

/** The text of the open cell editor. */
const cellText = (page: Page): Promise<string> => page.locator(CELL).inputValue();

const paletteButton = (walk: Walk, action: string): Locator =>
  walk.page.locator(`${RAW_HOST} button[data-edit-action="${action}"]`);

const done = (walk: Walk): Promise<void> => walk.page.getByRole("button", { name: "Done editing" }).click();

// @tests_req StRS-MDOKFSTUDIO-TABLE-001#S1
test("a writer edits a cell in place and Enter, Done or leaving it saves and closes it", async (t) => {
  const source = document1(["# Edit one cell", "", "| Name | Note |", "| --- | --- |", "| one | **y** |",
    "| two | x |", "| three | z |"]);
  const walk = await openEditing(t, { "cells.md": source }, "cells.md");
  if (!walk) return;

  await walk.page.locator(`${TABLE} td`).filter({ has: walk.page.locator("strong", { hasText: exactly("y") }) }).click();
  const editor = walk.page.locator(`${TABLE} td [aria-label="Markdown table cell editor"]`);
  await editor.waitFor({ timeout: TIMEOUT_MS });
  assert.equal(await editor.locator("textarea").inputValue(), "**y**", "the cell editor holds the raw text");

  await walk.page.keyboard.press("End");
  await walk.page.keyboard.type("es");
  const typed = source.replace("| one | **y** |", "| one | **y**es |");
  await untilDocument(walk, typed, "the whole table with the typed text, before Enter");
  assert.equal(await count(walk.page, CELL_EDITOR), 1, "the editor is still open after the save");
  await walk.page.keyboard.press("Enter");
  await untilNoEditor(walk);
  await cellShowing(walk.page, "yes").waitFor({ timeout: TIMEOUT_MS });

  await openCell(walk, "x");
  await walk.page.keyboard.press("End");
  await walk.page.keyboard.type("1");
  await done(walk);
  const saved = typed.replace("| two | x |", "| two | x1 |");
  await untilDocument(walk, saved, "the cell saved by Done");
  await untilNoEditor(walk);
  await cellShowing(walk.page, "x1").waitFor({ timeout: TIMEOUT_MS });

  await openCell(walk, "z");
  // A loss of focus within 500 ms of a pointer press is part of the click.
  await walk.page.waitForTimeout(700);
  await walk.page.keyboard.press("End");
  await walk.page.keyboard.type("9");
  // The writer leaves the cell: a click on the empty margin of the page.
  await walk.page.mouse.click(5, 690);
  await untilDocument(walk, saved.replace("| three | z |", "| three | z9 |"), "the cell saved by leaving it");
  await untilNoEditor(walk);
  await cellShowing(walk.page, "z9").waitFor({ timeout: TIMEOUT_MS });
});

// @tests_req StRS-MDOKFSTUDIO-TABLE-001#S2
test("a cell of a table in a quote, an alert or an admonition is edited cell by cell", async (t) => {
  const source = document1(["# Tables in containers", "", "> | Q1 | Q2 |", "> | --- | --- |", "> | qa | qb |",
    "", "> [!NOTE]", "> | N1 | N2 |", "> | --- | --- |", "> | na | nb |", "", "```{note}", ":class: wide",
    "| M1 | M2 |", "| --- | --- |", "| ma | mb |", "```"]);
  const walk = await openEditing(t, { "containers.md": source }, "containers.md");
  if (!walk) return;

  let expected = source;
  for (const [cell, line] of [["qa", "> | qa | qb |"], ["na", "> | na | nb |"], ["ma", "| ma | mb |"]] as const) {
    await openCell(walk, cell);
    await walk.page.keyboard.press("End");
    await walk.page.keyboard.type("X");
    await walk.page.keyboard.press("Enter");
    expected = expected.replace(line, line.replace(cell, `${cell}X`));
    await untilDocument(walk, expected, `only the cell ${cell} changed, every prefix kept`);
    await untilNoEditor(walk);
    await cellShowing(walk.page, `${cell}X`).waitFor({ timeout: TIMEOUT_MS });
  }
});

/** A real drag of the mouse from the centre of `handle` to the given fractions of the box of `target`. */
async function drag(walk: Walk, handle: Locator, target: Locator, at: { x: number; y: number }): Promise<void> {
  const from = await handle.boundingBox();
  const to = await target.boundingBox();
  assert.ok(from && to, "the handle and the drop target have a box");
  await walk.page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await walk.page.mouse.down();
  await walk.page.mouse.move(from.x + from.width / 2 + 4, from.y + from.height / 2 + 8, { steps: 3 });
  await walk.page.mouse.move(to.x + to.width * at.x, to.y + to.height * at.y, { steps: 12 });
  await walk.page.mouse.up();
}

const focused = (handle: Locator): Promise<boolean> =>
  handle.evaluate((element) => element === element.ownerDocument.activeElement);

/** The header line of the pipe table of `text`: its first two lines that start with a pipe. */
const headerLines = (text: string): string[] => text.split("\n").filter((line) => line.startsWith("|")).slice(0, 2);

// @tests_req StRS-MDOKFSTUDIO-TABLE-002#S1
test("a row is moved by its handle and by Alt+Up, the header rows kept", async (t) => {
  const table = (...rows: string[]): string =>
    document1(["# Move a row", "", "| Item | Quantity |", "| --- | --- |", ...rows]);
  const apple = "| apple | 1 |";
  const lemon = "| lemon | 2 |";
  const melon = "| melon | 3 |";
  const source = table(apple, lemon, melon);
  const walk = await openEditing(t, { "rows.md": source }, "rows.md");
  if (!walk) return;
  const handle = (row: number): Locator => walk.page.locator(`.okf-table-row-handle[data-okf-row="${row}"]`);

  await handle(3).waitFor({ state: "attached", timeout: TIMEOUT_MS });
  assert.equal(await count(walk.page, ".okf-table-row-handle"), 3, "one handle for each body row");
  assert.equal(await count(walk.page, ".okf-table-row-handle[data-okf-row='0']"), 0, "none for the header");

  const before = walk.documentChanges();
  await drag(walk, handle(1), walk.page.locator(`${TABLE} tbody tr`).last(), { x: 0.5, y: 0.8 });
  await untilDocument(walk, table(lemon, melon, apple), "the first row moved to the end");
  assert.equal(walk.documentChanges(), before + 1, "the drag changes the document once");
  assert.deepEqual(headerLines(walk.documentText()), headerLines(source), "the header rows are the same");
  await until("the page to show the moved row and give its handle the focus", async () =>
    (await shownRows(walk.page)).map((row) => row[0]).join() === "Item,lemon,melon,apple"
    && await focused(handle(3)));

  await walk.page.keyboard.press("Alt+ArrowUp");
  await untilDocument(walk, table(lemon, apple, melon), "the row one place higher");
  assert.deepEqual(headerLines(walk.documentText()), headerLines(source), "the header rows are the same");
  await until("the page to show the row one place higher", async () =>
    (await shownRows(walk.page)).map((row) => row[0]).join() === "Item,lemon,apple,melon");
});

// @tests_req StRS-MDOKFSTUDIO-TABLE-002#S2
test("a column is moved by its handle and by Alt+Left", async (t) => {
  const table = (...lines: string[]): string => document1(["# Move a column", "", ...lines]);
  const source = table("| Item | Colour | Weight |", "| --- | --- | --- |", "| apple | red | 100 |",
    "| lemon | yellow | 120 |");
  const walk = await openEditing(t, { "columns.md": source }, "columns.md");
  if (!walk) return;
  const handle = (column: number): Locator => walk.page.locator(`.okf-table-col-handle[data-okf-col="${column}"]`);

  await handle(2).waitFor({ state: "attached", timeout: TIMEOUT_MS });
  assert.equal(await count(walk.page, ".okf-table-col-handle"), 3, "one handle for each column");
  const tableTop = (await walk.page.locator(TABLE).boundingBox())!.y;
  for (let column = 0; column < 3; column += 1) {
    const box = (await handle(column).boundingBox())!;
    assert.ok(box.y + box.height <= tableTop + 1, `the handle of column ${column} is above the table`);
  }

  await drag(walk, handle(0), walk.page.locator(`${TABLE} th`).last(), { x: 0.8, y: 0.5 });
  await untilDocument(walk, table("| Colour | Weight | Item |", "| --- | --- | --- |", "| red | 100 | apple |",
    "| yellow | 120 | lemon |"), "the first column moved to the end");
  await until("the page to show the moved column and give its handle the focus", async () =>
    (await shownRows(walk.page))[0]!.join() === "Colour,Weight,Item" && await focused(handle(2)));

  await walk.page.keyboard.press("Alt+ArrowLeft");
  await untilDocument(walk, table("| Colour | Item | Weight |", "| --- | --- | --- |", "| red | apple | 100 |",
    "| yellow | lemon | 120 |"), "the column one place to the left");
  await until("the page to show the column one place to the left", async () =>
    (await shownRows(walk.page))[0]!.join() === "Colour,Item,Weight");
});

// @tests_req StRS-MDOKFSTUDIO-TABLE-003#S1
test("the keyboard moves the cell editor from cell to cell and keeps the typed text", async (t) => {
  const source = document1(["# Keyboard", "", "| Name | Value |", "| --- | --- |", "| one | 1 |", "| two | 2 |"]);
  const walk = await openEditing(t, { "keys.md": source }, "keys.md");
  if (!walk) return;
  const editorAt = (row: number, column: number): Promise<number> =>
    count(walk.page, `${TABLE} tbody tr:nth-child(${row}) td:nth-child(${column}) ${CELL}`);
  const open = async (row: number, column: number, text: string): Promise<void> => {
    await until(`the editor in row ${row}, column ${column} with ${text}`,
      async () => await editorAt(row, column) === 1 && await cellText(walk.page) === text);
  };

  await openCell(walk, "one");
  await walk.page.keyboard.press("End");
  await walk.page.keyboard.type("X");
  await walk.page.keyboard.press("Tab");
  await open(1, 2, "1");
  await walk.page.keyboard.press("Shift+Tab");
  await open(1, 1, "oneX");
  await walk.page.keyboard.press("End");
  await walk.page.keyboard.press("ArrowRight");
  await open(1, 2, "1");
  await cellShowing(walk.page, "oneX").waitFor({ timeout: TIMEOUT_MS });
  await walk.page.keyboard.press("Enter");
  await untilDocument(walk, source.replace("| one | 1 |", "| oneX | 1 |"), "the text typed in the cell that was left");
  await untilNoEditor(walk);
});

const TWO_ROWS = ["# Rows", "", "| Name | Value |", "| --- | --- |", "| one | 1 |", "| two | 2 |"];

// @tests_req StRS-MDOKFSTUDIO-TABLE-004#S1
test("Row below of the table bar adds an empty row under the selected one", async (t) => {
  const source = document1(TWO_ROWS);
  const walk = await openEditing(t, { "add.md": source }, "add.md");
  if (!walk) return;

  await openCell(walk, "one");
  const bar = walk.page.getByRole("toolbar", { name: "Table row and column actions" });
  const barBox = (await bar.boundingBox())!;
  const tableBox = (await walk.page.locator(TABLE).boundingBox())!;
  assert.ok(barBox.y + barBox.height <= tableBox.y + 1 && tableBox.y - (barBox.y + barBox.height) < 40,
    `the bar is directly above the table: ${JSON.stringify({ barBox, tableBox })}`);
  await bar.getByText("Row 1 of 2 · column 1 of 2").waitFor({ timeout: TIMEOUT_MS });

  await bar.getByRole("button", { name: "Insert row after selected row" }).click();
  await untilDocument(walk, source.replace("| one | 1 |\n", "| one | 1 |\n|     |   |\n"), "an empty row after the first one");
  await walk.page.locator(`${TABLE} tbody tr:nth-child(2) td:nth-child(1) ${CELL}`).waitFor({ timeout: TIMEOUT_MS });
  await walk.page.keyboard.press("Escape");
  await untilNoEditor(walk);
  await untilShown(walk, [["Name", "Value"], ["one", "1"], ["", ""], ["two", "2"]]);
});

// @tests_req StRS-MDOKFSTUDIO-TABLE-004#S2
test("Row − of the table bar deletes the selected row and keeps the others", async (t) => {
  const source = document1([...TWO_ROWS, "| three | 3 |"]);
  const walk = await openEditing(t, { "delete.md": source }, "delete.md");
  if (!walk) return;

  await openCell(walk, "two");
  const bar = walk.page.getByRole("toolbar", { name: "Table row and column actions" });
  await bar.getByRole("button", { name: "Delete selected row" }).click();
  await untilDocument(walk, source.replace("| two | 2 |\n", ""), "the table without the selected row");
  await walk.page.locator(CELL).waitFor({ timeout: TIMEOUT_MS });
  await walk.page.keyboard.press("Escape");
  await untilNoEditor(walk);
  await untilShown(walk, [["Name", "Value"], ["one", "1"], ["three", "3"]]);
});

/** Opens the raw text box of the table below the paragraph that shows `paragraph`: ArrowDown from its end. */
async function openRawTable(walk: Walk, paragraph: string, starts: string): Promise<void> {
  await walk.page.locator(`${CONTENT} p`, { hasText: paragraph }).click();
  await walk.page.locator(RAW).waitFor({ timeout: TIMEOUT_MS });
  await walk.page.keyboard.press(END_OF_TEXT);
  await walk.page.keyboard.press("ArrowDown");
  await until(`the raw text box of the table, starting with ${starts}`, async () =>
    await count(walk.page, RAW) === 1 && (await walk.page.locator(RAW).inputValue()).startsWith(starts));
}

// @tests_req StRS-MDOKFSTUDIO-TABLE-005#S1
test("a pipe table becomes a list-table and comes back byte for byte", async (t) => {
  const files = fixtures("table-editing", "convert.md");
  const source = files["convert.md"]!;
  const paragraph = "The table below becomes a list-table and comes back.";
  const walk = await openEditing(t, files, "convert.md");
  if (!walk) return;
  const cells = await shownRows(walk.page);

  // The palette in MyST mode, chosen in its own select.
  await walk.page.locator(`${CONTENT} p`, { hasText: paragraph }).click();
  await walk.page.locator(`${RAW_HOST} select[aria-label="Palette buttons"]`).selectOption("myst");
  await walk.page.keyboard.press("Escape");
  await untilNoEditor(walk);

  await openRawTable(walk, paragraph, "| Fruit");
  const before = walk.documentChanges();
  await paletteButton(walk, "listTable").click();
  await until("the document to hold a list-table", () => walk.documentText().includes("```{list-table}"));
  await done(walk);
  await untilNoEditor(walk);
  assert.equal(walk.documentChanges(), before + 1, "the conversion changes the document once");
  await untilShown(walk, cells);

  await openRawTable(walk, paragraph, "```{list-table}");
  await paletteButton(walk, "pipeTable").click();
  await until("the document to hold a pipe table again", () => !walk.documentText().includes("{list-table}"));
  await done(walk);
  await untilNoEditor(walk);
  assert.equal(walk.documentText(), source, "the document is the first one, byte for byte");
});

// @tests_req StRS-MDOKFSTUDIO-TABLE-005#S2
test("List table in the table bar converts the table with the text typed in the cell, in one change", async (t) => {
  const source = document1(["# Convert while editing", "", "| Fruit | Colour |", "| --- | --- |", "| Apple | red |",
    "| Lemon | yellow |"]);
  const walk = await openEditing(t, { "editing.md": source }, "editing.md");
  if (!walk) return;

  await openCell(walk, "Apple");
  await walk.page.keyboard.press("End");
  const box = (await walk.page.locator(`${BAR} [data-sphinx-table-operation="Convert to list-table"]`).boundingBox())!;
  const before = walk.documentChanges();
  // Typed, then pressed at once: the autosave of the typed text (400 ms) must not come first.
  await walk.page.keyboard.type("s");
  await walk.page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await until("the document to hold the list-table with the typed text",
    () => walk.documentText().includes("```{list-table}") && walk.documentText().includes("- Apples\n"));
  await untilNoEditor(walk);
  await cellShowing(walk.page, "Apples").waitFor({ timeout: TIMEOUT_MS });
  // Longer than the autosave: no second change follows.
  await walk.page.waitForTimeout(700);
  assert.equal(walk.documentChanges(), before + 1, "one change converts the table");
});

// @tests_req StRS-MDOKFSTUDIO-TABLE-006#S1
test("a cell edit changes one line of a padded or a compact table and keeps its padding", async (t) => {
  const source = document1(["# Table document", "", "| Column A | Column B |", "|----------|----------|",
    "| first    | second   |", "", "Between the tables.", "", "| Step | Owner |", "|---|---|", "| Plan | Ana |",
    "| Ship | Bo |"]);
  const walk = await openEditing(t, { "padded.md": source }, "padded.md");
  if (!walk) return;

  let expected = source;
  for (const [cell, typed, from, to] of [
    ["second", "!", "| first    | second   |", "| first    | second!  |"],
    ["Ana", " Lee", "| Plan | Ana |", "| Plan | Ana Lee |"],
  ] as const) {
    await openCell(walk, cell);
    await walk.page.keyboard.press("End");
    await walk.page.keyboard.type(typed);
    await walk.page.keyboard.press("Enter");
    expected = expected.replace(from, to);
    await untilDocument(walk, expected, `only the line of ${cell} changed, its padding kept`);
    await untilNoEditor(walk);
    await cellShowing(walk.page, `${cell}${typed}`).waitFor({ timeout: TIMEOUT_MS });
  }
});

// @tests_req StRS-MDOKFSTUDIO-TABLE-007#S1
test("Bold of the Cell formatting group formats the selected text, saved by Enter", async (t) => {
  const source = document1(["# Format", "", "| Fruit | Colour |", "| --- | --- |", "| apple | red |"]);
  const walk = await openEditing(t, { "format.md": source }, "format.md");
  if (!walk) return;

  await openCell(walk, "red");
  // Ctrl+A is a VS Code key binding, so the text is selected with the text box's own keys.
  await walk.page.keyboard.press("End");
  await walk.page.keyboard.press("Shift+Home");
  await walk.page.getByRole("group", { name: "Cell formatting" }).getByRole("button", { name: "Bold" }).click();
  await until("the cell text in two asterisks", async () => await cellText(walk.page) === "**red**")
    .catch(async (error: unknown) => assert.fail(`${String(error)} It is ${JSON.stringify(await cellText(walk.page))}`));
  assert.equal(await count(walk.page, CELL_EDITOR), 1, "the editor is still open");
  await walk.page.keyboard.press("Enter");
  await untilDocument(walk, source.replace("| apple | red |", "| apple | **red** |"), "the row with the bold text");
  await untilNoEditor(walk);
  await walk.page.locator(`${TABLE} td strong`, { hasText: exactly("red") }).waitFor({ timeout: TIMEOUT_MS });
});

// @tests_req StRS-MDOKFSTUDIO-TABLE-008#S1
test("a table is inserted after a paragraph and its column is centred", async (t) => {
  const source = document1(["# Insert a table", "", "A paragraph to keep."]);
  const walk = await openEditing(t, { "insert.md": source }, "insert.md");
  if (!walk) return;

  await walk.page.locator(`${CONTENT} p`, { hasText: "A paragraph to keep." }).click();
  await walk.page.locator(RAW).waitFor({ timeout: TIMEOUT_MS });
  await walk.page.keyboard.press(END_OF_TEXT);
  await paletteButton(walk, "table").click();
  await walk.page.locator(`${RAW_HOST} [data-grid-row="3"][data-grid-col="2"]`).click();
  const inserted = (delimiter: string): string => document1(["# Insert a table", "", "A paragraph to keep.", "",
    "| Column 1 | Column 2 |", delimiter, "|  |  |", "|  |  |"]);
  await untilDocument(walk, inserted("| --- | --- |"), "a 3 x 2 pipe table after the paragraph, on its own lines");

  await paletteButton(walk, "columnAlign").click();
  await walk.page.locator(`${RAW_HOST} [data-edit-option="center"]`).click();
  await untilDocument(walk, inserted("| :---: | --- |"), "only the delimiter cell of the caret's column changed");

  await done(walk);
  await untilNoEditor(walk);
  await untilShown(walk, [["Column 1", "Column 2"], ["", ""], ["", ""]]);
  assert.deepEqual(await walk.page.locator(`${TABLE} th`).evaluateAll((headers) =>
    headers.map((header) => getComputedStyle(header).textAlign === "center")), [true, false]);
});
