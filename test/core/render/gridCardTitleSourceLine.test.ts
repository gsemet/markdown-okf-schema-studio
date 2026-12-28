/**
 * Source line of a `{grid-item-card}` title that looks like an ordered list item. The title is
 * parsed on its own, so its blocks must still carry the document line of the directive line, since
 * a click on the title opens the block editor on exactly the line the page reports.
 */

import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { test } from "node:test";

import { renderMyst } from "../../../src/core/render/mystRenderer";
import { attribute, findElements, hasClass, type HtmlElement, parseHtml, textContent } from "./dom";

const FIXTURE = path.resolve(__dirname, "../../../../test/visual/fixtures/73-grid-card-editing.md");

/**
 * The title must stay mapped to its directive line: a title click then opens the editor inside the
 * card (SwRS-MDOKFSTUDIO-EDIT-041). An unmapped title falls through to the card div, and the editor
 * opens after the card, outside it.
 */
async function titleMappings(source: string, text: string) {
  const html = (await renderMyst(source)).html;
  const title = findElements(parseHtml(html), (element) => hasClass(element, "myst-grid-card-title"))
    .find((element) => textContent(element).includes(text));
  assert.ok(title, "the card title part is rendered");
  const nodes = [title, ...findElements(title, () => true)];
  const attr = (name: string) => nodes
    .filter((element) => attribute(element, name) !== undefined)
    .map((element) => [element.tagName, Number(attribute(element, name))] as const);
  return { lines: attr("data-line"), endLines: attr("data-end-line") };
}

