/**
 * Fences left open in the middle of a document: the pass reads the lines after an opening line in
 * pieces, in a loop, and gives the same page as one reading per open fence.
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import { loadEngine, MYST_PARSE_OPTIONS } from "../../../src/core/render/mystEngine";
import { renderMyst } from "../../../src/core/render/mystRenderer";
import type { MystNode } from "../../../src/core/render/mystNode";
import { splitUnclosedFences } from "../../../src/core/render/mystUnclosedFences";
import { findElements, parseHtml, textContent } from "./dom";

/** The depth of the call stack here, all frames counted. */
function stackDepth(): number {
  const limit = Error.stackTraceLimit;
  Error.stackTraceLimit = Infinity;
  const depth = new Error().stack!.split("\n").length;
  Error.stackTraceLimit = limit;
  return depth;
}

/** What the pass does with `lines` and a parser: the text it hands over and the stack it uses. */
function work(lines: string[], parse: (text: string) => MystNode): { read: number; stack: number; warnings: number } {
  let read = 0;
  let stack = 0;
  const diagnostics: Parameters<typeof splitUnclosedFences>[1]["diagnostics"] = [];
  splitUnclosedFences(parse(lines.join("\n")), {
    sourceLines: lines,
    parsedLines: lines,
    lineOffset: 0,
    diagnostics,
    parse: (text) => {
      read += text.length;
      stack = Math.max(stack, stackDepth());
      return parse(text);
    },
  });
  return { read, stack, warnings: diagnostics.length };
}

/** Two documents of open fences, one twice the other; `opening` gives the lines of each fence. */
async function assertWorkInProportion(opening: string[], warnings: number): Promise<void> {
  const { mystParse } = await loadEngine();
  const measure = (count: number) => work(
    [...Array.from({ length: count }, () => opening).flat(), "", "# Heading", "", "after"],
    (text) => mystParse(text, MYST_PARSE_OPTIONS),
  );
  const small = measure(20);
  const large = measure(40);

  assert.deepEqual([small.warnings, large.warnings], [20 * warnings, 40 * warnings]);
  assert.ok(large.read < 2.2 * small.read, `twice the fences: ${small.read} then ${large.read} characters parsed`);
  assert.equal(large.stack, small.stack, "the depth of the call stack");
}

// @tests_req SwRS-MDOKFSTUDIO-MYST-029#S3
test("the text parsed grows with the document and the call stack does not grow", async () => {
  await assertWorkInProportion([":::{note}"], 1);
});

// @tests_req SwRS-MDOKFSTUDIO-MYST-029#S3
test("the lines are read as the parser reads them, so the work stays in proportion", async () => {
  await assertWorkInProportion([":::{note}", ":::\u00a0"], 2);
});

// @tests_req SwRS-MDOKFSTUDIO-MYST-029#S3
test("the reading of one pass stays bounded whatever the parser returns", () => {
  // A parser that always leaves a fence open below another node, where the loop does not look.
  const parse = (text: string): MystNode => {
    const position = { start: { line: 1 }, end: { line: text.split("\n").length } };
    return { type: "root", children: [{ type: "list", children: [{ type: "code", position }] }] };
  };
  const measure = (count: number) =>
    work([...Array.from({ length: count }, () => "```a"), "## Heading", "after"], parse);
  const small = measure(50);
  const large = measure(100);

  assert.ok(large.stack <= small.stack, `the depth of the call stack: ${small.stack} then ${large.stack}`);
  assert.ok(large.read < 2.5 * small.read, `twice the lines: ${small.read} then ${large.read} characters parsed`);
});

/** Open fences of mixed kinds, the lines of their warnings and the page. */
const PAGES: ReadonlyArray<{ where: string; lines: string[]; warnings: number[]; page: string[] }> = [
  {
    where: "at top level",
    lines: ["```{note}", "one", ":::{warning}", "## One", "~~~python", "two", "## Two"],
    warnings: [1, 3, 5],
    page: ["pre::```{note}", "p:2:one", "pre:::::{warning}", "h2:4:One", "pre::~~~python", "p:6:two", "h2:7:Two"],
  },
  {
    where: "inside a closed directive",
    lines: ["::::::{note}", "```{tip}", ":::{note}", "## Inside", "::::::", "", "after"],
    warnings: [2, 3],
    page: ["p::Note", "pre::```{tip}", "pre:::::{note}", "h2:4:Inside", "p:7:after"],
  },
  {
    where: "after front matter",
    lines: ["---", "title: t", "---", "", ":::{note}", "```{tip}", "## H"],
    warnings: [5, 6],
    page: ["pre:::::{note}", "pre::```{tip}", "h2:7:H"],
  },
  {
    where: "after a GitHub alert",
    lines: ["> [!NOTE]", "> body", "", ":::{note}", "~~~{tip}", "## H"],
    warnings: [4, 5],
    page: ["p::Note", "p:2:body", "pre:::::{note}", "pre::~~~{tip}", "h2:6:H"],
  },
];

/** Renders each page and compares its warnings and its blocks. */
async function assertPages(pages: typeof PAGES): Promise<void> {
  for (const { where, lines, warnings, page } of pages) {
    const result = await renderMyst(`${lines.join("\n")}\n`);
    const shown = findElements(parseHtml(result.html), (element) => ["pre", "h2", "p", "a"].includes(element.tagName))
      .map((element) => `${element.tagName}:`
        + `${element.attrs.find((entry) => entry.name === "data-line" || entry.name === "href")?.value ?? ""}`
        + `:${textContent(element).trim()}`);

    assert.deepEqual(result.diagnostics.map((entry) => [entry.code, entry.line]),
      warnings.map((line) => ["unclosed-fence", line]), where);
    assert.deepEqual(shown, page, where);
  }
}

// @tests_req SwRS-MDOKFSTUDIO-MYST-029#S3
test("open fences of mixed kinds each show their opening line, with a warning, wherever they stand", async () => {
  await assertPages(PAGES);
});

/** Pages where what stands after an open fence decides what stands before or inside it. */
const WHOLE_PAGES: typeof PAGES = [
  {
    where: "a last line that may close a later fence",
    lines: ["~~~a", "## One", "```b", "## Two", "> ```"],
    warnings: [1],
    page: ["pre::~~~a", "h2:2:One", "pre::## Two\n> ```"],
  },
  {
    where: "a later fence with options that leave it no body",
    lines: ["```a", "## One", "```{table}", "---", "k: v", "## Two"],
    warnings: [1],
    page: ["pre::```a", "h2:2:One", "pre::```{table}\n---\nk: v\n## Two"],
  },
  {
    where: "a definition in a later fence, spaced otherwise than its use",
    lines: ["```a", "## One", "see [two words]", "```{note}", "> [Two  Words]: http://example.org/w", "## Two"],
    warnings: [1, 4],
    page: ["pre::```a", "h2:2:One", "p:3:see two words", "a:http://example.org/w:two words", "pre::```{note}", "h2:6:Two"],
  },
  {
    where: "a definition in a later fence, for a use written on two lines",
    lines: ["```a", "## One", "see [two", "words]", "```{note}", "[Two Words]: http://example.org/w", "## Two"],
    warnings: [1, 5],
    page: ["pre::```a", "h2:2:One", "p:3:see two\nwords", "a:http://example.org/w:two\nwords", "pre::```{note}", "h2:7:Two"],
  },
];

// @tests_req SwRS-MDOKFSTUDIO-MYST-029#S3
test("open fences leave closing lines and definitions read as in the whole text", async () => {
  await assertPages(WHOLE_PAGES);
});
