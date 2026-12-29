/**
 * Very deep nesting in a Markdown document: the render on the main thread completes (CR 729), and the
 * sanitizer still cuts with its visible marker.
 */
import * as assert from "node:assert/strict";
import { after, test } from "node:test";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { codesBeforeMarker, diagramsBeforeMarker } from "../../src/core/comments/shownCode";
import { nodePictures } from "../../src/core/comments/shownPictures";
import { renderMyst } from "../../src/core/render/mystRenderer";
import { typesetMathInTree } from "../../src/core/render/mathRenderer";
import { renderPlantUmlDiagrams } from "../../src/core/render/plantUmlRenderer";
import { rewriteSphinxHtml } from "../../src/core/security/html-sanitizer";
import { ResourcePolicy } from "../../src/core/security/resource-policy";
import { createNodeFileSystem } from "../../src/node-services/nodeFileSystem";
import { fakeRunner, hostOf } from "../core/render/plantUmlFakes";

const page = async (source: string): Promise<{ html: string; codes: string[] }> => {
  const rendered = await renderMyst(source);
  const result = rewriteSphinxHtml(`<html><body><main>${rendered.html}</main></body></html>`, {
    outputRoot: "/workspace",
    policy: new ResourcePolicy(createNodeFileSystem(), []),
    nonce: "unit-nonce",
    resolveResource: () => undefined,
    resolveNavigation: () => ({ kind: "blocked" as const }),
  });
  return { html: result.html, codes: result.diagnostics.map((entry) => entry.code) };
};

const nested = (line: string, count: number): string => `${`${line}\n`.repeat(count)}deep\n`;

// @tests_req SwRS-MDOKFSTUDIO-TRUST-009#S7
for (const [line, count] of [["<div>", 16_000], ["<span>", 16_000], ["<details>", 16_000], [":::{note}", 2000]] as const) {
  test(`renders ${count} unclosed ${line} lines and cuts what the sanitizer does not keep`, async () => {
    const { html, codes } = await page(nested(line, count));

    assert.match(html, /Content cut: nesting is too deep/u);
    assert.ok(codes.includes("truncated-depth"));
  });
}

// An HTML parser closes an open paragraph at the next one: nothing here is deep, nothing is cut.
// @tests_req SwRS-MDOKFSTUDIO-TRUST-009#S7
test("renders 16000 unclosed <p> lines and keeps their text", async () => {
  const { html, codes } = await page(nested("<p>", 16_000));

  assert.match(html, /deep/u);
  assert.ok(!codes.includes("truncated-depth"));
});

/** What follows each chain: Markdown blocks, still inside the elements it leaves open. */
const AFTER = "\n\nMarkdown **inside**.\n\n- item\n\n\n# Heading after\n\nParagraph *after*.\n";

/** The page of {@link AFTER} when the chain above it takes `lines` source lines. */
const afterHtml = (lines: number): string => {
  const at = (line: number, end = line): string => `data-line="${lines + line}" data-end-line="${lines + end}" dir="auto"`;
  return `<p ${at(3)}>Markdown <strong>inside</strong>.</p><ul data-line="${lines + 5}" data-end-line="${lines + 7}">\n<li ${at(5, 7)}>\n`
    + `<p data-line="${lines + 5}" dir="auto">item</p>\n</li>\n</ul><h1 ${at(8)}>Heading after</h1>`
    + `<p ${at(10)}>Paragraph <em>after</em>.</p>`;
};

const ITEM = "one <b>bold</b> <code>code</code>";
const first = (tag: string, lines: number, more = ""): string =>
  `<${tag} class="okf-html-block"${more} data-line="1" data-end-line="${lines}" dir="auto">`;
const EMPTY = '<p dir="auto"></p>';
const PAIR = "<dt>term <em>t</em></dt><dd>value <code>v</code>";

