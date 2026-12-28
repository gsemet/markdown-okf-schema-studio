import * as assert from "node:assert/strict";
import { test } from "node:test";

import { renderMyst } from "../../../src/core/render/mystRenderer";
import { attribute, findElements, parseHtml, textContent } from "./dom";

async function cells(table: string) {
  const { html } = await renderMyst(`<table>\n${table}\n</table>\n`);
  return { html, cells: findElements(parseHtml(html), (element) => element.tagName === "td") };
}

// @tests_req SwRS-MDOKFSTUDIO-GFM-017#S2
test("a raw table keeps a span of 999 and applies no span of 1000 or 0", async () => {
  const rendered = await cells('<tr><td colspan="999">wide</td><td colspan="1000">too wide</td><td rowspan="0">none</td></tr>');

  assert.deepEqual(
    rendered.cells.map((cell) => [textContent(cell), attribute(cell, "colspan"), attribute(cell, "rowspan")]),
    [["wide", "999", undefined], ["too wide", undefined, undefined], ["none", undefined, undefined]],
  );
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-017#S6
test("a raw table cell unwraps an unknown tag, keeps its text and drops a comment", async () => {
  const rendered = await cells("<tr><td><gauge>seven <b>full</b></gauge><!-- reviewed -->bins</td></tr>");

  assert.equal(rendered.cells.length, 1);
  assert.equal(textContent(rendered.cells[0]!), "seven fullbins");
  assert.equal(findElements(rendered.cells[0]!, (element) => element.tagName === "gauge").length, 0);
  assert.doesNotMatch(rendered.html, /gauge|reviewed/u);
});
