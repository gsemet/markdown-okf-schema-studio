/**
 * The layout of the open cell editor on the walk bench (`bench.ts`), which draws the product's page
 * with its real styles: how a long text wraps and what the columns of the table do.
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import type { Page } from "playwright-core";

import { hintOver } from "../page/chromiumPage";
import { openWalk, TIMEOUT_MS, until } from "./bench";

const TABLE = "#sphinx-myst-preview-content table";
const CELL = "[data-sphinx-preview-table-cell-editor] textarea";

const LONG = "The brake pedal travels further than the drawing allows when the booster is cold ".repeat(3).trim();
// The two cells edited show one short word, so their row is one line high before the editor opens, and hold a
// long text the reading view does not show: a link title, and a link address without a space. The wrap and the
// taller row do not depend on the fonts of the platform.
const SENTENCE = `[pedal](#pedal "${LONG}")`;
const WORD = `[pad](#${"x".repeat(600)})`;
// A word the reading view shows whole: it keeps the column of the notes wider than 300 px, so that the editor
// does not widen it, and much narrower than the two texts above.
const WIDE = "x".repeat(90);
const SOURCE = `# Long cells\n\n| Part | Note | Code |\n| --- | --- | --- |\n| brake | ${SENTENCE} | a |\n| word | ${WORD} | b |\n| wide | ${WIDE} | c |\n`;

const columnWidths = (page: Page): Promise<number[]> => page.locator(`${TABLE} th`).evaluateAll((cells) =>
  cells.map((cell) => cell.getBoundingClientRect().width));

const rowHeight = (page: Page, row: number): Promise<number> =>
  page.locator(`${TABLE} tr`).nth(row).evaluate((element) => element.getBoundingClientRect().height);

async function editMode(page: Page): Promise<void> {
  const toggle = page.locator("[data-sphinx-preview-edit-toggle]");
  if ((await toggle.getAttribute("data-edit-mode")) !== "on") await toggle.click();
  await page.locator("html[data-sphinx-preview-edit-mode='on']").waitFor({ timeout: TIMEOUT_MS });
}

// @tests_req SwRS-MDOKFSTUDIO-TABLE-003#S2
// @tests_req SwRS-MDOKFSTUDIO-TABLE-003#S3
test("the open cell wraps a long text, also one without a space, and the other columns keep their width", async (t) => {
  const walk = await openWalk(t, { files: { "long.md": SOURCE }, open: "long.md" });
  if (!walk) return;
  const { page } = walk;
  await hintOver(page);
  await editMode(page);

  for (const width of [900, 460]) {
    await page.setViewportSize({ width, height: 700 });
    for (const [row, text] of [[1, SENTENCE], [2, WORD]] as const) {
      const where = `${text === WORD ? "the word" : "the sentence"} at ${width} px`;
      const before = await columnWidths(page);
      const height = await rowHeight(page, row);
      await page.locator(`${TABLE} tr`).nth(row).locator("td").nth(1).click();
      await page.locator(CELL).waitFor({ timeout: TIMEOUT_MS });
      // The field is fitted to its text after the layout.
      await until(`the field of ${where} to be as tall as its text`, () => page.locator(CELL)
        .evaluate((area) => area.scrollHeight - area.clientHeight <= 1));
      const field = await page.locator(CELL).evaluate((element) => {
        const area = element as HTMLTextAreaElement;
        const style = getComputedStyle(area);
        const box = area.closest("table")!.parentElement!.getBoundingClientRect();
        return {
          value: area.value,
          scrollsSideways: area.scrollWidth - area.clientWidth > 1,
          lines: Math.round(area.clientHeight / Number.parseFloat(style.lineHeight)),
          overflowWrap: style.overflowWrap,
          overflowY: style.overflowY,
          room: box.width,
          cell: area.closest("td")!.getBoundingClientRect().width,
        };
      });
      assert.equal(field.value, text);
      assert.equal(field.scrollsSideways, false, `no sideways scroll for ${where}`);
      assert.equal(field.overflowY, "hidden", `no scrollbar for ${where}`);
      assert.equal(field.overflowWrap, "anywhere");
      assert.ok(field.lines >= 2, `${where} wraps: ${field.lines} line(s)`);
      assert.ok(await rowHeight(page, row) > height, `the row of ${where} is taller`);
      const after = await columnWidths(page);
      for (const column of [0, 2]) {
        assert.ok(Math.abs(after[column]! - before[column]!) <= 1,
          `column ${column + 1} keeps its width for ${where}: ${before[column]} then ${after[column]}`);
      }
      const wanted = Math.max(before[1]!, Math.min(300, field.room - 36));
      assert.ok(field.cell >= wanted - 1 && field.cell <= Math.max(before[1]!, 300) + 1,
        `the edited column of ${where}: ${before[1]} then ${field.cell}, room ${field.room}`);
      await page.keyboard.press("Escape");
      await page.locator(CELL).waitFor({ state: "detached", timeout: TIMEOUT_MS });
    }
  }
});

// The column that grows when the editor opens wraps the text on fewer lines: the row can get shorter.
// Its 300 px are the cell's content, so the cell's box adds its padding and borders.
// @tests_req SwRS-MDOKFSTUDIO-TABLE-003#S2
test("the open cell of a narrow column grows wider, and its row gets shorter", async (t) => {
  // The word of the last column takes the pane, so the sentence is shown in a column as narrow as it can be.
  const source = `# Narrow column\n\n| Part | Note | Code |\n| --- | --- | --- |\n| brake | ${LONG} | ${WIDE} |\n`;
  const walk = await openWalk(t, { files: { "long.md": source }, open: "long.md" });
  if (!walk) return;
  const { page } = walk;
  await hintOver(page);
  await editMode(page);
  await page.setViewportSize({ width: 460, height: 700 });
  const before = await columnWidths(page);
  const height = await rowHeight(page, 1);
  assert.ok(before[1]! < 250, `the column starts narrow: ${before[1]} px`);
  await page.locator(`${TABLE} tr`).nth(1).locator("td").nth(1).click();
  await page.locator(CELL).waitFor({ timeout: TIMEOUT_MS });
  // The field is fitted to its text after the layout.
  await until("the field to be as tall as its text", () => page.locator(CELL)
    .evaluate((area) => area.scrollHeight - area.clientHeight <= 1));
  const open = await page.locator(CELL).evaluate((area) => {
    const cell = area.closest("td")!;
    const bounds = cell.getBoundingClientRect();
    const buttons = Array.from(cell.querySelectorAll("button"), (button) => button.getBoundingClientRect());
    return {
      cell: bounds.width,
      room: cell.closest("table")!.parentElement!.getBoundingClientRect().width,
      holds: area.getBoundingClientRect().top >= bounds.top - 1 && buttons.length === 2
        && buttons.every((button) => button.top >= area.getBoundingClientRect().bottom - 1
          && button.bottom <= bounds.bottom + 1),
    };
  });
  assert.ok(open.cell >= Math.min(300, open.room - 36) - 1 && open.cell <= 340,
    `the column grows to 300 px or the room: ${before[1]} then ${open.cell}, room ${open.room}`);
  assert.ok(open.holds, "the cell holds the field and the two buttons under it");
  const shorter = await rowHeight(page, 1);
  assert.ok(shorter < height, `the row is shorter with the editor: ${height} then ${shorter}`);
  const after = await columnWidths(page);
  for (const column of [0, 2]) {
    assert.ok(Math.abs(after[column]! - before[column]!) <= 1,
      `column ${column + 1} keeps its width: ${before[column]} then ${after[column]}`);
  }
});

// The cell editor leaves its cell from the first or the last wrapped line only.
// @tests_req SwRS-MDOKFSTUDIO-TABLE-023#S5
test("ArrowUp and ArrowDown move between the wrapped lines of a long cell before they leave it", async (t) => {
  // Without the long word, which would widen the column, the sentence wraps on several lines.
  const source = `# Long cell\n\n| Part | Note |\n| --- | --- |\n| brake | ${LONG} |\n| pad | worn |\n`;
  const walk = await openWalk(t, { files: { "long.md": source }, open: "long.md" });
  if (!walk) return;
  const { page } = walk;
  await hintOver(page);
  await editMode(page);
  await page.setViewportSize({ width: 460, height: 700 });
  await page.locator(`${TABLE} tr`).nth(1).locator("td").nth(1).click();
  await page.locator(CELL).waitFor({ timeout: TIMEOUT_MS });
  // The field is fitted to its text after the layout.
  await until("the field to be three lines high or more", () => page.locator(CELL).evaluate((area) =>
    area.scrollHeight - area.clientHeight <= 1
    && area.clientHeight >= 3 * Number.parseFloat(getComputedStyle(area).lineHeight) - 1));
  const caret = (): Promise<number> => page.locator(CELL).evaluate((area) => (area as HTMLTextAreaElement).selectionStart);
  const middle = Math.floor(LONG.length / 2);
  await page.locator(CELL).evaluate((area, at) => (area as HTMLTextAreaElement).setSelectionRange(at, at), middle);

  await page.keyboard.press("ArrowDown");
  assert.equal(await page.locator(CELL).inputValue(), LONG, "ArrowDown on a middle line stays in the cell");
  const below = await caret();
  assert.ok(below > middle, `ArrowDown moves the caret to the next wrapped line: ${middle} then ${below}`);
  await page.keyboard.press("ArrowUp");
  assert.equal(await page.locator(CELL).inputValue(), LONG, "ArrowUp on a middle line stays in the cell");
  const above = await caret();
  assert.ok(above < below && above > 0, `ArrowUp moves the caret to the previous wrapped line: ${below} then ${above}`);
  await page.locator(CELL).evaluate((area) => {
    const field = area as HTMLTextAreaElement;
    field.setSelectionRange(field.value.length, field.value.length);
  });
  await page.keyboard.press("ArrowDown");
  await until("the cell below to open", async () => await page.locator(CELL).inputValue() === "worn");
});