/** Chains the page closes by itself: the source, and the page an uncapped tree gives, written out. */
const CHAINS: ReadonlyArray<{ name: string; source: (count: number) => string; page: (count: number) => string }> = [
  {
    name: "<p>",
    source: (count) => `<p>${ITEM}\n`.repeat(count) + AFTER,
    page: (count) => `${first("p", count, ' data-okf-tag="&lt;p&gt;"')}${ITEM}</p>`
      + `<p dir="auto">${ITEM}</p>`.repeat(count - 1) + afterHtml(count) + EMPTY.repeat(count),
  },
  {
    name: "<li>",
    source: (count) => `<li>${ITEM}\n`.repeat(count) + AFTER,
    page: (count) => `${first("li", count)}${ITEM}</li>` + `<li dir="auto">${ITEM}</li>`.repeat(count - 2)
      + `<li dir="auto">${ITEM}${afterHtml(count)}</li>`,
  },
  {
    name: "<li><p>",
    source: (count) => `<li><p>${ITEM}\n`.repeat(count) + AFTER,
    page: (count) => `${first("li", count)}<p dir="auto">${ITEM}</p></li>`
      + `<li dir="auto"><p dir="auto">${ITEM}</p></li>`.repeat(count - 2)
      + `<li dir="auto"><p dir="auto">${ITEM}</p>${afterHtml(count)}${EMPTY}</li>` + EMPTY.repeat(count - 1),
  },
  {
    name: "<dt> and <dd>",
    source: (count) => "<dt>term <em>t</em>\n<dd>value <code>v</code>\n".repeat(count) + AFTER,
    page: (count) => `<dt class="okf-html-block" data-line="1" data-end-line="${2 * count}">term <em>t</em></dt>`
      + "<dd>value <code>v</code></dd>" + `${PAIR}</dd>`.repeat(count - 2) + `${PAIR}${afterHtml(2 * count)}</dd>`,
  },
];

// The tree of 800 unclosed tags passes the cap; 3 lines stay far below it and check the expected page itself.
// @tests_req SwRS-MDOKFSTUDIO-TRUST-009#S7
for (const chain of CHAINS) {
  test(`shows the whole page of long unclosed ${chain.name} chains, inline elements and Markdown blocks included`, async () => {
    for (const count of [3, 800]) {
      const { html, codes } = await page(chain.source(count));
      const main = html.slice(html.indexOf(">", html.indexOf("<main")) + 1, html.indexOf("</main>"));

      assert.equal(main, chain.page(count), `${count} lines`);
      assert.deepEqual(codes, []);
    }
  });
}

// @tests_req SwRS-MDOKFSTUDIO-TRUST-009#S7
test("keeps content nested below the sanitizer limit", async () => {
  for (const line of ["<div>", "<span>", "<details>", ":::{note}"]) {
    const { html, codes } = await page(nested(line, 60));

    assert.match(html, /deep/u, line);
    assert.ok(!codes.includes("truncated-depth"), line);
  }
});

const jarFolder = fs.mkdtempSync(path.join(os.tmpdir(), "markdown-okf-render-depth-"));
const jarPath = path.join(jarFolder, "plantuml.jar");
fs.writeFileSync(jarPath, "fake JAR");
after(() => fs.rmSync(jarFolder, { recursive: true, force: true }));

/** What the `jar` engine draws from the written page, with a program that answers an empty picture. */
const drawn = async (html: string): Promise<string[]> => {
  const result = await renderPlantUmlDiagrams(html, {
    jarPath, workspaceRoot: jarFolder, trusted: true, ...hostOf(fakeRunner()),
  });
  return result.diagrams.map((diagram) => diagram.status);
};

const PIPE_TABLE = "| a | b |\n| :- | -: |\n| 1 | 2 |";
const LIST_TABLE = "```{list-table}\n:header-rows: 1\n:widths: 1 3\n\n* - a\n  - b\n* - 1\n  - 2\n```";

// @tests_req SwRS-MDOKFSTUDIO-TRUST-009#S7
for (const line of ["<div>", "<span>", "<details>"]) {
  for (const [name, table] of [["an aligned pipe table", PIPE_TABLE], ["a list-table", LIST_TABLE]] as const) {
    test(`renders ${name} after 8000 unclosed ${line} lines`, async () => {
      const { html } = await renderMyst(`${`${line}\n`.repeat(8000)}\n${table}\n`);

      assert.match(html, /<table[^>]*>[\s\S]*<t[hd][^>]*align="right"|<col data-myst-table-style="width: 75%">/u);
    });
  }
}

