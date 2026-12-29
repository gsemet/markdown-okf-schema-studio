/**
 * MyST scenarios rendered whole, beside mystFeatures.test.ts: captions and options of code blocks,
 * admonitions, context tags, figures, tables and cards.
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import { renderMyst } from "../../../src/core/render/mystRenderer";
import { renderPreviewDocument } from "../../../src/core/render/renderPipeline";
import { createNodeFileSystem } from "../../../src/node-services/nodeFileSystem";
import { attribute, findElement, findElements, hasClass, parseHtml, textContent, type HtmlElement } from "./dom";
import { inlineDocument, isTag, workspaceRoot } from "./mystFeaturesSupport";

async function preview(markdown: string) {
  const document = inlineDocument(markdown + "\n");
  return renderPreviewDocument({ files: createNodeFileSystem(), document, workspaceRoot, requestId: 1,
    documentIdentity: document.uri.fsPath, isWorkspaceTrusted: () => true });
}

async function render(markdown: string) {
  return parseHtml((await preview(markdown)).html);
}

type Root = Parameters<typeof findElements>[0];
const byClass = (root: Root, name: string): HtmlElement[] => findElements(root, (element) => hasClass(element, name));
const titleOf = (panel: HtmlElement): string => textContent(findElement(panel, (element) => hasClass(element, "admonition-title"))!).trim();

// @tests_req SwRS-MDOKFSTUDIO-MYST-001#S2
test("a code directive without a file name shows no file name line", async () => {
  const html = await render("```{code-block} js\n:caption: A caption\nx();\n```");
  assert.equal(findElement(html, (element) => hasClass(element, "code-filename")), undefined);
  assert.equal(textContent(findElement(html, isTag("figcaption"))!).trim(), "A caption");
  assert.equal(textContent(findElement(html, isTag("pre"))!).trim(), "x();");
});

// @tests_req SwRS-MDOKFSTUDIO-MYST-001#S4
test("a captioned code block without a label is a figure with no reference id", async () => {
  const html = await render("```{code-block} js\n:caption: A caption\nx();\n```");
  const figure = findElement(html, isTag("figure"));
  assert.ok(figure, "the caption makes a figure");
  assert.equal(attribute(figure, "id"), undefined);
  assert.equal(findElements(figure, (element) => attribute(element, "id") !== undefined).length, 0);
});

// @tests_req SwRS-MDOKFSTUDIO-MYST-002#S3
test("an invalid start line numbers from 1 and an invalid emphasis entry is ignored", async () => {
  const html = await render("```{code-block} js\n:lineno-start: abc\n:emphasize-lines: 2,x\na();\nb();\nc();\n```");
  const lines = byClass(html, "myst-code-line");
  assert.deepEqual(lines.map((line) => attribute(line, "data-line-number")), ["1", "2", "3"]);
  assert.deepEqual(lines.map((line) => hasClass(line, "myst-code-line-emphasized")), [false, true, false]);
});

// @tests_req SwRS-MDOKFSTUDIO-MYST-003#S2
test("an admonition of no named kind is titled Admonition, and an unregistered directive name makes no panel", async () => {
  const result = await preview([":::{admonition}", ":class: my-kind", "First body.", ":::", "",
    ":::{admonition}", "Second body.", ":::", "", ":::{my-admonition}", "Third body.", ":::"].join("\n"));
  const html = parseHtml(result.html);
  const panels = byClass(html, "admonition");
  assert.deepEqual(panels.map(titleOf), ["Admonition", "Admonition"]);
  assert.deepEqual(panels.map((panel) => attribute(panel, "class")), ["admonition my-kind", "admonition"]);
  assert.match(textContent(panels[0]!), /First body\./u);
  assert.match(textContent(panels[1]!), /Second body\./u);
  const [unresolved] = byClass(html, "myst-unresolved");
  assert.ok(unresolved, "the unregistered directive is shown as unresolved");
  assert.equal(textContent(findElement(unresolved, isTag("p"))!), "{my-admonition}");
  assert.equal(textContent(findElement(unresolved, isTag("pre"))!), "Third body.");
  assert.deepEqual(result.diagnostics.map((diagnostic) => [diagnostic.severity, diagnostic.message]),
    [["warning", "Directive {my-admonition} is not available outside a full build."]]);
});

// @tests_req SwRS-MDOKFSTUDIO-MYST-003#S7
test("the simple class and the icon option each change only their own decoration", async () => {
  const html = await render(":::{note}\n:class: simple\nSimple.\n:::\n\n:::{note}\n:icon: false\nNo icon.\n:::");
  const panels = byClass(html, "admonition");
  assert.deepEqual(panels.map((panel) => attribute(panel, "class")), ["admonition note simple", "admonition note no-icon"]);
  assert.deepEqual(panels.map(titleOf), ["Note", "Note"]);
});

// @tests_req SwRS-MDOKFSTUDIO-MYST-004#S1
test("an admonition written inside another is inside its panel, a palette warning around a note too", async () => {
  const html = await render("::::{note}\n:::{tip}\nInner.\n:::\n::::\n\n:::::{warning}\n:::{note}\nHeld.\n:::\n:::::");
  for (const [outer, inner] of [["note", "tip"], ["warning", "note"]] as const) {
    const panel = findElement(html, (element) => element.tagName === "aside" && hasClass(element, outer));
    assert.ok(panel, outer);
    assert.ok(findElement(panel, (element) => element !== panel && element.tagName === "aside" && hasClass(element, inner)),
      `${inner} inside ${outer}`);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-MYST-005#S5
test("an upper-case or dotted tag, or an HTML tag, never makes a panel", async () => {
  const html = await render(["Intro.", "", "<Example>", "text", "</Example>", "", "<a.b>", "text", "</a.b>", "",
    "<script>", "x", "</script>", "", "<summary>", "text", "</summary>", "", "<table>", "<tr><td>a</td></tr>", "</table>", "",
    "After."].join("\n"));
  assert.equal(byClass(html, "myst-context-admonition").length, 0);
  assert.equal(byClass(html, "admonition").length, 0);
  assert.match(textContent(html), /After\./u);
});

// @tests_req SwRS-MDOKFSTUDIO-MYST-005#S6
test("context tags in a list item, a block quote or a definition make their panel inside it", async () => {
  for (const [container, source, tags] of [
    ["li", "- <context>\n  Held **text**.\n  </context>", ["<context>"]],
    ["li", "- item\n\n  <context>\n\n  Held **text**.\n\n  </context>", ["<context>"]],
    ["li", "- item\n\n  <context>\n  Held **text**.\n  </context>", ["<context>"]],
    ["li", "- <context>\n\n  <inner>\n  Held **text**.\n  </inner>\n\n  </context>", ["<context>", "<inner>"]],
    ["blockquote", "> <context>\n> Held **text**.\n> </context>", ["<context>"]],
    ["dd", "Term\n: <context>\n  Held **text**.\n  </context>", ["<context>"]],
    ["li", "- <context>\n  > [!NOTE]\n  > Held **text**.\n  </context>", ["<context>"]],
    ["li", "- item\n\n  <context>\n  > [!NOTE]\n  > Held **text**.\n  </context>", ["<context>"]],
    ["dd", "Term\n: <context>\n  > [!NOTE]\n  > Held **text**.\n  </context>", ["<context>"]],
  ] as const) {
    const html = await render(source);
    const holder = findElement(html, isTag(container));
    assert.ok(holder, source);
    const panels = byClass(holder, "myst-context-admonition");
    assert.deepEqual(panels.map(titleOf), tags, source);
    assert.equal(textContent(findElement(panels.at(-1)!, isTag("strong"))!), "text", source);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-MYST-005#S7
test("a raw HTML block of context tags around a GitHub alert is split and the alert is rendered", async () => {
  for (const [source, tags] of [
    ["<instructions>\n> [!NOTE]\n> Alerted.\n</instructions>", ["<instructions>"]],
    ["<outer>\n<inner>\n> [!NOTE]\n> Alerted.\n</inner>\n</outer>", ["<outer>", "<inner>"]],
    // In a directive body, where no blank line precedes the tag (an admonition makes no tag panel).
    [":::{note}\n<instructions>\n> [!NOTE]\n> Alerted.\n</instructions>\n:::", []],
  ] as const) {
    const html = await render(`Before.\n\n${source}\n\nAfter.`);
    assert.deepEqual(byClass(html, "myst-context-admonition").map(titleOf), tags, source);
    const alert = findElement(html, (element) => element.tagName === "aside" && hasClass(element, "simple"));
    assert.ok(alert, source);
    assert.equal(textContent(alert).replace(/\s+/gu, " ").trim(), "NoteAlerted.", source);
    assert.match(textContent(html), /After\./u, source);
    assert.doesNotMatch(textContent(html), /\[!NOTE\]|:::/u, source);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-MYST-005#S7
// @tests_req SwRS-MDOKFSTUDIO-GFM-015#S8
test("a GitHub alert between context tags hides nothing, however the tag lines are written", async () => {
  const alert = "> [!NOTE]\n> Alerted.";
  for (const [source, tags, lines] of [
    [`# Heading\n<instructions>\n${alert}\n</instructions>`, ["<instructions>"], ["2", "5"]],
    [`<instructions>  \n${alert}\n</instructions>`, ["<instructions>"], ["1", "4"]],
    [`<instructions>\n${alert}\n</instructions>  `, ["<instructions>"], ["1", "4"]],
    [`  <instructions>\n${alert}\n  </instructions>`, ["<instructions>"], ["1", "4"]],
    [`<instructions>\n${alert}\n</instructions>\nFollowing.`, ["<instructions>"], ["1", "4"]],
    [`<outer> \n<inner> \n${alert}\n</inner> \n</outer> `, ["<outer>", "<inner>"], ["1", "6"]],
    [`<instructions>\n${alert}\n\n> [!TIP]\n> Tipped.\n</instructions>`, ["<instructions>"], ["1", "7"]],
    // No closing tag: the opening tag stays visible as text and no panel is made.
    [`<instructions>\n${alert}`, [], []],
  ] as const) {
    const text = `${source}\n\nLast words.`;
    const html = await render(text);
    const panels = byClass(html, "myst-context-admonition");
    assert.deepEqual(panels.map(titleOf), tags, source);
    if (panels[0]) assert.deepEqual([attribute(panels[0], "data-line"), attribute(panels[0], "data-end-line")], lines, source);
    const shown = textContent(html).replace(/\s+/gu, " ");
    for (const words of ["<instructions>", "<outer>", "Heading", "Alerted.", "Tipped.", "Following.", "Last words."]) {
      if (text.includes(words)) assert.ok(shown.includes(words), `${words} is hidden: ${source}`);
    }
    assert.ok(findElement(html, (element) => element.tagName === "aside" && hasClass(element, "note")), source);
    assert.doesNotMatch(shown, /\[!|:::/u, source);
  }
});

const ALERT = "> [!NOTE]\n> Alerted.";

// @tests_req SwRS-MDOKFSTUDIO-MYST-005#S10
test("a closing context tag shows nothing when its opening tag is a line of a paragraph above", async () => {
  for (const source of [
    `Some text.\n<context>\n${ALERT}\n</context>`,
    `Some text.\n<context>\n\n${ALERT}\n\n</context>`,
    `Some text.\n<context>\n${ALERT}\n</context>\nAfter.`,
    `> Some text.\n> <context>\n> ${ALERT.replaceAll("\n", "\n> ")}\n> </context>`,
    `- Some text.\n  <context>\n  ${ALERT.replaceAll("\n", "\n  ")}\n  </context>`,
    `- item\n\n  > Some text.\n  > <context>\n  >\n  > Alerted.\n  >\n  > </context>`,
    `Some text.\n<outer>\n<inner>\n${ALERT}\n</inner>\n</outer>`,
    `Some text.\n<context>\n:::{card} Title\n${ALERT}\n:::\n</context>`,
    `Some text.\n<context>\n\n- Alerted.\n\n</context>`,
    `Some text.\r\n<context>\r\n> [!NOTE]\r\n> Alerted.\r\n</context>`,
    // A review thread marker shows nothing: the opening tag is still alone on its line.
    "Some <!-- COMMENT:t_1:start -->text.\n<context><!-- COMMENT:t_1:end -->\n\nAlerted.\n\n</context>\n\n"
      + "<!-- COMMENT:t_1:thread\n<comment id=\"c_1\" name=\"Ada\" date=\"2026-12-10T10:00:00.000Z\">\nwhy?\n</comment>\n-->",
  ]) {
    for (const html of await renderBothWays(source)) {
      const shown = textContent(html).replace(/\s+/gu, " ");
      assert.doesNotMatch(shown, /<\/?(?:context|outer|inner)>/u, source);
      assert.match(shown, /Some text\..*Alerted\./u, source);
      if (source.includes("After.")) assert.match(shown, /After\./u, source);
      assert.equal(byClass(html, "myst-context-admonition").length, 0, source);
    }
  }
});

// @tests_req SwRS-MDOKFSTUDIO-MYST-005#S4
// @tests_req SwRS-MDOKFSTUDIO-MYST-005#S10
test("a closing context tag with no such opening line stays visible, and a later pair still makes its panel", async () => {
  for (const [source, literals, panels] of [
    ["Held.\n\n</context>", 1, 0],
    ["See <context> here.\n\n</context>", 1, 0],
    ["Some text.\n<other>\n\n</context>", 1, 0],
    // The opening tag is the text of another container.
    ["- <context>\n\n</context>", 1, 0],
    ["> Some text.\n> <context>\n\n</context>", 1, 0],
    ["- Some text.\n  <context>\n\n</context>", 1, 0],
    // An opening tag on a line of its own block, which stays visible, opens nothing.
    ["<context>\n\n</other>\n\n</context>", 1, 0],
    // The closing tag stands above the line.
    ["</context>\n\nSome text.\n<context>", 1, 0],
    // One opening line takes one closing tag.
    ["Some text.\n<context>\n\n</context>\n\n</context>", 1, 0],
    ["Some text.\n<context>\nHeld.\n</context>\n\n</context>", 1, 0],
    ["</context>\n\n<context>\n\nHeld.\n\n</context>", 1, 1],
    ["Some text.\n<context>\n\nHeld.\n\n</context>\n\n<context>\n\nHeld.\n\n</context>", 0, 1],
  ] as const) {
    const html = await render(source);
    const found = byClass(html, "myst-context-admonition");
    assert.equal(found.length, panels, source);
    const titles = found.map(titleOf).join("");
    assert.equal(textContent(html).replace(titles, "").split("</context>").length - 1, literals, source);
  }
});

/** `part` rendered as the document itself, then as a document that another one includes. */
async function renderBothWays(part: string): Promise<Root[]> {
  const included = await renderMyst("Top.\n\n```{include} part.md\n```\n", {
    sourcePath: "/docs/index.md",
    resolveInclude: () => ({ path: "/docs/part.md", source: `${part}\n` }),
  });
  return [await render(part), parseHtml(included.html)];
}

