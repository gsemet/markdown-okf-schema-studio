import * as assert from "node:assert/strict";
import { test } from "node:test";

import { createMarkdownTableTools } from "../../../src/page/modules/markdownTable";

const tools = createMarkdownTableTools();

const PIPE = "| Name | Qty |\n| --- | --- |\n| apple | 3 |\n| pear | 4 |";
const LIST = [
  "```{list-table}",
  ":header-rows: 1",
  "",
  "* - Name",
  "  - Qty",
  "* - apple",
  "  - 3",
  "* - pear",
  "  - 4",
  "```",
].join("\n");

function convert(source: string, target: "list-table" | "pipe") {
  const result = tools.convertTable(source, target);
  assert.ok(result, "a table was recognised");
  return result;
}

// @tests_req SwRS-MDOKFSTUDIO-TABLE-022#S1
// @tests_req SwRS-MDOKFSTUDIO-TABLE-022#S19
test("a pipe table becomes a list-table with one header row", () => {
  assert.deepEqual(convert(PIPE, "list-table"), { ok: true, text: LIST });
});

test("a list-table becomes a canonical pipe table", () => {
  assert.deepEqual(convert(LIST, "pipe"), { ok: true, text: PIPE });
});

// @tests_req SwRS-MDOKFSTUDIO-TABLE-022#S23
test("pipe -> list-table -> pipe is lossless for simple tables", () => {
  const sources = [
    PIPE,
    "| A |\n| --- |\n| x |",
    "| A | B |\n| --- | --- |",
    "| A | B |\n| --- | --- |\n|  | y |\n| z |  |",
    "| `a\\|b` | x\\|y |\n| --- | --- |\n| **bold** and [link](https://e.org) | été ✅ |",
    PIPE + "\n",
    PIPE.replace(/\n/gu, "\r\n"),
  ];
  for (const source of sources) {
    const list = convert(source, "list-table");
    assert.equal(list.ok, true, source);
    if (!list.ok) continue;
    assert.match(list.text, /^```\{list-table\}/u);
    const back = convert(list.text, "pipe");
    assert.deepEqual(back, { ok: true, text: source }, source);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-TABLE-022#S20
test("an escaped pipe is a plain pipe in the list item and escaped again in the pipe table", () => {
  const list = convert("| a |\n| --- |\n| x\\|y |", "list-table");
  assert.equal(list.ok && list.text.includes("* - x|y"), true);
});

test("the fence is longer than any backtick run in a cell", () => {
  const list = convert("| a |\n| --- |\n| ```x``` |", "list-table");
  assert.equal(list.ok && list.text.startsWith("````{list-table}"), true);
  assert.equal(list.ok && list.text.endsWith("\n````"), true);
});

// @tests_req SwRS-MDOKFSTUDIO-TABLE-022#S21
test("column alignment colons are dropped going to a list-table", () => {
  const expected = "```{list-table}\n:header-rows: 1\n\n* - A\n  - B\n  - C\n* - 1\n  - 2\n  - 3\n```";
  for (const delimiter of ["| :--- | :---: | ---: |", "| --- | --- | --- |"]) {
    const list = convert(`| A | B | C |\n${delimiter}\n| 1 | 2 | 3 |`, "list-table");
    assert.deepEqual(list, { ok: true, text: expected }, delimiter);
  }
  const cells = ['<th align="left">A</th>', '<th align="center">B</th>', '<th align="right">C</th>', "<th>D</th>"];
  const html = `<table>\n  <thead>\n    <tr>\n      ${cells.join("\n      ")}\n    </tr>\n  </thead>\n</table>`;
  assert.deepEqual(convert(html, "pipe"), { ok: true, text: "| A | B | C | D |\n| :--- | :---: | ---: | --- |" });
});

// @tests_req SwRS-MDOKFSTUDIO-TABLE-022#S22
test("a list-table with several fence styles and options is read", () => {
  for (const [open, close] of [["```", "```"], ["~~~", "~~~"], [":::", ":::"], ["````", "````"]]) {
    const source = [
      `${open}{list-table}`, ":header-rows: 1", ":widths: 30 70", ":align: center", "",
      "- - H1", "  - H2", "- - a", "  - b", close,
    ].join("\n");
    assert.deepEqual(convert(source, "pipe"), { ok: true, text: "| H1 | H2 |\n| --- | --- |\n| a | b |" }, open);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-TABLE-022#S22
test("a list-table without header rows gets an empty header in the pipe table", () => {
  const source = "```{list-table}\n\n* - a\n  - b\n```";
  assert.deepEqual(convert(source, "pipe"), { ok: true, text: "|  |  |\n| --- | --- |\n| a | b |" });
});

// @tests_req SwRS-MDOKFSTUDIO-TABLE-022#S20
test("a list-table cell with a pipe is escaped in the pipe table", () => {
  const source = "```{list-table}\n:header-rows: 1\n\n* - h\n* - a|b\n```";
  assert.deepEqual(convert(source, "pipe"), { ok: true, text: "| h |\n| --- |\n| a\\|b |" });
});

// @tests_req SwRS-MDOKFSTUDIO-TABLE-022#S12
test("a list-table that would lose content is refused with a reason and nothing is produced", () => {
  const cases: [string, RegExp][] = [
    ["```{list-table}\n:header-rows: 1\n\n* - a\n    more\n  - b\n```", /several lines|block/iu],
    ["```{list-table}\n:header-rows: 1\n\n* - a\n\n    para two\n  - b\n```", /several lines|block/iu],
    ["```{list-table}\n:header-rows: 1\n\n* - a\n  - - nested\n    - list\n```", /several lines|block/iu],
    ["```{list-table} A title\n:header-rows: 1\n\n* - a\n  - b\n```", /title/iu],
    ["```{list-table}\n:name: tbl\n:header-rows: 1\n\n* - a\n  - b\n```", /label|name/iu],
    ["```{list-table}\n:header-rows: 2\n\n* - a\n  - b\n* - c\n  - d\n```", /header/iu],
    ["```{list-table}\n:header-rows: 1\n\n* - a\n  - b\n* - c\n```", /same number/iu],
  ];
  for (const [source, reason] of cases) {
    const result = convert(source, "pipe");
    assert.equal(result.ok, false, source);
    if (!result.ok) assert.match(result.reason, reason, source);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-TABLE-022#S16
// @tests_req SwRS-MDOKFSTUDIO-TABLE-022#S17
test("a table already in the target form is refused, text that is no table is not recognised", () => {
  assert.deepEqual(convert(PIPE, "pipe"), { ok: false, reason: "This is already a pipe table." });
  assert.deepEqual(convert(LIST, "list-table"), { ok: false, reason: "This is already a list-table." });
  assert.equal(tools.convertTable("Just a paragraph", "pipe"), undefined);
  assert.equal(tools.convertTable("", "list-table"), undefined);
});

test("detectTable names the table form", () => {
  assert.equal(tools.detectTable(PIPE), "pipe");
  assert.equal(tools.detectTable(LIST), "list-table");
  assert.equal(tools.detectTable("<table>\n<tr><td>a</td></tr>\n</table>"), "html");
  assert.equal(tools.detectTable("text"), undefined);
});

const HTML = [
  "<table>",
  "  <thead>",
  "    <tr>",
  '      <th align="left">Name</th>',
  '      <th align="right">Qty</th>',
  "    </tr>",
  "  </thead>",
  "  <tbody>",
  "    <tr>",
  '      <td align="left">a&amp;b</td>',
  '      <td align="right">&lt;3</td>',
  "    </tr>",
  "  </tbody>",
  "</table>",
].join("\n");

test("a simple HTML table converts to a pipe table keeping alignment, and to a list-table", () => {
  assert.deepEqual(convert(HTML, "pipe"), {
    ok: true,
    text: "| Name | Qty |\n| :--- | ---: |\n| a&b | <3 |",
  });
  assert.deepEqual(convert(HTML, "list-table"), {
    ok: true,
    text: "```{list-table}\n:header-rows: 1\n\n* - Name\n  - Qty\n* - a&b\n  - <3\n```",
  });
});

test("the HTML table written by toHtmlTable converts back to the same pipe table", () => {
  const model = tools.parse("| Name | Qty |\n| :--- | ---: |\n| a&b | x\\|y |")!;
  const back = convert(tools.toHtmlTable(model), "pipe");
  assert.deepEqual(back, { ok: true, text: "| Name | Qty |\n| :--- | ---: |\n| a&b | x\\|y |" });
});

// @tests_req SwRS-MDOKFSTUDIO-TABLE-022#S13
test("an HTML table with spans, markup or no body cells in a row is refused", () => {
  const has = (what: string): string => `This HTML table has ${what}; only a simple table converts. Nothing was changed.`;
  const cases: [string, string][] = [
    ['<table><tr><th colspan="2">A</th></tr><tr><td>1</td><td>2</td></tr></table>', has("cell attributes (spans, classes or styles)")],
    ["<table><tr><th>A</th></tr><tr><td><strong>1</strong></td></tr></table>", has("markup inside a cell")],
    ["<table><tr><th>A</th></tr><tr><td><em>1</em></td></tr></table>", has("markup inside a cell")],
    ["<table><tr><th>A</th><th>B</th></tr><tr><td>1</td></tr></table>",
      "The rows do not all have the same number of cells. Nothing was changed."],
    ['<table class="x"><tr><th>A</th></tr></table>', has("table attributes")],
    ['<table><tr class="x"><th>A</th></tr></table>', has("row attributes")],
    ["<table><tr><th>A</th></tr>loose<tr><td>1</td></tr></table>", has("text outside its cells")],
    ["<table><caption>Title</caption><tr><th>A</th></tr></table>", has("a <caption> element")],
  ];
  for (const [source, reason] of cases) {
    for (const target of ["pipe", "list-table"] as const) {
      assert.deepEqual(convert(source, target), { ok: false, reason }, source);
    }
  }
});

// @tests_req SwRS-MDOKFSTUDIO-TABLE-022#S24
test("a table in another style comes back from the round trip as the canonical table", () => {
  const styled = [
    ["| Name  | Qty |\n| ----- | --- |\n| apple | 3   |", "| Name | Qty |\n| --- | --- |\n| apple | 3 |"],
    ["  | Name | Qty |\n  | --- | --- |\n  | apple | 3 |", "| Name | Qty |\n| --- | --- |\n| apple | 3 |"],
    ["| Name | Qty |\n| :--- | ---: |\n| apple | 3 |", "| Name | Qty |\n| --- | --- |\n| apple | 3 |"],
    ["| Name | Qty |\n| :---: | ------ |\n| apple | 3 |", "| Name | Qty |\n| --- | --- |\n| apple | 3 |"],
  ];
  for (const [source, canonical] of styled) {
    const list = convert(source, "list-table");
    assert.equal(list.ok, true, source);
    if (!list.ok) continue;
    assert.deepEqual(convert(list.text, "pipe"), { ok: true, text: canonical }, source);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-TABLE-029#S2
test("a closing pipe after an odd number of backslashes belongs to the last cell", () => {
  const head = "| A | B |\n| --- | --- |\n";
  const odd = tools.parse(head + "| a | b\\|")!;
  assert.deepEqual(odd.rows[2], ["a", "b\\|"]);
  const even = tools.parse(head + "| a | b\\\\|")!;
  assert.deepEqual(even.rows[2], ["a", "b\\\\"]);
});
