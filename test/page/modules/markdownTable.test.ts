import * as assert from "node:assert/strict";
import { test } from "node:test";

import { readThreadSource } from "../../../src/core/comments/inFileSource";
import { renderMyst } from "../../../src/core/render/mystRenderer";
import { lineDelta } from "../../shared/lineDelta";
import { createEditActions } from "../../../src/page/modules/editActions";
import { createMarkdownTableTools } from "../../../src/page/modules/markdownTable";

// @tests_req SwRS-MDOKFSTUDIO-TABLE-029#S3
// @tests_req SwRS-MDOKFSTUDIO-TABLE-029#S4
test("pipe tables round-trip escaped cells and CRLF line endings", () => {
  const tools = createMarkdownTableTools();
  const source = "| Name | Detail |\r\n| :--- | ---: |\r\n| Brake | `a\\|b` and x\\|y |\r\n";
  const table = tools.parse(source);
  assert.ok(table);
  assert.deepEqual(table.rows, [
    ["Name", "Detail"], [":---", "---:"], ["Brake", "`a\\|b` and x\\|y"],
  ]);
  assert.equal(tools.serialize(table), source);
});

// @tests_req SwRS-MDOKFSTUDIO-TABLE-010#S3
test("inserting and deleting table rows and columns preserves the remaining cells", () => {
  const tools = createMarkdownTableTools();
  const source = "| A | B |\n| --- | :---: |\n| x | y |\n| p | q |\n";
  const table = tools.parse(source);
  assert.ok(table);
  const insertedRow = tools.insertRowAfter(table, 1);
  assert.equal(insertedRow, 2);
  table.rows[insertedRow + 1][0] = "new";
  const insertedColumn = tools.insertColumnAfter(table, 0);
  table.rows[insertedRow + 1][insertedColumn] = "cell";
  assert.match(tools.serialize(table), /\| new \| cell \| +\|/u);
  tools.deleteRow(table, insertedRow);
  tools.deleteColumn(table, insertedColumn);
  assert.equal(tools.serialize(table), source);
});

// @tests_req SwRS-MDOKFSTUDIO-TABLE-014#S7
// @tests_req SwRS-MDOKFSTUDIO-TABLE-010#S4
test("table tools cannot delete the header, final body row, or final column", () => {
  const tools = createMarkdownTableTools();
  const source = "| A |\n| --- |\n| x |\n";
  const table = tools.parse(source);
  assert.ok(table);
  assert.equal(tools.deleteRow(table, 0), undefined);
  assert.equal(tools.deleteRow(table, 1), undefined);
  assert.equal(tools.deleteColumn(table, 0), undefined);
  assert.equal(tools.serialize(table), source);
  const two = "| A | B |\n| --- | --- |\n| x | y |\n| p | q |\n";
  const twoRows = tools.parse(two);
  assert.ok(twoRows);
  assert.equal(tools.deleteRow(twoRows, 0), undefined, "the header stays even when a row could go");
  assert.equal(tools.serialize(twoRows), two);
});

