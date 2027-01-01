import * as assert from "node:assert/strict";
import { test } from "node:test";

import { renderMyst } from "../../../src/core/render/mystRenderer";

const plain = async (source: string): Promise<string> =>
  (await renderMyst(source)).html.replace(/ data-[a-z-]+="[^"]*"/gu, "");

const AFTER = ["one", "two", "# Four", "five", "six"];
const after = (blocks: number): string => AFTER.slice(0, blocks).map((block) => `\n\n${block}`).join("");

// @tests_req SwRS-MDOKFSTUDIO-GFM-019#S1
// @tests_req SwRS-MDOKFSTUDIO-MYST-010#S2
test("a label in a footnote never hides the footnote", async () => {
  for (const note of ["[^1]: a note\n    (x)=", "[^1]: a note\n\n    (x)="]) {
    for (let blocks = 0; blocks <= 4; blocks += 1) {
      const source = `x[^1]\n\n${note}${after(blocks)}\n`;
      const html = await plain(source);
      assert.match(html, /class="footnotes">[\s\S]*a note/u, source);
    }
  }
});

// Each block that can hold a label, with the tag that closes it in the HTML.
const HOLDERS: ReadonlyArray<readonly [string, string]> = [
  ["- a\n\n  (x)=", "</li>"],
  ["> a\n>\n> (x)=", "</blockquote>"],
  [":::{note}\na\n\n(x)=\n:::", "</aside>"],
  ["x[^1]\n\n[^1]: a note\n\n    (x)=", "</li>"],
];

// @tests_req SwRS-MDOKFSTUDIO-MYST-010#S2
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-002#S1
test("a label nested in a block, with no block of its parent after it, stays inside that block", async () => {
  for (const [holder, closing] of HOLDERS) {
    for (let blocks = 0; blocks <= 5; blocks += 1) {
      const source = `${holder}${after(blocks)}\n`;
      const html = await plain(source);
      assert.equal(html.split('id="x"').length - 1, 1, source);
      // The anchor comes before the end of its own block, and no paragraph or heading after it has the id.
      const rest = html.slice(html.indexOf('id="x"'));
      const end = rest.indexOf(closing);
      assert.ok(end >= 0 && !/one|two|Four|five|six/u.test(rest.slice(0, end)), source);
    }
  }
});

// @tests_req SwRS-MDOKFSTUDIO-MYST-010#S1
test("a label nested in a block names the next block of that block", async () => {
  assert.match(await plain("- a\n\n  (x)=\n\n  # In\n\n# Out\n"), /<h1[^>]*id="x"[^>]*>(?:(?!<\/h1>)[\s\S])*In/u);
});