// Lines taken out of an HTML block are the middle of a document: `---` opens no front matter there.
// @tests_req SwRS-MDOKFSTUDIO-MYST-005#S7
// @tests_req SwRS-MDOKFSTUDIO-GFM-015#S8
test("no line between or after context tags is hidden by what it means at the start of a document", async () => {
  const alert = "<instructions>\n> [!NOTE]\n> Alerted.\n</instructions>";
  for (const first of ["---", "+++", "+++ {\"a\": 1}", "% a comment", "(a-target)=", "--", "===", "...", ">", "<Foo>", "% c\n<Foo>",
    "    code\n<Foo>", "> quoted\n<Foo>", "- item\n---", "---\ntitle: x"]) {
    for (const source of [
      `${alert}\n${first}\nNext.\nMore.`,
      `<instructions>\n${first}\nNext.\nMore.\n</instructions>`,
      `<instructions> \n${first}\nNext.\nMore.\n</instructions>`,
      `<instructions>\n${first}\nNext.\nMore.\n</instructions> tail`,
    ]) {
      // A tag that no context tag closes hides its own block, with or without tags around it.
      if (first.includes("<Foo>") && !source.startsWith(alert)) continue;
      for (const html of await renderBothWays(`${source}\n\nLast words.`)) {
        const shown = textContent(html).replace(/\s+/gu, " ");
        for (const words of ["<instructions>", "Alerted.", "Next.", "More.", "tail", "+++", "Last words."]) {
          if (`${source} Last words.`.includes(words)) assert.ok(shown.includes(words), `${words} is hidden: ${source}`);
        }
        assert.doesNotMatch(shown, /\[!|:::/u, source);
      }
    }
  }
});

// The page shows the text of an HTML block that holds an HTML element: its parts all stay visible.
// @tests_req SwRS-MDOKFSTUDIO-MYST-005#S7
test("the parts of a split HTML block that holds an HTML element all stay visible", async () => {
  for (const html of await renderBothWays("</instructions>\n[^1]: Noted.\n[link]: Linked.\n<x>\n<br>\n<y>\n</Foo>\n> Quoted.\n\nLast words.")) {
    for (const words of ["</instructions>", "Noted.", "Linked.", "Quoted.", "Last words."]) {
      assert.ok(textContent(html).includes(words), `${words} is hidden`);
    }
  }
});

// @tests_req SwRS-MDOKFSTUDIO-MYST-005#S7
test("context tags around a GitHub alert make a panel in an included document too", async () => {
  for (const html of await renderBothWays("<instructions>\n> [!NOTE]\n> Alerted.\n</instructions>")) {
    const [panel] = byClass(html, "myst-context-admonition");
    assert.ok(panel, "the tag pair makes a panel");
    assert.equal(titleOf(panel), "<instructions>");
    assert.ok(findElement(panel, (element) => element.tagName === "aside" && hasClass(element, "note")), "with the alert in it");
  }
});

// @tests_req SwRS-MDOKFSTUDIO-MYST-030#S1
test("a block break inside a panel of an included document is text, and the document renders", async () => {
  for (const html of await renderBothWays(":::{note}\nAbove.\n\n+++\n\nBelow.\n:::")) {
    assert.match(textContent(html).replace(/\s+/gu, " "), /Above\..*\+\+\+.*Below\./u);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-MYST-030#S1
test("a code cell of an included document shows its code and output note, with no +++ paragraph", async () => {
  const cell = "```{code-cell} python\nprint(1)\n```";
  for (const part of [cell, `:::{note}\n${cell}\n:::`]) {
    for (const html of await renderBothWays(part)) {
      assert.deepEqual(findElements(html, isTag("pre")).map((pre) => textContent(pre).trim()), ["print(1)"], part);
      assert.equal(byClass(html, "myst-code-cell-output").length, 1, part);
      assert.equal(findElements(html, isTag("p")).filter((p) => textContent(p).includes("+++")).length, 0, part);
    }
  }
});

// The page drops an HTML block of an unknown tag whole; it must end where the writer ended it.
test("the blank line after a GitHub alert still ends the HTML block around the alert", async () => {
  const html = await render("<Example>\n> [!NOTE]\n> Alerted.\n\nLast words.");
  assert.match(textContent(html), /Last words\./u);
});

// @tests_req SwRS-MDOKFSTUDIO-MYST-009#S2
test("a figure directive without a body has no caption", async () => {
  const html = await render("```{figure} a.png\n:alt: x\n```");
  const figure = findElement(html, isTag("figure"));
  assert.ok(figure && findElement(figure, isTag("img")), "a figure with its image");
  assert.equal(findElement(figure, isTag("figcaption")), undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-MYST-015#S1
test("a list table with a title, two header rows, widths and alignment is one block with inline Markdown cells", async () => {
  const html = await render([
    "| Pipe | Table |", "| --- | --- |", "| a | b |", "",
    "```{list-table} Prices", ":header-rows: 2", ":widths: 30 70", ":align: center", "",
    "* - Fruit", "  - Price", "* - name", "  - EUR", "* - **apple**", "  - `3`", "```",
  ].join("\n"));
  const [pipe, list] = findElements(html, isTag("table"));
  assert.equal(textContent(findElement(html, isTag("figcaption"))!).trim(), "Prices");
  assert.equal(findElements(findElement(list!, isTag("thead"))!, isTag("tr")).length, 2);
  assert.deepEqual(findElements(list!, isTag("col")).map((column) => attribute(column, "data-myst-table-style")),
    ["width: 30%", "width: 70%"]);
  assert.equal(attribute(list!, "align"), "center");
  assert.ok(findElement(list!, isTag("strong")) && findElement(list!, isTag("code")), "the cells hold inline Markdown");
  assert.deepEqual([attribute(list!, "data-line"), attribute(list!, "data-end-line")], ["5", "16"]);
  assert.equal(findElements(list!, (element) => element !== list && attribute(element, "data-line") !== undefined).length, 0);
  // The page styles a list table by its tags, as a pipe table: neither has a class of its own.
  assert.equal(attribute(list!, "class"), attribute(pipe!, "class"));
});

// @tests_req SwRS-MDOKFSTUDIO-MYST-015#S6
test("a table directive gives its alignment to a raw HTML table", async () => {
  const html = await render(":::{table}\n:align: center\n\n<table><tr><td>a</td></tr></table>\n:::");
  const table = findElement(html, isTag("table"));
  assert.ok(table, "the raw table is rendered");
  assert.equal(attribute(table, "align"), "center");
});

// @tests_req SwRS-MDOKFSTUDIO-MYST-015#S7
test("a csv table holds a cell of two lines, with a header row only when the option says so", async () => {
  const headed = await render(":::{csv-table} Caption\n:header: a,b\n\n\"one\ntwo\",c\n:::");
  assert.deepEqual(findElements(headed, isTag("th")).map((cell) => textContent(cell).trim()), ["a", "b"]);
  assert.match(textContent(findElement(headed, isTag("td"))!), /one\s+two/u);
  const plain = await render(":::{csv-table} Caption\n:align: right\n\n\"one\ntwo\",b\n:::");
  assert.equal(textContent(findElement(plain, isTag("figcaption"))!).trim(), "Caption");
  assert.equal(attribute(findElement(plain, isTag("table"))!, "align"), "right");
  assert.equal(findElements(plain, isTag("th")).length, 0);
  assert.match(textContent(findElement(plain, isTag("td"))!), /one\s+two/u);
});

// @tests_req SwRS-MDOKFSTUDIO-MYST-024#S4
test("an empty card shows its empty body, and a card keeps at most eight classes of its own", async () => {
  const empty = await render(":::{card}\n:::\n\n::::{grid} 1\n:::{grid-item-card}\n:::\n::::");
  assert.deepEqual(byClass(empty, "myst-grid-card").map((card) => byClass(card, "myst-grid-card-body").length), [1, 1]);
  for (const part of ["myst-grid-card-title", "myst-grid-card-header", "myst-grid-card-footer"]) {
    assert.equal(byClass(empty, part).length, 0, part);
  }
  const refused = ["okf-a", "sphinx-b", "myst-c", "vscode-d", "studio-e", "bad.name"];
  const kept = Array.from({ length: 10 }, (_, index) => `c${index + 1}`);
  const html = await render(`:::{card} T\n:class-card: ${[...refused, ...kept].join(" ")}\nBody\n:::`);
  const card = byClass(html, "myst-card")[0]!;
  assert.deepEqual(attribute(card, "class")!.split(" "), ["myst-card", "myst-grid-card", ...kept.slice(0, 8)]);
  assert.equal(byClass(card, "myst-grid-card-title").length, 1);
  assert.equal(byClass(card, "myst-grid-card-header").length + byClass(card, "myst-grid-card-footer").length, 0);
});