// @tests_req SwRS-MDOKFSTUDIO-TRUST-009#S7
test("renders a list-table whose cell holds 8000 unclosed <div> lines", async () => {
  const cell = `<div>\n${"    <div>\n".repeat(7999)}`;
  const { html } = await renderMyst(`\`\`\`{list-table}\n:header-rows: 1\n\n* - a\n  - b\n* - ${cell}  - last\n\`\`\`\n`);

  assert.match(html, /<td[^>]*>[\s\S]*last/u);
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-009#S7
test("draws the diagrams before and after 8000 unclosed <div> lines", async () => {
  const fence = (name: string): string => `\`\`\`{uml}\n@startuml\nA -> ${name}\n@enduml\n\`\`\`\n`;
  const { html } = await renderMyst(`${fence("B")}\n${"<div>\n".repeat(8000)}\n${fence("C")}`);

  assert.deepEqual(await drawn(html), ["rendered", "rendered"]);
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-009#S7
test("reads a diagram source nested in thousands of elements", async () => {
  const html = `<div class="myst-plantuml-diagram">${"<span>".repeat(8000)}@startuml\nA -> B\n@enduml</div>`;

  assert.deepEqual(await drawn(html), ["rendered"]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-015#S12
test("counts the code blocks and diagrams before a marker nested in thousands of elements", () => {
  const deep = "<div>".repeat(8000);
  const code = "<pre><code>x</code></pre>";
  const diagram = '<div class="myst-diagram">d</div>';
  const marker = '<span data-okf-comment-start="t_1"></span>';
  const html = `${code}<div>${code}${diagram}${deep}${code}${diagram}<div data-sphinx-preview-included="f">${code}${diagram}</div>`
    + `${marker}${code}${diagram}`;

  assert.equal(codesBeforeMarker(html, "t_1"), 2);
  assert.equal(diagramsBeforeMarker(html, "t_1"), 2);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-066#S1
test("finds the pictures of a raw HTML block nested in thousands of elements", () => {
  const value = `<img src="a.png">${"<div>".repeat(8000)}<img src="b.png"></div><img src="c.png">`;

  assert.deepEqual(nodePictures({ type: "html", value }).map((picture) => picture.url), ["a.png", "b.png", "c.png"]);
});

/** One of every construct that has a pass of its own, over the tree or over the written HTML. */
const CONSTRUCTS = [
  "(label)=\nAnchored [[note]] {ref}`label` www.example.com",
  PIPE_TABLE,
  LIST_TABLE,
  "```{table} Caption\n:align: center\n\n| a |\n| - |\n| 1 |\n```",
  '<table><tr><td align="left">raw</td></tr></table>',
  '```python\n:linenos:\nprint("x")\n```',
  "```mermaid\ngraph TD; A-->B\n```",
  "```{uml}\n@startuml\nA -> B\n@enduml\n```",
  "A note[^one].\n\n[^one]: The note.",
  "$x^2$ costs $5\n\n$$\ny\n$$",
  "````{tab-set}\n```{tab-item} A\ntext\n```\n````",
  "```{note}\n- [ ] box\n```",
  "> [!WARNING]\n> alert",
  "```{toctree}\n:maxdepth: 1\n\nother\n```",
  "<kbd>Ctrl</kbd> ![image](a.png)\n\n<svg xmlns=\"http://www.w3.org/2000/svg\"></svg>",
].join("\n\n");

/** The `:::{note}` case holds no heading: it waits for a follow-up of the unclosed-fence pass. */
const HEADED = ["# Heading [[note]]", CONSTRUCTS, "## Last heading"].join("\n\n");

// @tests_req SwRS-MDOKFSTUDIO-TRUST-009#S7
for (const [line, count] of [
  ["<div>", 16_000], ["<span>", 16_000], ["<details>", 16_000], ["<p>", 16_000], [":::{note}", 2000],
] as const) {
  test(`renders every construct after ${count} unclosed ${line} lines`, async () => {
    const rendered = await renderMyst(`${nested(line, count)}\n\n${line === ":::{note}" ? CONSTRUCTS : HEADED}\n`);

    await drawn(rendered.html);
    codesBeforeMarker(rendered.html, "t_none");
    diagramsBeforeMarker(rendered.html, "t_none");
    const result = rewriteSphinxHtml(`<html><body><main>${rendered.html}</main></body></html>`, {
      outputRoot: "/workspace",
      policy: new ResourcePolicy(createNodeFileSystem(), []),
      nonce: "unit-nonce",
      resolveResource: () => undefined,
      resolveNavigation: () => ({ kind: "blocked" as const }),
      transformTree: (tree) => { typesetMathInTree(tree); },
    });
    assert.ok(result.html.length > 0);
  });
}