// @tests_req SwRS-MDOKFSTUDIO-TABLE-001#S9
test("non-table blocks and malformed separator rows cannot be edited as pipe tables", () => {
  const tools = createMarkdownTableTools();
  for (const source of ["", "Ordinary paragraph\n", "| A |\n", "| A |\n| invalid |\n"]) {
    assert.equal(tools.parse(source), undefined, source);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-TABLE-001#S9
test("a delimiter row of one or two dashes, with or without colons, is an editable pipe table", () => {
  const tools = createMarkdownTableTools();
  const cases: Array<[string, string[][]]> = [
    ["| A | B |\n| :-- | --: |\n| a1 | b1 |", [["A", "B"], [":--", "--:"], ["a1", "b1"]]],
    ["| A | B |\n| :- | -: |\n| a1 | b1 |", [["A", "B"], [":-", "-:"], ["a1", "b1"]]],
    ["| A | B |\n| -- | -- |\n| a1 | b1 |", [["A", "B"], ["--", "--"], ["a1", "b1"]]],
    ["|A|B|\n|-|-|\n|a|b|", [["A", "B"], ["-", "-"], ["a", "b"]]],
    ["| A |\n| :-: |\n| a |", [["A"], [":-:"], ["a"]]],
  ];
  for (const [source, rows] of cases) {
    const table = tools.parse(source);
    assert.ok(table, source);
    assert.deepEqual(table.rows, rows, source);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-TABLE-001#S8
test("a cell edit in a short-delimiter table leaves the delimiter row as written, LF and CRLF", () => {
  const tools = createMarkdownTableTools();
  for (const ending of ["\n", "\r\n"]) {
    const source = ["| A | B |", "| :-- | --: |", "| a1 | b1 |", "| a2 | b2 |"].join(ending) + ending;
    const table = tools.parse(source);
    assert.ok(table);
    table.rows[2][0] = "x";
    const output = tools.serialize(table);
    assert.equal(output, source.replace("| a1 | b1 |", "| x  | b1 |"));
    assert.equal(output.split(ending)[1], "| :-- | --: |");
  }
});

// @tests_req SwRS-MDOKFSTUDIO-TABLE-001#S8
test("a new column in a short-delimiter table gets a three-dash cell and keeps the others verbatim", () => {
  const tools = createMarkdownTableTools();
  const source = "| A | B |\n| :-- | --: |\n| a1 | b1 |";
  const table = tools.parse(source);
  assert.ok(table);
  tools.insertColumnAfter(table, 0);
  const delimiter = tools.serialize(table).split("\n")[1];
  assert.equal(delimiter, "| :-- | --- | --: |");
});

// @tests_req SwRS-MDOKFSTUDIO-TABLE-001#S9
test("a heading over a dash line with no pipe is no table, a piped block still needs a valid delimiter", () => {
  const tools = createMarkdownTableTools();
  for (const source of ["Title\n--\n", "Title\n-\n", "| A |\n| invalid |\n", "| A |\n| -x |\n"]) {
    assert.equal(tools.parse(source), undefined, source);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-TABLE-016#S3
test("Column alignment on a short delimiter cell grows it to three dashes and changes only that line", () => {
  const align = (value: string, at: number, arg: string): string => {
    const edit = createEditActions([], createMarkdownTableTools()).byId.get("columnAlign")!.apply({
      value, selectionStart: at, selectionEnd: at, scope: "block", arg,
    })!;
    return value.slice(0, edit.start) + edit.text + value.slice(edit.end);
  };
  const short = "| A | B |\n| :-- | --: |\n| a1 | b1 |";
  assert.equal(align(short, short.indexOf("B"), "left"), "| A | B |\n| :-- | :--- |\n| a1 | b1 |");
  assert.equal(align(short, short.indexOf("A"), "right"), "| A | B |\n| ---: | --: |\n| a1 | b1 |");
});

test("cellSegments returns the text between the delimiting pipes, offsets in the untrimmed line", () => {
  const tools = createMarkdownTableTools();
  assert.deepEqual(tools.cellSegments("| a | b |"), [{ start: 1, end: 4 }, { start: 5, end: 8 }]);
  assert.deepEqual(tools.cellSegments("|a|b|"), [{ start: 1, end: 2 }, { start: 3, end: 4 }]);
  assert.deepEqual(tools.cellSegments("a | b"), [{ start: 0, end: 2 }, { start: 3, end: 5 }]);
  const escaped = "  | a \\| b | `x\\|y` |";
  assert.deepEqual(tools.cellSegments(escaped), [{ start: 3, end: 11 }, { start: 12, end: 20 }]);
  assert.equal(tools.cellSegments(escaped).length, 2);
});

// @tests_req SwRS-MDOKFSTUDIO-TABLE-014#S5
test("inserting a row after the first body row of a padded table adds one padded line", () => {
  const tools = createMarkdownTableTools();
  const source = "| Column A | Column B |\n|----------|----------|\n| first    | second   |";
  const table = tools.parse(source);
  assert.ok(table);
  tools.insertRowAfter(table, 1);
  const delta = lineDelta(source, tools.serialize(table));
  assert.deepEqual(delta, { removed: [], added: ["|          |          |"] });

  // With no preceding body row the new row takes the following body row's padding, else the header's.
  const following = tools.parse("| Column A | Column B |\n|----------|----------|\n|   a      |   b      |");
  assert.ok(following);
  tools.insertRowAfter(following, 0);
  assert.equal(tools.serialize(following).split("\n")[2], "|          |          |");
  assert.equal(tools.serialize(following).split("\n")[3], "|   a      |   b      |");
  following.rows[2]![0] = "n";
  assert.equal(tools.serialize(following).split("\n")[2], "|   n      |          |");
  const headerOnly = tools.parse("|   Col A |   Col B |\n|---------|---------|");
  assert.ok(headerOnly);
  tools.insertRowAfter(headerOnly, 0);
  headerOnly.rows[2]![0] = "n";
  assert.equal(tools.serialize(headerOnly).split("\n")[2], "|   n     |         |");
});

test("a shrinking value in a padded table keeps the original cell width", () => {
  const tools = createMarkdownTableTools();
  const source = "| Column A | Column B |\n|----------|----------|\n| first    | second   |";
  const table = tools.parse(source);
  assert.ok(table);
  table.rows[2][1] = "s";
  const delta = lineDelta(source, tools.serialize(table));
  assert.deepEqual(delta, { removed: ["| first    | second   |"], added: ["| first    | s        |"] });
});

// @tests_req SwRS-MDOKFSTUDIO-TABLE-014#S6
test("deleting the first body row of a compact table removes exactly one line", () => {
  const tools = createMarkdownTableTools();
  const source = "| Step | Owner |\n|---|---|\n| Plan | Ana |\n| Ship | Bo |";
  const table = tools.parse(source);
  assert.ok(table);
  tools.deleteRow(table, 1);
  const delta = lineDelta(source, tools.serialize(table));
  assert.deepEqual(delta, { removed: ["| Plan | Ana |"], added: [] });
});

test("inserting a column re-serializes the table with one more column", () => {
  const tools = createMarkdownTableTools();
  const source = "| Column A | Column B |\n|----------|----------|\n| first    | second   |";
  const table = tools.parse(source);
  assert.ok(table);
  tools.insertColumnAfter(table, 0);
  const reparsed = tools.parse(tools.serialize(table));
  assert.ok(reparsed);
  assert.equal(reparsed.rows[0].length, 3);
  assert.equal(reparsed.rows[2].length, 3);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-036#S3
test("a row inserted into a CRLF table keeps CRLF line endings", () => {
  const tools = createMarkdownTableTools();
  const table = tools.parse("| A | B |\r\n|---|---|\r\n| 1 | 2 |\r\n");
  assert.ok(table);
  tools.insertRowAfter(table, 1);
  const output = tools.serialize(table);
  assert.equal(output, "| A | B |\r\n|---|---|\r\n| 1 | 2 |\r\n|   |   |\r\n");
  assert.equal(output.replace(/\r\n/gu, "").includes("\n"), false);
});

// @tests_req SwRS-MDOKFSTUDIO-TABLE-014#S8
// @tests_req SwRS-MDOKFSTUDIO-TABLE-029#S1
test("rows without outer pipes stay parseable when an edge cell is emptied", () => {
  const tools = createMarkdownTableTools();
  const source = "a | b\n--- | ---\nc | d";
  const first = tools.parse(source);
  assert.ok(first);
  first.rows[2][0] = "";
  const firstOutput = tools.serialize(first);
  const reparsedFirst = tools.parse(firstOutput);
  assert.ok(reparsedFirst);
  assert.deepEqual(reparsedFirst.rows[2], ["", "d"]);
  const firstDelta = lineDelta(source, firstOutput);
  assert.equal(firstDelta.removed.length, 1);
  assert.equal(firstDelta.added.length, 1);

  const last = tools.parse(source);
  assert.ok(last);
  last.rows[2][1] = "";
  const lastOutput = tools.serialize(last);
  const reparsedLast = tools.parse(lastOutput);
  assert.ok(reparsedLast);
  assert.deepEqual(reparsedLast.rows[2], ["c", ""]);
  const lastDelta = lineDelta(source, lastOutput);
  assert.equal(lastDelta.removed.length, 1);
  assert.equal(lastDelta.added.length, 1);
});

test("inserting a row into a table without outer pipes adds one parseable row", () => {
  const tools = createMarkdownTableTools();
  const source = "a | b\n--- | ---\nc | d";
  const table = tools.parse(source);
  assert.ok(table);
  tools.insertRowAfter(table, 1);
  const output = tools.serialize(table);
  assert.deepEqual(lineDelta(source, output), { removed: [], added: ["|  |  |"] });
  const reparsed = tools.parse(output);
  assert.ok(reparsed);
  assert.deepEqual(reparsed.rows[3], ["", ""]);

  table.rows[3][0] = "n";
  const filledOutput = tools.serialize(table);
  const reparsedFilled = tools.parse(filledOutput);
  assert.ok(reparsedFilled);
  assert.deepEqual(reparsedFilled.rows[3], ["n", ""]);
});

test("rows with only one outer pipe stay parseable", () => {
  const tools = createMarkdownTableTools();
  const leading = "| a | b\n| --- | ---\n| c | d";
  const leadingTable = tools.parse(leading);
  assert.ok(leadingTable);
  leadingTable.rows[2][1] = "";
  const leadingReparsed = tools.parse(tools.serialize(leadingTable));
  assert.ok(leadingReparsed);
  assert.deepEqual(leadingReparsed.rows[2], ["c", ""]);

  const trailing = "a | b |\n--- | --- |\nc | d |";
  const trailingTable = tools.parse(trailing);
  assert.ok(trailingTable);
  trailingTable.rows[2][0] = "";
  const trailingReparsed = tools.parse(tools.serialize(trailingTable));
  assert.ok(trailingReparsed);
  assert.deepEqual(trailingReparsed.rows[2], ["", "d"]);

  for (const source of [leading, trailing]) {
    const table = tools.parse(source);
    assert.ok(table);
    tools.insertRowAfter(table, 1);
    assert.notEqual(tools.parse(tools.serialize(table)), undefined, source);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-TABLE-014#S3
test("filling an empty cell keeps the table's padding", () => {
  const tools = createMarkdownTableTools();
  const edited = (source: string, column: number, value: string): string => {
    const model = tools.parse(source)!;
    model.rows[2]![column] = value;
    return tools.serialize(model).split("\n")[2]!;
  };
  const wide = "| A        | B        |\n|----------|----------|\n| first    | second   |";
  assert.equal(edited(wide, 0, "firsts"), "| firsts   | second   |", "a slightly longer value fills the width");
  assert.equal(edited(wide, 0, "a much longer value"), "| a much longer value | second   |", "one trailing space");
  assert.equal(edited(wide, 0, ""), "|          | second   |", "an emptied cell keeps the padding");
  const compact = "| a | b |\n| --- | --- |\n| c | d |";
  assert.equal(edited(compact, 1, "a longer value"), "| c | a longer value |", "single spaces in a compact table");
  assert.equal(edited(compact, 1, ""), "| c |   |", "an emptied cell of a compact table keeps its width");
  const emptied = "| a | b |\n| --- | --- |\n| c |   |";
  assert.equal(edited(emptied, 1, "x"), "| c | x |", "one space on each side of the value");
  const wideEmpty = "| a | b |\n| --- | --- |\n| c |      |";
  assert.equal(edited(wideEmpty, 1, "x"), "| c | x    |", "a filled cell keeps the width of the empty one");
  const padded = "| A        | B        |\n|----------|----------|\n| first    |          |";
  const paddedTable = tools.parse(padded);
  assert.ok(paddedTable);
  paddedTable.rows[2][1] = "x";
  assert.deepEqual(lineDelta(padded, tools.serialize(paddedTable)), {
    removed: ["| first    |          |"],
    added: ["| first    | x        |"],
  });

  const corpusTable = tools.parse("| Column A | Column B |\n|----------|----------|\n| first    | second   |");
  assert.ok(corpusTable);
  tools.insertRowAfter(corpusTable, 1);
  const s1 = tools.serialize(corpusTable);
  const reparsed = tools.parse(s1);
  assert.ok(reparsed);
  reparsed.rows[3][0] = "x";
  assert.deepEqual(lineDelta(s1, tools.serialize(reparsed)), {
    removed: ["|          |          |"],
    added: ["| x        |          |"],
  });

  const compactEmpty = tools.parse("| a | b |\n| --- | --- |\n| c |  |");
  assert.ok(compactEmpty);
  compactEmpty.rows[2][1] = "x";
  assert.deepEqual(lineDelta("| a | b |\n| --- | --- |\n| c |  |", tools.serialize(compactEmpty)), {
    removed: ["| c |  |"],
    added: ["| c | x |"],
  });

  const noSpaces = "|a|b|\n|---|---|\n|c||";
  const noSpacesTable = tools.parse(noSpaces);
  assert.ok(noSpacesTable);
  noSpacesTable.rows[2][1] = "x";
  assert.deepEqual(lineDelta(noSpaces, tools.serialize(noSpacesTable)), {
    removed: ["|c||"],
    added: ["|c|x|"],
  });
});

test("T24: the table inserted by the palette parses back with its header and empty rows", () => {
  const edit = createEditActions().byId.get("table")!.apply({
    value: "", selectionStart: 0, selectionEnd: 0, scope: "block", arg: "3x4",
  })!;
  const tools = createMarkdownTableTools();
  const model = tools.parse(edit.text);
  assert.ok(model);
  assert.deepEqual(model.rows[0], ["Column 1", "Column 2", "Column 3", "Column 4"]);
  assert.equal(model.rows.length, 4, "header, separator and two rows");
  assert.deepEqual(model.rows[2], ["", "", "", ""]);
  // The canonical serializer writes the same text back, so cell edits keep the layout.
  assert.equal(tools.serialize({ rows: model.rows, lineEnding: model.lineEnding, trailingLineEnding: model.trailingLineEnding }), edit.text);
});

// @tests_req SwRS-MDOKFSTUDIO-TABLE-018#S2
test("T25: toHtmlTable writes thead and tbody with escaped text and alignment attributes", () => {
  const tools = createMarkdownTableTools();
  const model = tools.parse("| A & B | <C> |\n| :--- | :---: |\n| 1 \\| 2 | **bold** |")!;
  assert.equal(tools.toHtmlTable(model), [
    "<table>",
    "  <thead>",
    "    <tr>",
    '      <th align="left">A &amp; B</th>',
    '      <th align="center">&lt;C&gt;</th>',
    "    </tr>",
    "  </thead>",
    "  <tbody>",
    "    <tr>",
    '      <td align="left">1 | 2</td>',
    '      <td align="center">**bold**</td>',
    "    </tr>",
    "  </tbody>",
    "</table>",
  ].join("\n"));
});

// @tests_req SwRS-MDOKFSTUDIO-TABLE-018#S4
test("T25: toHtmlTable omits tbody without rows and alignment attributes without colons", () => {
  const tools = createMarkdownTableTools();
  const html = tools.toHtmlTable(tools.parse("| A |\n| --- |")!);
  assert.equal(html, "<table>\n  <thead>\n    <tr>\n      <th>A</th>\n    </tr>\n  </thead>\n</table>");
  assert.equal(html.includes("tbody"), false);
});

// @tests_req SwRS-MDOKFSTUDIO-TABLE-018#S3
test("T25: toHtmlTable keeps a model's unicode and empty cells", () => {
  const tools = createMarkdownTableTools();
  const html = tools.toHtmlTable(tools.parse("| \u00e9t\u00e9 | |\n|---|---:|\n| \u2705 | |")!);
  assert.equal(html.includes("<th>\u00e9t\u00e9</th>"), true);
  assert.equal(html.includes('<th align="right"></th>'), true);
  assert.equal(html.includes("<td>\u2705</td>"), true);
  const aligned = tools.toHtmlTable(tools.parse("| L | C | R |\n| :--- | :---: | ---: |\n| \u00fc |  | z |")!);
  assert.deepEqual(aligned.match(/<td[^\n]*/gu), [
    '<td align="left">\u00fc</td>', '<td align="center"></td>', '<td align="right">z</td>',
  ]);
});

// @tests_req SwRS-MDOKFSTUDIO-TABLE-002#S1
// @tests_req SwRS-MDOKFSTUDIO-TABLE-002#S3
test("moving a body row reorders the source lines and keeps each line as written", () => {
  const tools = createMarkdownTableTools();
  const source = "  | Name  | N |\n  | :---- | ---: |\n  | a     | 1 |\n  |b|2|\n  | c     | 3 |\n";
  const table = tools.parse(source);
  assert.ok(table);
  assert.equal(tools.moveRow(table, 1, 3), 3);
  assert.equal(tools.serialize(table), "  | Name  | N |\n  | :---- | ---: |\n  |b|2|\n  | c     | 3 |\n  | a     | 1 |\n");
  assert.equal(tools.moveRow(table, 3, 1), 1);
  assert.equal(tools.serialize(table), source);
});

// @tests_req SwRS-MDOKFSTUDIO-TABLE-002#S6
// @tests_req SwRS-MDOKFSTUDIO-TABLE-002#S8
test("the table model refuses a move of the header, past the ends or onto the same place", () => {
  const tools = createMarkdownTableTools();
  const source = "| A | B |\r\n| --- | --- |\r\n| x | y |\r\n| p | q |\r\n";
  const table = tools.parse(source);
  assert.ok(table);
  for (const [from, to] of [[0, 1], [1, 0], [2, 3], [1, 1], [1, 2.5], [-1, 1]] as const) {
    assert.equal(tools.moveRow(table, from, to), undefined);
  }
  assert.equal(tools.serialize(table), source);
  assert.equal(tools.moveRow(table, 1, 2), 2);
  assert.equal(tools.serialize(table), "| A | B |\r\n| --- | --- |\r\n| p | q |\r\n| x | y |\r\n");
});

// @tests_req SwRS-MDOKFSTUDIO-TABLE-010#S7
// @tests_req SwRS-MDOKFSTUDIO-TABLE-010#S12
test("a column operation keeps the padding, indentation and outer pipes of every line", () => {
  const tools = createMarkdownTableTools();
  const source = "  | Name   | Qty  |\n  | :----- | ---: |\n  | brake  | 1    |\n  | pedal  | 22   |\n";
  const table = tools.parse(source);
  assert.ok(table);
  const added = tools.insertColumnAfter(table, 0);
  assert.equal(added, 1);
  assert.equal(tools.serialize(table), [
    "  | Name   |        | Qty  |",
    "  | :----- | ------ | ---: |",
    "  | brake  |        | 1    |",
    "  | pedal  |        | 22   |",
    "",
  ].join("\n"));
  table.rows[2]![1] = "x";
  assert.equal(tools.serialize(table).split("\n")[2], "  | brake  | x      | 1    |");
  const left = tools.parse(source)!;
  assert.equal(tools.insertColumnBefore(left, 0), 0);
  assert.equal(tools.serialize(left), [
    "  |        | Name   | Qty  |",
    "  | ------ | :----- | ---: |",
    "  |        | brake  | 1    |",
    "  |        | pedal  | 22   |",
    "",
  ].join("\n"), "Col left on the first column keeps indentation, padding and outer pipes");
  tools.deleteColumn(table, 2);
  assert.deepEqual(tools.serialize(table).split("\n").slice(0, 2), ["  | Name   |        |", "  | :----- | ------ |"]);
  const compact = tools.parse("|A|B|\n|---|---|\n|1|2|");
  assert.ok(compact);
  tools.deleteColumn(compact, 0);
  assert.equal(tools.serialize(compact), "|B|\n|---|\n|2|");
  const bare = tools.parse("a | b | c\n--- | --- | ---\nd | e | f");
  assert.ok(bare);
  tools.deleteColumn(bare, 2);
  assert.equal(tools.serialize(bare), "a | b \n--- | --- \nd | e ");
  tools.insertColumnAfter(bare, 0);
  assert.equal(tools.parse(tools.serialize(bare))?.rows[0]?.length, 3);
});

// @tests_req SwRS-MDOKFSTUDIO-TABLE-029#S5
test("an unescaped pipe inside a code span splits the cell as the preview does", () => {
  const tools = createMarkdownTableTools();
  assert.deepEqual(tools.parse("| a | b |\n| --- | --- |\n| x | `y` |")?.rows[2], ["x", "`y`"]);
  // The renderer reads three cells in the body row and drops the third: the editor reads the same
  // two cells and keeps the rest of the line as the row's tail, instead of disagreeing.
  const split = tools.parse("| a | b |\n| --- | --- |\n| `x|y` | z |");
  assert.deepEqual(split?.rows[2], ["`x", "y`"]);
  assert.deepEqual(split?.sourceTails, ["", "", " z |"]);
  const model = tools.parse("| a | b |\n| --- | --- |\n| `x\\|y` | z |");
  assert.deepEqual(model?.rows[2], ["`x\\|y`", "z"]);
  model!.rows[2]![1] = "`p|q`";
  assert.equal(tools.serialize(model!), "| a | b |\n| --- | --- |\n| `x\\|y` | `p\\|q` |");
  assert.equal(tools.cellSegments("| `a|b` |").length, 2);
});

const TAILED = (tail: string): string =>
  `| Name | Value | Note |\n| --- | --- | --- |\n| alpha | 1 | first |${tail}\n| beta | 2 | second |\n`;

// @tests_req SwRS-MDOKFSTUDIO-TABLE-001#S8
// @tests_req SwRS-MDOKFSTUDIO-TABLE-014#S15
test("a body row with text after its closing pipe is a row of the header's columns with a tail", async () => {
  const tools = createMarkdownTableTools();
  const shown = (await renderMyst("| A | B |\n| --- | --- |\n| a | b | c |\n")).html;
  assert.equal(shown.match(/<td[ >]/gu)?.length, 2, "the preview ignores the extra cell");
  for (const tail of [" ^row-a", " {#row-c}", " <!-- keep -->", " d |"]) {
    for (const ending of ["\n", "\r\n"]) {
      const source = TAILED(tail).replace(/\n/gu, ending);
      const table = tools.parse(source);
      assert.ok(table, tail);
      assert.deepEqual(table.rows[2], ["alpha", "1", "first"]);
      assert.equal(table.sourceTails?.[2], tail, "the tail is kept as written");
      assert.equal(tools.serialize(table), source, "no edit, no change");
    }
  }
  // A header or delimiter row with an extra cell is no table.
  assert.equal(tools.parse("| A | B | c |\n| --- | --- |\n| x | y |\n"), undefined);
  assert.equal(tools.parse("| A | B |\n| --- | --- | ---|\n| x | y |\n"), undefined);
  assert.equal(tools.parse("| A | B |\n| --- | --- |\n| x |\n"), undefined, "a short row is still refused");
});

// @tests_req SwRS-MDOKFSTUDIO-TABLE-014#S2
// @tests_req SwRS-MDOKFSTUDIO-TABLE-014#S4
// @tests_req SwRS-MDOKFSTUDIO-TABLE-014#S9
test("a cell edit of a row with a tail changes only that cell and keeps the tail", () => {
  const tools = createMarkdownTableTools();
  for (const ending of ["\n", "\r\n"]) {
    const source = TAILED(" ^row-a").replace(/\n/gu, ending);
    const table = tools.parse(source)!;
    assert.equal(tools.serialize(table), source, "no edit, the same bytes");
    table.rows[2]![2] = "changed";
    assert.equal(tools.serialize(table), source.replace("| first |", "| changed |"));
  }
});

// @tests_req SwRS-MDOKFSTUDIO-TABLE-002#S4
// @tests_req SwRS-MDOKFSTUDIO-TABLE-002#S6
test("a row move takes the tail along and a new row after a tailed row has no tail", () => {
  const tools = createMarkdownTableTools();
  const table = tools.parse(TAILED(" ^row-a"))!;
  tools.moveRow(table, 1, 2);
  assert.equal(tools.serialize(table),
    "| Name | Value | Note |\n| --- | --- | --- |\n| beta | 2 | second |\n| alpha | 1 | first | ^row-a\n");
  const inserted = tools.parse(TAILED(" ^row-a"))!;
  const at = tools.insertRowAfter(inserted, 1);
  inserted.rows[at + 1]![0] = "new";
  assert.equal(tools.serialize(inserted).split("\n")[3], "| new   |   |       |");
  tools.deleteRow(inserted, 1);
  assert.doesNotMatch(tools.serialize(inserted), /\^row-a/u, "a deleted row takes its tail");
});

// @tests_req SwRS-MDOKFSTUDIO-TABLE-022#S8
// @tests_req SwRS-MDOKFSTUDIO-TABLE-022#S15
test("converting a pipe table whose row has a tail is refused, nothing changes", () => {
  const tools = createMarkdownTableTools();
  const result = tools.convertTable(TAILED(" ^row-a"), "list-table");
  assert.deepEqual(result, {
    ok: false,
    reason: "A row has text after its closing pipe that would be lost. Nothing was changed.",
  });
  assert.equal(tools.convertTable(TAILED(""), "list-table")?.ok, true);
});

/** A pipe table with a review thread on `120` of a cell, and its thread block after the table. */
const THREAD_TABLE = [
  "| Step | Time |",
  "| --- | --- |",
  "| Backend | <!-- COMMENT:t_cell0001:start -->120<!-- COMMENT:t_cell0001:end --> ms |",
  "| Frontend | 80 ms |",
].join("\n");
const THREAD_BLOCK = '\n\n<!-- COMMENT:t_cell0001:thread\n<comment id="c_cell0001" name="Ada" date="2026-12-04T10:00:00.000Z">\nWhy?\n</comment>\n-->\n';

/** The thread of a table text written back before its thread block: anchored, or its reason. */
async function threadAfter(table: string): Promise<string> {
  const { threads } = await readThreadSource(table + THREAD_BLOCK);
  return threads[0]?.reason ?? "anchored";
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S1
test("the markers of a thread on cell text stay with their cell on row and column edits", async () => {
  const tools = createMarkdownTableTools();
  const edited = (edit: (model: NonNullable<ReturnType<typeof tools.parse>>) => unknown): string => {
    const model = tools.parse(THREAD_TABLE)!;
    edit(model);
    return tools.serialize(model);
  };
  const cell = "<!-- COMMENT:t_cell0001:start -->120<!-- COMMENT:t_cell0001:end --> ms";
  for (const [name, text] of [
    ["row insert", edited((model) => tools.insertRowAfter(model, 0))],
    ["column insert", edited((model) => tools.insertColumnAfter(model, 0))],
    ["row move", edited((model) => tools.moveRow(model, 1, 0))],
    ["column move", edited((model) => tools.moveColumn(model, 1, 0))],
  ] as const) {
    assert.ok(text.includes(cell), `${name}: the cell keeps its markers`);
    assert.equal(await threadAfter(text), "anchored", `${name}: the thread keeps its passage`);
  }
  const deleted = edited((model) => tools.deleteRow(model, 1));
  assert.equal(deleted.includes("COMMENT:"), false, "the row delete removes the markers with the cell");
  assert.match(await threadAfter(deleted), /both markers are missing/u, "the thread is listed as orphaned, with its reason");
  const columnDeleted = edited((model) => tools.deleteColumn(model, 1));
  assert.equal(columnDeleted.includes("COMMENT:"), false, "the column delete removes the markers with the cell");
  assert.match(await threadAfter(columnDeleted), /both markers are missing/u, "the column delete orphans the thread, with its reason");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S4
test("toHtmlTable keeps the markers of a review thread as comments in the cell", async () => {
  const tools = createMarkdownTableTools();
  const html = tools.toHtmlTable(tools.parse(THREAD_TABLE)!);
  assert.ok(html.includes("<td><!-- COMMENT:t_cell0001:start -->120<!-- COMMENT:t_cell0001:end --> ms</td>"), html);
  assert.equal(html.includes("&lt;!--"), false, "no marker is escaped into visible text");
  assert.equal(await threadAfter(html), "anchored");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-036#S3
test("a CRLF table with one cell edited, or without a final line break, is written back with its line endings", () => {
  const tools = createMarkdownTableTools();
  const edited = tools.parse("| A | B |\r\n|---|---|\r\n| 1 | 2 |\r\n");
  assert.ok(edited);
  edited.rows[2][1] = "3";
  assert.equal(tools.serialize(edited), "| A | B |\r\n|---|---|\r\n| 1 | 3 |\r\n");
  const open = tools.parse("| A | B |\r\n|---|---|\r\n| 1 | 2 |");
  assert.ok(open);
  assert.equal(tools.serialize(open), "| A | B |\r\n|---|---|\r\n| 1 | 2 |");
  open.rows[2][1] = "3";
  assert.equal(tools.serialize(open), "| A | B |\r\n|---|---|\r\n| 1 | 3 |");
});
