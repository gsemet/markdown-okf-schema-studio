import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { test } from "node:test";

import { loadEngine, MYST_PARSE_OPTIONS } from "../../../src/core/render/mystEngine";

/** Documents the writers must write the same way: every construct the fast writer has a path for. */
const DOCUMENTS: ReadonlyArray<{ readonly name: string; readonly source: string }> = [
  { name: "numbered headings", source: "# One\n\n## Two\n\n### Three\n\n## Two again\n\n# One again\n\n#### Four\n" },
  { name: "headings of one depth", source: "## A\n\n## B\n\n## C\n" },
  {
    name: "labelled figures",
    source: ":::{figure} image.png\n:label: fig-one\n\nCaption one.\n:::\n\n:::{figure} other.png\n:label: fig-two\n\nCaption two.\n:::\n\nSee {numref}`fig-two` and [](#fig-one).\n",
  },
  {
    name: "labelled tables",
    source: ":::{table} First\n:label: tbl-one\n\n| a | b |\n|---|---|\n| 1 | 2 |\n:::\n\n:::{table} Second\n:label: tbl-two\n\n| c |\n|---|\n| 3 |\n:::\n\nSee [](#tbl-two).\n",
  },
  {
    name: "labelled equations",
    source: "$$\\alpha + \\beta$$ (eq-one)\n\n$$\\gamma$$ (eq-two)\n\nSee {eq}`eq-one` and {eq}`eq-two`.\n",
  },
  { name: "math blocks and inline math", source: "Inline $a^2 + b^2$ and\n\n$$\nc^2\n$$\n\nand $x$ again.\n" },
  {
    name: "code blocks",
    source: "```python\nprint('x')\n```\n\n```{code-block} ts\n:caption: A caption\n:linenos:\nconst a = 1;\n```\n\n    indented code\n",
  },
  { name: "references to headings", source: "(target)=\n# Titled\n\nBack to [the title](#target) and {ref}`target`.\n" },
  { name: "lists, quotes and tables", source: "- one\n- two\n  - nested\n\n> quote\n\n| a | b |\n|:--|--:|\n| 1 | 2 |\n\n1. first\n2. second\n" },
  { name: "admonitions and tabs", source: ":::{note}\nA note.\n:::\n\n```{warning}\nCareful.\n```\n\n::::{tab-set}\n:::{tab-item} A\nOne\n:::\n:::{tab-item} B\nTwo\n:::\n::::\n" },
  { name: "emphasis, links and images", source: "**bold** *em* `code` [a](https://example.com) ![alt](pic.png \"t\") ~~gone~~\n\n---\n\nHard  \nbreak\n" },
  {
    name: "comments that could close themselves",
    source: "Before.\n\n% x --> <b>y</b>\n\n% x --!> <i>z</i>\n\n% >\n\n% ->\n\n% x <!-\n\n% a <!-- b\n\n% a harmless note\n\nAfter.\n",
  },
  { name: "footnotes", source: "Text[^1] and more[^2].\n\n[^1]: First.\n[^2]: Second.\n" },
];

function fixtureDocuments(): Array<{ name: string; source: string }> {
  const folder = path.resolve(__dirname, "../../../../sphinx/tests/fixtures/sphinx-features");
  if (!fs.existsSync(folder)) return [];
  return fs.readdirSync(folder).filter((file) => file.endsWith(".md")).map((file) => ({
    name: `fixture ${file}`,
    source: fs.readFileSync(path.join(folder, file), "utf8"),
  }));
}

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-002#S1
test("the fast writer writes what the stock myst-to-html writer writes", async () => {
  const engine = await loadEngine();
  const stock = await import("myst-to-html");
  for (const { name, source } of [...DOCUMENTS, ...fixtureDocuments()]) {
    const tree = engine.mystParse(source, MYST_PARSE_OPTIONS);
    // Each writer changes the tree it is given: each works on its own copy.
    const stockHtml = stock.mystToHtml(structuredClone(tree) as never);
    const fastHtml = engine.mystToHtml(structuredClone(tree));
    assert.equal(fastHtml, stockHtml, `${name}: the fast writer's output`);
  }
});
