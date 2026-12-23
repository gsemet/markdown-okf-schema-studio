/**
 * `htmlTagLines` reads the tags of a large HTML block once. It is checked here against the plain
 * algorithm, kept as the reference: the line of each tag counted from the start of its block, and the
 * opening tag of a closing one searched through every open tag.
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import { htmlTagLines, type Lines } from "../../../src/core/render/mystBoxLines";
import type { MystNode } from "../../../src/core/render/mystNode";

const HTML_TAG = /<!--[\s\S]*?(?:-->|$)|<(\/?)([a-z][\w:-]*)(?:[\s/](?:"[^"]*"|'[^']*'|[^'">])*?)?(\/?)>/giu;
const VOID_ELEMENTS = new Set([
  "area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr",
]);

function referenceTagLines(values: ReadonlyArray<readonly [string, number]>): Lines[] {
  const open: { name: string; line: number }[] = [];
  const pairs: Lines[] = [];
  for (const [value, first] of values) {
    for (const found of value.matchAll(HTML_TAG)) {
      const [, slash, written, selfClosed] = found;
      const name = written?.toLowerCase();
      if (name === undefined || selfClosed || VOID_ELEMENTS.has(name)) continue;
      const line = first + value.slice(0, found.index).split("\n").length - 1;
      if (slash !== "/") {
        open.push({ name, line });
        continue;
      }
      const at = open.map((other) => other.name).lastIndexOf(name);
      if (at === -1) continue;
      const [opening] = open.splice(at) as [{ name: string; line: number }];
      if (line > opening.line) pairs.push({ start: opening.line, end: line });
    }
  }
  return pairs;
}

/** Pieces of HTML joined in a fixed pseudo-random order. */
function pieces(seed: number, count: number): string {
  const choices = [
    "<a>", "</a>", "<b x=\">\">", "</b>", "<C>", "</c>", "<br>", "<i/>", "<!-- <a>\n -->", "text", "\n", "\n\n", "< a>", "</d>",
    "<a x=\"1\">", "<a ", "<b y=\"", "\"", "'", ">", "/", " x='>'", "</a >", "<div/>", "<div />", "</div>", "<x:y>", "</x:y>",
    "<!-->", "-->",
  ];
  let state = seed;
  let value = "";
  for (let index = 0; index < count; index += 1) {
    state = (state * 48_271) % 2_147_483_647;
    value += choices[state % choices.length];
  }
  // An unclosed comment takes the rest of its block: one block in five ends with one.
  return seed % 5 === 0 ? `${value}<!-- <a>\n</a>` : value;
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-005#S3
test("the tag lines of the HTML blocks are those of the plain algorithm", () => {
  let found = 0;
  for (let seed = 1; seed <= 500; seed += 1) {
    const values = [[pieces(seed, 40), 1], [pieces(seed * 7, 40), 100]] as const;
    const root: MystNode = {
      type: "root",
      children: values.map(([value, line]) => ({ type: "html", value, position: { start: { line } } })),
    };
    const expected = referenceTagLines(values);
    assert.deepStrictEqual(htmlTagLines(root), expected, JSON.stringify(values));
    found += expected.length;
  }
  assert.ok(found > 500, `${found} pairs checked`);
});
