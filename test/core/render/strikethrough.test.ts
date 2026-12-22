import * as assert from "node:assert/strict";
import { test } from "node:test";

import { renderMyst } from "../../../src/core/render/mystRenderer";
import { findElements, parseHtml, textContent } from "./dom";

/** The struck text of each element and the visible text of the first paragraph. */
async function struck(source: string): Promise<{ del: string[]; text: string }> {
  const { html } = await renderMyst(source);
  const document = parseHtml(html);
  return {
    del: findElements(document, (e) => e.tagName === "del" || e.tagName === "s").map((e) => textContent(e)),
    text: textContent(findElements(document, (e) => e.tagName === "p")[0] ?? document).trim(),
  };
}

/** The same sentence on the cached path (no brace in the source) and on the stock path (a brace in a code span). */
async function bothPaths(sentence: string): Promise<{ del: string[]; text: string }> {
  const plain = await struck(`${sentence}\n`);
  const withBrace = await struck(`${sentence}\n\n\`{\`\n`);
  assert.deepEqual(withBrace, plain, `the two parser paths differ for ${sentence}`);
  return plain;
}

// @tests_req SwRS-MDOKFSTUDIO-GFM-014#S1
// @tests_req SwRS-MDOKFSTUDIO-GFM-014#S3
test("one or two matching tildes strike the text between them, on both parser paths", async () => {
  assert.deepEqual(await bothPaths("This ~~old~~ text"), { del: ["old"], text: "This old text" });
  assert.deepEqual(await bothPaths("This ~old~ text"), { del: ["old"], text: "This old text" });
  assert.deepEqual(await bothPaths("~a~ and ~~b~~"), { del: ["a", "b"], text: "a and b" });
  assert.deepEqual(await bothPaths("**~x~** and ~*y*~"), { del: ["x", "y"], text: "x and y" });
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-014#S2
// @tests_req SwRS-MDOKFSTUDIO-GFM-014#S3
test("three or more tildes and runs of different lengths never strike", async () => {
  for (const sentence of ["This ~~~x~~~ here", "This ~~~~x~~~~ here", "This ~x~~ here", "This ~~x~ here", "This ~~~x~~ here", "A lone ~ tilde and ~~ two"]) {
    const result = await bothPaths(sentence);
    assert.deepEqual(result.del, [], sentence);
    assert.equal(result.text, sentence, sentence);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-014#S2
test("tildes in code, in a code fence and in a ~~~ fence stay literal", async () => {
  const { html } = await renderMyst("`~x~` and `~~x~~`\n\n~~~text\n~x~ ~~y~~\n~~~\n");
  const document = parseHtml(html);
  assert.deepEqual(findElements(document, (e) => e.tagName === "del" || e.tagName === "s"), []);
  assert.ok(textContent(document).includes("~x~ ~~y~~"));
  assert.equal(findElements(document, (e) => e.tagName === "pre").length, 1);
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-014#S1
test("strikethrough works in list items and table cells, and subscript braces are unaffected", async () => {
  const { html } = await renderMyst("- a ~x~ b\n\n| A |\n| - |\n| c ~~y~~ d |\n\nH{sub}`2`O\n");
  const document = parseHtml(html);
  assert.deepEqual(findElements(document, (e) => e.tagName === "del" || e.tagName === "s").map((e) => textContent(e)), ["x", "y"]);
  assert.equal(findElements(document, (e) => e.tagName === "sub").length, 1);
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-014#S3
test("a single tilde glued between two letters or digits stays text, on both parser paths", async () => {
  const rows: Array<[string, { del: string[]; text: string }]> = [
    ["5~10 and 20~30", { del: [], text: "5~10 and 20~30" }],
    ["a~b~c", { del: [], text: "a~b~c" }],
    ["H~2~O", { del: [], text: "H~2~O" }],
    ["5~10 and ~x~", { del: ["x"], text: "5~10 and x" }],
    ["~x~", { del: ["x"], text: "x" }],
    ["~x~y", { del: [], text: "~x~y" }],
    ["a~x~ b", { del: [], text: "a~x~ b" }],
    ["x~y~", { del: [], text: "x~y~" }],
    ["~x~ b", { del: ["x"], text: "x b" }],
    ["This ~x~ text", { del: ["x"], text: "This x text" }],
    ["(~x~)", { del: ["x"], text: "(x)" }],
    ["**~x~**", { del: ["x"], text: "x" }],
    ["~*y*~", { del: ["y"], text: "y" }],
    ["a~~b~~c", { del: ["b"], text: "abc" }],
    ["This ~~~x~~~ here", { del: [], text: "This ~~~x~~~ here" }],
    ["~x~~", { del: [], text: "~x~~" }],
    ["é~ß and 日~本", { del: [], text: "é~ß and 日~本" }],
    ["𝒜~𝒟 and 𝒜~𝒟~𝒞", { del: [], text: "𝒜~𝒟 and 𝒜~𝒟~𝒞" }],
  ];
  for (const [sentence, expected] of rows) assert.deepEqual(await bothPaths(sentence), expected, sentence);
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-014#S3
test("a glued single tilde in a list item and a table cell stays text, a pair beside it strikes", async () => {
  const { html } = await renderMyst("- 5~10 and ~x~\n\n| A |\n| - |\n| 20~30 and ~y~ |\n");
  const document = parseHtml(html);
  assert.deepEqual(findElements(document, (e) => e.tagName === "del" || e.tagName === "s").map((e) => textContent(e)), ["x", "y"]);
  const text = textContent(document);
  assert.ok(text.includes("5~10 and x") && text.includes("20~30 and y"), text);
});