function assertTitleMapped(
  mapping: Awaited<ReturnType<typeof titleMappings>>,
  titleLine: number,
): void {
  const got = JSON.stringify(mapping);
  assert.ok(mapping.lines.length > 0, `the title carries a data-line the editor can open; got ${got}`);
  assert.deepEqual(
    mapping.lines.filter(([, line]) => line !== titleLine),
    [],
    `every mapped line inside the title must be ${titleLine} (the directive line); got ${got}`,
  );
  assert.deepEqual(
    mapping.endLines.filter(([, line]) => line !== titleLine),
    [],
    `the title must not span the whole card (end line absent or ${titleLine}); got ${got}`,
  );
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-043#S1
test("a numbered grid card title maps to its directive line, never to line 1", async () => {
  const source = fs.readFileSync(FIXTURE, "utf8");
  const titleLine = source.split("\n").findIndex((line) => line.includes("2. Status projection")) + 1;
  assert.equal(titleLine, 8);
  assertTitleMapped(await titleMappings(source, "Status projection"), titleLine);
});

test("a numbered standalone card title maps to its directive line", async () => {
  const source = ["# Doc", "", ":::{card} 3. Standalone", "Body text.", ":::", ""].join("\n");
  const titleLine = source.split("\n").findIndex((line) => line.includes("3. Standalone")) + 1;
  assert.equal(titleLine, 3);
  assertTitleMapped(await titleMappings(source, "Standalone"), titleLine);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-043#S1
test("a numbered card title is literal inline text: the leading number stays and no list is built", async () => {
  const source = fs.readFileSync(FIXTURE, "utf8");
  const html = (await renderMyst(source)).html;
  const title = findElements(parseHtml(html), (element) => hasClass(element, "myst-grid-card-title"))
    .find((element) => textContent(element).includes("Status projection"));
  assert.ok(title, "the card title part is rendered");
  assert.equal(textContent(title).trim(), "2. Status projection");
  assert.deepEqual(
    findElements(title, (element) => element.tagName === "ol" || element.tagName === "li"),
    [],
    "the title holds no list element",
  );
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-043#S1
test("a plain grid card title maps to its directive line too", async () => {
  const source = ["# Doc", "", "::::{grid} 2", ":::{grid-item-card} Plain *title*", "Body.", ":::", "::::", ""].join("\n");
  assertTitleMapped(await titleMappings(source, "Plain"), 4);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-043#S3
// CR 217: the owner changed the rule. A linked title is now mapped like a plain one, so in edit mode
// a plain click on it opens its directive line (Cmd/Ctrl+click still follows the link).
test("a card title with a link option maps to its directive line like a plain title", async () => {
  const source = ["# Doc", "", ":::{card} 3. Linked", ":link: https://example.com", "Body text.", ":::", ""].join("\n");
  assertTitleMapped(await titleMappings(source, "Linked"), 3);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-043#S3
test("a linked grid card title maps to its directive line and keeps its link", async () => {
  const source = fs.readFileSync(path.resolve(__dirname, "../../../../test/visual/fixtures/46-grid-cards.md"), "utf8");
  const titleLine = source.split("\n").findIndex((line) => line.includes("{grid-item-card} Linked card")) + 1;
  assert.equal(titleLine, 14);
  assertTitleMapped(await titleMappings(source, "Linked card"), titleLine);
  const html = (await renderMyst(source)).html;
  const title = findElements(parseHtml(html), (element) => hasClass(element, "myst-grid-card-title"))
    .find((element) => textContent(element).includes("Linked card"));
  const link = title && findElements(title, (element) => element.tagName === "a")[0];
  assert.ok(link && hasClass(link, "myst-grid-card-link"), "the title still holds the card link");
  assert.equal(attribute(link, "href"), "targets/alpha.md");
});

// @tests_req SwRS-MDOKFSTUDIO-MYST-024#S1
test("a standalone card header option maps to its own option line and keeps its leading number", async () => {
  const source = ["# Doc", "", ":::{card} Title", ":header: 4. Header text", "Body text.", ":::", ""].join("\n");
  const html = (await renderMyst(source)).html;
  const header = findElements(parseHtml(html), (element) => hasClass(element, "myst-grid-card-header"))[0];
  assert.ok(header, "the header part is rendered");
  assert.equal(textContent(header).trim(), "4. Header text");
  const nodes = [header, ...findElements(header, () => true)];
  const mapped = nodes
    .filter((element) => attribute(element, "data-line") !== undefined)
    .map((element) => [element.tagName, Number(attribute(element, "data-line")), Number(attribute(element, "data-end-line"))]);
  assert.ok(mapped.length > 0, "the header carries a data-line");
  assert.deepEqual(mapped.filter(([, line, end]) => line !== 4 || end !== 4), [], `only line 4; got ${JSON.stringify(mapped)}`);
  assert.deepEqual(findElements(header, (element) => element.tagName === "ol" || element.tagName === "li"), []);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-043#S2
test("header and footer options that are not the first option line map to their own lines", async () => {
  const source = [
    "# Doc", "", ":::{card} Title", ":class-card: x", ":header: 4. H", ":footer: 5. F", "Body text.", ":::", "",
  ].join("\n");
  const html = (await renderMyst(source)).html;
  const tree = parseHtml(html);
  for (const [kind, text, line] of [["header", "4. H", 5], ["footer", "5. F", 6]] as const) {
    const part = findElements(tree, (element) => hasClass(element, `myst-grid-card-${kind}`))[0];
    assert.ok(part, `the ${kind} part is rendered`);
    assert.equal(textContent(part).trim(), text);
    const mapped = [part, ...findElements(part, () => true)]
      .filter((element) => attribute(element, "data-line") !== undefined)
      .map((element) => [Number(attribute(element, "data-line")), Number(attribute(element, "data-end-line"))]);
    assert.ok(mapped.length > 0, `the ${kind} carries a data-line`);
    assert.deepEqual(mapped.filter(([start, end]) => start !== line || end !== line), [], `${kind}: only line ${line}`);
  }
});

/** The parts of a rendered element (itself and its descendants) that carry `data-single-line`. */
function singleLineParts(element: HtmlElement | undefined): string[] {
  assert.ok(element, "the part is rendered");
  // findElements visits the element itself too.
  return findElements(element, (node) => attribute(node, "data-single-line") !== undefined)
    .map((node) => `${node.tagName}:${attribute(node, "data-line")}-${attribute(node, "data-end-line")}`);
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-043#S2
// @tests_req SwRS-MDOKFSTUDIO-EDIT-043#S4
test("the header, footer and unlinked title lines are marked single-line; the body is not", async () => {
  const source = [
    "# Doc", "", "One line paragraph.", "", ":::{card} Title", ":header: H", ":footer: F", "Body text.", ":::", "",
    "::::{grid} 2", ":::{grid-item-card} Grid title", "Grid body.", ":::", "::::", "",
  ].join("\n");
  const tree = parseHtml((await renderMyst(source)).html);
  const part = (kind: string, text: string) => findElements(tree, (element) => hasClass(element, `myst-grid-card-${kind}`))
    .find((element) => textContent(element).includes(text));
  assert.deepEqual(singleLineParts(part("header", "H")), ["div:6-6"]);
  assert.deepEqual(singleLineParts(part("footer", "F")), ["div:7-7"]);
  assert.deepEqual(singleLineParts(part("title", "Title")), ["div:5-5"]);
  assert.deepEqual(singleLineParts(part("title", "Grid title")), ["div:12-12"]);
  for (const text of ["Body text.", "Grid body."]) {
    assert.deepEqual(singleLineParts(part("body", text)), [], `the body "${text}" is no single-line part`);
  }
  const outside = findElements(tree, (element) => element.tagName === "p" || element.tagName === "h1")
    .filter((element) => attribute(element, "data-single-line") !== undefined);
  assert.deepEqual(outside, [], "a one-line paragraph or heading is no single-line part");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-043#S4
// @tests_req SwRS-MDOKFSTUDIO-EDIT-044#S2
test("a linked card title is marked single-line like any card title", async () => {
  const source = ["# Doc", "", ":::{card} Linked", ":link: https://example.com", "Body text.", ":::", ""].join("\n");
  const tree = parseHtml((await renderMyst(source)).html);
  const title = findElements(tree, (element) => hasClass(element, "myst-grid-card-title"))[0];
  assert.deepEqual(singleLineParts(title), ["div:3-3"]);
});

// A grid or card written inside a quote maps its parts to their own source lines.
function partLine(root: HtmlElement, className: string): number {
  const part = findElements(root, (element) => hasClass(element, className))[0];
  assert.ok(part, `the ${className} part is rendered`);
  const mapped = [part, ...findElements(part, () => true)].find((element) => attribute(element, "data-line") !== undefined);
  assert.ok(mapped, `the ${className} part carries a data-line`);
  return Number(attribute(mapped, "data-line"));
}

async function cardMapping(source: string, cardClass: string) {
  const root = parseHtml((await renderMyst(source)).html);
  const card = findElements(root, (element) => hasClass(element, cardClass))[0];
  assert.ok(card, `a ${cardClass} is rendered`);
  return {
    card: Number(attribute(card, "data-line")),
    title: partLine(card, `${cardClass}-title`),
    body: partLine(card, `${cardClass}-body`),
  };
}

const CONTAINED_CARD_CASES: Array<{ name: string; source: string; cardClass: string; card: number; body: number }> = [
  {
    name: "a quoted grid whose body starts with a blank quoted line",
    source: "# H\n\n> ::::{grid} 2\n>\n> :::{grid-item-card} A\n> Body.\n> :::\n> ::::\n",
    cardClass: "myst-grid-card", card: 5, body: 6,
  },
  {
    name: "a doubly quoted grid whose body starts with a blank quoted line",
    source: "# H\n\n> > ::::{grid} 2\n> >\n> > :::{grid-item-card} A\n> > Body.\n> > :::\n> > ::::\n",
    cardClass: "myst-grid-card", card: 5, body: 6,
  },
  {
    name: "a quoted grid with the cards on the next line",
    source: "# H\n\n> ::::{grid} 2\n> :::{grid-item-card} A\n> Body.\n> :::\n> ::::\n",
    cardClass: "myst-grid-card", card: 4, body: 5,
  },
  {
    name: "a quoted grid with a gutter option and a blank line",
    source: "# H\n\n> ::::{grid} 2\n> :gutter: 2\n>\n> :::{grid-item-card} A\n> Body.\n> :::\n> ::::\n",
    cardClass: "myst-grid-card", card: 6, body: 7,
  },
  {
    name: "an unquoted grid whose body starts with a blank line",
    source: "# H\n\n::::{grid} 2\n\n:::{grid-item-card} A\nBody.\n:::\n::::\n",
    cardClass: "myst-grid-card", card: 5, body: 6,
  },
  {
    name: "a quoted standalone card",
    source: "# H\n\n> :::{card} A\n> Body.\n> :::\n",
    cardClass: "myst-grid-card", card: 3, body: 4,
  },
  {
    name: "a quoted standalone card with a backtick fence and a blank first body line",
    source: "# H\n\n> ```{card} A\n>\n> Body.\n> ```\n",
    cardClass: "myst-grid-card", card: 3, body: 5,
  },
  {
    name: "an unquoted standalone card with a backtick fence and a blank first body line",
    source: "# H\n\n```{card} A\n\nBody.\n```\n",
    cardClass: "myst-grid-card", card: 3, body: 5,
  },
  {
    name: "a doubly quoted standalone card",
    source: "# H\n\n> > :::{card} A\n> > Body.\n> > :::\n",
    cardClass: "myst-grid-card", card: 3, body: 4,
  },
  {
    name: "a quoted card with an option line",
    source: "# H\n\n> :::{card} A\n> :class-card: x\n> Body.\n> :::\n",
    cardClass: "myst-grid-card", card: 3, body: 5,
  },
  {
    name: "a quoted card with the header and footer markers",
    source: "# H\n\n> :::{card} A\n> Head\n> ^^^\n> Body.\n> +++\n> Foot\n> :::\n",
    cardClass: "myst-grid-card", card: 3, body: 6,
  },
  {
    name: "a quoted card whose body has a lazy continuation line",
    source: "# H\n\n> :::{card} A\n> Body\nlazy.\n> More.\n> :::\n",
    cardClass: "myst-grid-card", card: 3, body: 4,
  },
  {
    name: "a bullet grid whose body starts with a blank line",
    source: "# H\n\n- ::::{grid} 2\n\n  :::{grid-item-card} A\n  Body.\n  :::\n  ::::\n",
    cardClass: "myst-grid-card", card: 5, body: 6,
  },
  {
    name: "a star bullet grid whose body starts with a blank line",
    source: "# H\n\n* ::::{grid} 2\n\n  :::{grid-item-card} A\n  Body.\n  :::\n  ::::\n",
    cardClass: "myst-grid-card", card: 5, body: 6,
  },
  {
    name: "an ordered grid whose body starts with a blank line",
    source: "# H\n\n1. ::::{grid} 2\n\n   :::{grid-item-card} A\n   Body.\n   :::\n   ::::\n",
    cardClass: "myst-grid-card", card: 5, body: 6,
  },
  {
    name: "a two-digit ordered grid whose body starts with a blank line",
    source: "# H\n\n10. ::::{grid} 2\n\n    :::{grid-item-card} A\n    Body.\n    :::\n    ::::\n",
    cardClass: "myst-grid-card", card: 5, body: 6,
  },
  {
    name: "a nested bullet grid whose body starts with a blank line",
    source: "# H\n\n- item\n  - ::::{grid} 2\n\n    :::{grid-item-card} A\n    Body.\n    :::\n    ::::\n",
    cardClass: "myst-grid-card", card: 6, body: 7,
  },
  {
    name: "a list item inside a quote whose grid body starts with a blank line",
    source: "# H\n\n> - ::::{grid} 2\n>\n>   :::{grid-item-card} A\n>   Body.\n>   :::\n>   ::::\n",
    cardClass: "myst-grid-card", card: 5, body: 6,
  },
  {
    name: "a quote inside a list item whose grid body starts with a blank line",
    source: "# H\n\n- > ::::{grid} 2\n  >\n  > :::{grid-item-card} A\n  > Body.\n  > :::\n  > ::::\n",
    cardClass: "myst-grid-card", card: 5, body: 6,
  },
  {
    name: "a standalone card in a list item with a blank first body line",
    source: "# H\n\n- :::{card} A\n\n  Body.\n  :::\n",
    cardClass: "myst-grid-card", card: 3, body: 5,
  },
  {
    name: "a bullet grid with the cards on the next line",
    source: "# H\n\n- ::::{grid} 2\n  :::{grid-item-card} A\n  Body.\n  :::\n  ::::\n",
    cardClass: "myst-grid-card", card: 4, body: 5,
  },
  {
    name: "an ordered grid with the cards on the next line",
    source: "# H\n\n1. ::::{grid} 2\n   :::{grid-item-card} A\n   Body.\n   :::\n   ::::\n",
    cardClass: "myst-grid-card", card: 4, body: 5,
  },
  {
    name: "a bullet grid with a gutter option and a blank line",
    source: "# H\n\n- ::::{grid} 2\n  :gutter: 2\n\n  :::{grid-item-card} A\n  Body.\n  :::\n  ::::\n",
    cardClass: "myst-grid-card", card: 6, body: 7,
  },
  {
    name: "a grid opened on its own indented line in a list item",
    source: "# H\n\n- text\n\n  ::::{grid} 2\n\n  :::{grid-item-card} A\n  Body.\n  :::\n  ::::\n",
    cardClass: "myst-grid-card", card: 7, body: 8,
  },
  {
    name: "a dash-tab grid with cards indented 4 spaces",
    source: "# H\n\n-\t::::{grid} 2\n\n    :::{grid-item-card} A\n    Body.\n    :::\n    ::::\n",
    cardClass: "myst-grid-card", card: 5, body: 6,
  },
  {
    name: "a dash-tab grid with cards indented by a tab",
    source: "# H\n\n-\t::::{grid} 2\n\n\t:::{grid-item-card} A\n\tBody.\n\t:::\n\t::::\n",
    cardClass: "myst-grid-card", card: 5, body: 6,
  },
  {
    name: "a star-tab grid with cards indented 4 spaces",
    source: "# H\n\n*\t::::{grid} 2\n\n    :::{grid-item-card} A\n    Body.\n    :::\n    ::::\n",
    cardClass: "myst-grid-card", card: 5, body: 6,
  },
  {
    name: "an ordered-tab grid with cards indented 4 spaces",
    source: "# H\n\n1.\t::::{grid} 2\n\n    :::{grid-item-card} A\n    Body.\n    :::\n    ::::\n",
    cardClass: "myst-grid-card", card: 5, body: 6,
  },
  {
    name: "an ordered-tab grid with cards indented by a tab",
    source: "# H\n\n1.\t::::{grid} 2\n\n\t:::{grid-item-card} A\n\tBody.\n\t:::\n\t::::\n",
    cardClass: "myst-grid-card", card: 5, body: 6,
  },
  {
    name: "a nested dash-tab grid with cards indented 4 spaces",
    source: "# H\n\n- item\n  -\t::::{grid} 2\n\n    :::{grid-item-card} A\n    Body.\n    :::\n    ::::\n",
    cardClass: "myst-grid-card", card: 6, body: 7,
  },
  {
    name: "a nested dash-tab grid with cards indented by a tab",
    source: "# H\n\n- item\n  -\t::::{grid} 2\n\n\t:::{grid-item-card} A\n\tBody.\n\t:::\n\t::::\n",
    cardClass: "myst-grid-card", card: 6, body: 7,
  },
  {
    name: "a dash-tab grid with cards indented 2 spaces then a tab",
    source: "# H\n\n-\t::::{grid} 2\n\n  \t:::{grid-item-card} A\n  \tBody.\n  \t:::\n  \t::::\n",
    cardClass: "myst-grid-card", card: 5, body: 6,
  },
  {
    name: "a dash-tab list item inside a quote",
    source: "# H\n\n> -\t::::{grid} 2\n>\n>   :::{grid-item-card} A\n>   Body.\n>   :::\n>   ::::\n",
    cardClass: "myst-grid-card", card: 5, body: 6,
  },
  {
    name: "a dash-space grid with cards indented by a tab",
    source: "# H\n\n- ::::{grid} 2\n\n\t:::{grid-item-card} A\n\tBody.\n\t:::\n\t::::\n",
    cardClass: "myst-grid-card", card: 5, body: 6,
  },
  {
    name: "a dash-tab grid with the cards on the next line",
    source: "# H\n\n-\t::::{grid} 2\n    :::{grid-item-card} A\n    Body.\n    :::\n    ::::\n",
    cardClass: "myst-grid-card", card: 4, body: 5,
  },
  {
    name: "a dash-tab grid with a gutter option and a blank line",
    source: "# H\n\n-\t::::{grid} 2\n    :gutter: 2\n\n    :::{grid-item-card} A\n    Body.\n    :::\n    ::::\n",
    cardClass: "myst-grid-card", card: 6, body: 7,
  },
  {
    name: "a dash-space-tab grid with cards indented 4 spaces",
    source: "# H\n\n- \t::::{grid} 2\n\n    :::{grid-item-card} A\n    Body.\n    :::\n    ::::\n",
    cardClass: "myst-grid-card", card: 5, body: 6,
  },
  {
    name: "a dash-tab standalone card with a blank first body line",
    source: "# H\n\n-\t:::{card} A\n\n    Body.\n    :::\n",
    cardClass: "myst-grid-card", card: 3, body: 5,
  },
];

// @tests_req SwRS-MDOKFSTUDIO-EDIT-043#S5
// @tests_req SwRS-MDOKFSTUDIO-EDIT-043#S6
for (const row of CONTAINED_CARD_CASES) {
  test(`${row.name} maps its card, title and body to their own lines`, async () => {
    const got = await cardMapping(row.source, row.cardClass);
    assert.deepEqual(got, { card: row.card, title: row.card, body: row.body });
  });
}

test("a tab panel of a tab set written in a list item maps to its directive line", async () => {
  const source = "# H\n\n- ::::{tab-set}\n\n  :::{tab-item} A\n  Body.\n  :::\n  ::::\n";
  const root = parseHtml((await renderMyst(source)).html);
  const panel = findElements(root, (element) => hasClass(element, "myst-tab-panel"))[0];
  assert.ok(panel, "a tab panel is rendered");
  assert.equal(Number(attribute(panel, "data-line")), 5);
});

test("a tab panel of a tab set behind a tab list marker maps to its directive line", async () => {
  const source = "# H\n\n-\t::::{tab-set}\n\n    :::{tab-item} A\n    Body.\n    :::\n    ::::\n";
  const root = parseHtml((await renderMyst(source)).html);
  const panel = findElements(root, (element) => hasClass(element, "myst-tab-panel"))[0];
  assert.ok(panel, "a tab panel is rendered");
  assert.equal(Number(attribute(panel, "data-line")), 5);
});
