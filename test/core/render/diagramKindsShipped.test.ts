/**
 * The four shipped kinds (Mermaid, PlantUML, `vega-lite`, `vega`) on the common renderer: the
 * fence, the file directive, the image link and the shared options give one markup for every kind
 * (`diagramFigures.test.ts` proves the pipeline with a fake kind; this file proves the shipped
 * descriptors and their per-kind steps, with no kind registered by the test).
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { test } from "node:test";

import { diagramScripts } from "../../../src/core/render/diagramKinds";
import { createNodeFileSystem } from "../../../src/node-services/nodeFileSystem";
import { renderPreviewDocument } from "../../../src/core/render/renderPipeline";
import { attribute, findElement, findElements, hasClass, parseHtml, textContent, type HtmlDocument, type HtmlElement } from "./dom";
import { workspaceWith } from "./diagramKindFakes";

interface ShippedKind {
  readonly id: string;
  readonly css: string;
  readonly label: string;
  readonly fence: string;
  readonly directives: readonly string[];
  readonly file: string;
  readonly text: string;
  readonly summary: string;
}

const CHART = '{"data":{"values":[{"a":1}]},"mark":"bar"}';
const KINDS: readonly ShippedKind[] = [
  { id: "mermaid", css: "mermaid", label: "Mermaid", fence: "mermaid", directives: ["mermaid"], file: "a.mmd", text: "graph TD; A-->B", summary: "Diagram source" },
  { id: "plantuml", css: "plantuml", label: "PlantUML", fence: "plantuml", directives: ["uml", "plantuml"], file: "a.puml", text: "@startuml\nA -> B\n@enduml", summary: "Diagram source" },
  { id: "vega-lite", css: "vega", label: "Chart", fence: "vega-lite", directives: ["vega-lite"], file: "c.vl.json", text: CHART, summary: "Chart source" },
  { id: "vega", css: "vega", label: "Chart", fence: "vega", directives: ["vega"], file: "c.vg.json", text: CHART, summary: "Chart source" },
];

const FILES: Readonly<Record<string, string>> = Object.fromEntries(KINDS.map((kind) => [kind.file, kind.text]));

async function render(text: string, files: Readonly<Record<string, string>> = FILES, options: { plantUmlEngine?: "builtin" | "jar" } = {}) {
  const workspace = workspaceWith(files);
  const result = await renderPreviewDocument({
    files: createNodeFileSystem(),
    document: { uri: { scheme: "file", fsPath: path.join(workspace.docs, "page.md") }, languageId: "markdown", version: 1, getText: () => text },
    workspaceRoot: workspace.workspaceRoot,
    requestId: 1,
    isWorkspaceTrusted: () => true,
    allowUntrusted: true,
    plantUmlEngine: options.plantUmlEngine ?? "builtin",
  });
  return { result, html: parseHtml(result.html), source: result.html, docs: workspace.docs };
}

const figures = (html: HtmlDocument): HtmlElement[] =>
  findElements(html, (element) => element.tagName === "figure" && hasClass(element, "myst-diagram-figure"));
const diagrams = (html: HtmlDocument): HtmlElement[] => findElements(html, (element) => hasClass(element, "myst-diagram"));
const messages = (result: { diagnostics: readonly { message: string }[] }): string[] =>
  result.diagnostics.map((diagnostic) => diagnostic.message);
const fence = (kind: ShippedKind, body: string): string => `\`\`\`${kind.fence}\n${body}\n\`\`\`\n`;
const directive = (name: string, args: string, options = "", body = ""): string =>
  `\`\`\`{${name}}${args ? ` ${args}` : ""}\n${options ? `${options.trimEnd()}\n` : ""}${options && body ? "\n" : ""}${body ? `${body}\n` : ""}\`\`\`\n`;

/** Asserts the markup every kind shares around a diagram `element`, and returns its figure. */
function assertCommonMarkup(html: HtmlDocument, kind: ShippedKind): { figure: HtmlElement; diagram: HtmlElement } {
  const [figure] = figures(html);
  assert.ok(figure, `${kind.id}: a diagram figure`);
  assert.ok(hasClass(figure, `myst-${kind.css}-figure`), `${kind.id}: the kind class of the figure`);
  const diagram = findElement(figure, (element) => hasClass(element, "myst-diagram"))!;
  assert.ok(hasClass(diagram, `myst-${kind.css}-diagram`), `${kind.id}: the kind class of the diagram`);
  assert.equal(attribute(diagram, "data-diagram-kind"), kind.id);
  assert.equal(attribute(diagram, "aria-label"), `${kind.label} diagram`);
  const source = findElement(figure, (element) => element.tagName === "details")!;
  assert.ok(hasClass(source, "myst-diagram-source") && hasClass(source, `myst-${kind.css}-source`), `${kind.id}: the source panel`);
  assert.equal(textContent(findElement(source, (element) => element.tagName === "summary")!), kind.summary);
  return { figure, diagram };
}

// @tests_req SwRS-MDOKFSTUDIO-DIAG-042#S1
test("the four fences give the common markup, the kind classes and the kind's own attributes", async () => {
  for (const kind of KINDS) {
    const { html } = await render(`Before.\n\n${fence(kind, kind.text)}\nAfter.\n`);
    const { diagram } = assertCommonMarkup(html, kind);
    assert.equal(textContent(diagram), kind.text);
    assert.equal(attribute(diagram, "data-diagram-file"), undefined);
    assert.equal(attribute(diagram, "data-myst-chart-kind"), kind.css === "vega" ? kind.id : undefined);
    assert.equal(attribute(diagram, "data-plantuml-file"), undefined);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-033#S1
test("a directive with a path draws the file, names it, links to it and depends on it, for every kind", async () => {
  for (const kind of KINDS) {
    for (const name of kind.directives) {
      const { html, result, docs } = await render(directive(name, kind.file));
      const { diagram } = assertCommonMarkup(html, kind);
      assert.equal(textContent(diagram), kind.text, `{${name}} ${kind.file}`);
      assert.equal(attribute(diagram, "data-diagram-file"), kind.file);
      const link = findElement(html, (element) => hasClass(element, "myst-diagram-file") && element.tagName === "a");
      assert.equal(attribute(link!, "href"), kind.file);
      assert.ok(result.stage.dependencies.includes(path.join(docs, kind.file)), "a change of the file renders again");
      assert.deepEqual(messages(result), []);
      assert.equal(attribute(diagram, "data-plantuml-file"), kind.id === "plantuml" ? kind.file : undefined);
      assert.equal(attribute(diagram, "data-plantuml-base"), kind.id === "plantuml" ? path.join(docs, kind.file) : undefined);
      assert.equal(attribute(diagram, "data-myst-chart-kind"), kind.css === "vega" ? kind.id : undefined);
    }
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-020#S5
// @tests_req SwRS-MDOKFSTUDIO-DIAG-042#S1
test("a directive with a body draws the body, with the shared options on the diagram", async () => {
  for (const kind of KINDS) {
    const name = kind.directives[0]!;
    const { html, result } = await render(directive(name, "", ":alt: Some words\n:width: 40%", kind.text));
    const { diagram, figure } = assertCommonMarkup(html, kind);
    assert.equal(textContent(diagram), kind.text);
    assert.equal(attribute(diagram, "data-diagram-alt"), "Some words");
    assert.equal(attribute(diagram, "data-okf-width"), "40%");
    assert.equal(attribute(diagram, "data-diagram-file"), undefined);
    assert.equal(findElement(figure, (element) => hasClass(element, "myst-diagram-file")), undefined);
    assert.deepEqual(messages(result), []);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-034#S1
test("a figure takes the number, the caption, the identifier and the alignment of the shared options", async () => {
  for (const kind of KINDS) {
    const name = kind.directives[0]!;
    const text = directive(name, kind.file, ":align: right\n:caption: The caption\n:label: the-label")
      + `\nSee {numref}\`the-label\` and {ref}\`the-label\`.\n`;
    const { html, result } = await render(text);
    const { figure } = assertCommonMarkup(html, kind);
    assert.equal(attribute(figure, "id"), "the-label");
    assert.ok(hasClass(figure, "align-right"));
    const caption = findElement(figure, (element) => element.tagName === "figcaption")!;
    assert.match(textContent(caption), /The caption/u);
    assert.match(textContent(caption), /1/u, "the caption is numbered");
    assert.equal(findElements(html, (element) => element.tagName === "a" && attribute(element, "href") === "#the-label").length, 2);
    assert.deepEqual(messages(result), []);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-034#S2
test(":label: wins over its alias :name: with a warning, and the alias alone is the identifier", async () => {
  const both = await render(directive("mermaid", "a.mmd", ":name: by-name\n:label: by-label"));
  assert.equal(attribute(figures(both.html)[0]!, "id"), "by-label");
  assert.ok(messages(both.result).includes("The {mermaid} directive ignores :name: because :label: is given."));
  const alias = await render(directive("vega-lite", "c.vl.json", ":name: by-name"));
  assert.equal(attribute(figures(alias.html)[0]!, "id"), "by-name");
  assert.deepEqual(messages(alias.result), []);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-034#S2
test("an option the kind does not have warns and is ignored, on every kind", async () => {
  for (const kind of KINDS) {
    const name = kind.directives[0]!;
    const { result } = await render(directive(name, kind.file, ":class: wide"));
    assert.deepEqual(messages(result), [`The {${name}} directive has no :class: option; it is ignored.`]);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-033#S1
test("an image link to a diagram file alone in its paragraph is drawn, its text is the alternative", async () => {
  for (const kind of KINDS) {
    const { html, result, docs } = await render(`![The picture](${kind.file})\n`);
    const { diagram } = assertCommonMarkup(html, kind);
    assert.equal(textContent(diagram), kind.text);
    assert.equal(attribute(diagram, "data-diagram-alt"), "The picture");
    assert.equal(attribute(diagram, "data-diagram-file"), kind.file);
    assert.equal(attribute(diagram, "data-plantuml-base"), kind.id === "plantuml" ? path.join(docs, kind.file) : undefined);
    assert.ok(result.stage.dependencies.includes(path.join(docs, kind.file)));
    assert.deepEqual(messages(result), []);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-033#S2
test("an image link inside a sentence stays a link with the kind's warning; a plain .json image is untouched", async () => {
  for (const kind of KINDS) {
    const { html, result } = await render(`A sentence with ![inline](${kind.file}) in it.\n`);
    assert.equal(figures(html).length, 0);
    assert.deepEqual(messages(result), [`A ${kind.label} image link is drawn only when it is alone in its paragraph.`]);
  }
  const { html, result } = await render("![plain](d.json)\n", { "d.json": "{}" });
  assert.equal(diagrams(html).length, 0);
  assert.deepEqual(messages(result), []);
  const image = findElement(html, (element) => element.tagName === "img")!;
  assert.equal(attribute(image, "src"), "d.json");
  assert.equal(attribute(image, "alt"), "plain");
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-033#S2
test("a {figure} of a diagram file is one figure, an {image} of it takes the directive's markup", async () => {
  for (const kind of KINDS) {
    const { html } = await render(`\`\`\`{figure} ${kind.file}\n:align: right\n:label: fig-label\n\nThe caption text\n\`\`\`\n\n\`\`\`{image} ${kind.file}\n:alt: By image\n:width: 30%\n\`\`\`\n`);
    const all = figures(html);
    assert.equal(all.length, 2, `${kind.id}: one figure each, none inside another`);
    assert.ok(all.every((figure) => hasClass(figure, `myst-${kind.css}-figure`)));
    assert.equal(findElements(html, (element) => element.tagName === "figure" && findElements(element, (inner) => inner.tagName === "figure").length > 1).length, 0);
    assert.equal(attribute(all[0]!, "id"), "fig-label");
    assert.ok(hasClass(all[0]!, "align-right"));
    assert.match(textContent(findElement(all[0]!, (element) => element.tagName === "figcaption")!), /The caption text/u);
    const second = findElement(all[1]!, (element) => hasClass(element, "myst-diagram"))!;
    assert.equal(attribute(second, "data-diagram-alt"), "By image");
    assert.equal(attribute(second, "data-okf-width"), "30%");
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-035#S1
test("a file that is missing, absolute or not named gives the kind's message in the shared error layout", async () => {
  for (const kind of KINDS) {
    const name = kind.directives[0]!;
    const missing = `gone${kind.file.slice(kind.file.indexOf("."))}`;
    const cases: Array<[string, string]> = [
      [directive(name, missing), `${kind.label} file not found: ${missing}.`],
      [directive(name, `/abs/${kind.file}`), `${kind.label} file /abs/${kind.file} must be a relative path to a local file.`],
      [directive(name, ""), `The {${name}} directive needs a diagram file path or a diagram body.`],
      [`![x](${missing})\n`, `${kind.label} file not found: ${missing}.`],
    ];
    for (const [text, message] of cases) {
      const { html } = await render(text);
      const box = findElement(html, (element) => hasClass(element, "myst-diagram-file-error"))!;
      assert.ok(box, `${kind.id}: ${message}`);
      assert.ok(hasClass(box, `myst-${kind.css}-file-error`));
      const paragraph = findElement(box, (element) => hasClass(element, "myst-diagram-file-message"))!;
      assert.equal(textContent(paragraph), message);
      assert.equal(hasClass(paragraph, "myst-plantuml-error"), kind.id === "plantuml");
      assert.equal(diagrams(html).length, 0, "nothing for a renderer to draw");
    }
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-035#S2
test("a file created after a failed render is drawn by the next render, a changed file shows its new text", async () => {
  for (const kind of KINDS) {
    const workspace = workspaceWith({});
    const document = (): Parameters<typeof renderPreviewDocument>[0]["document"] => ({
      uri: { scheme: "file", fsPath: path.join(workspace.docs, "page.md") }, languageId: "markdown", version: 1,
      getText: () => directive(kind.directives[0]!, kind.file),
    });
    const run = () => renderPreviewDocument({
      files: createNodeFileSystem(), document: document(), workspaceRoot: workspace.workspaceRoot, requestId: 1,
      isWorkspaceTrusted: () => true, allowUntrusted: true, plantUmlEngine: "builtin",
    });
    const first = await run();
    assert.ok(first.stage.dependencies.includes(path.join(workspace.docs, kind.file)), "a missing file is watched for its creation");
    fs.writeFileSync(path.join(workspace.docs, kind.file), kind.text);
    assert.equal(textContent(diagrams(parseHtml((await run()).html))[0]!), kind.text);
    fs.writeFileSync(path.join(workspace.docs, kind.file), `${kind.text}\n`);
    assert.equal(textContent(diagrams(parseHtml((await run()).html))[0]!).trim(), kind.text.trim());
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-035#S1
test("a path that leaves the workspace is refused with the kind's message", async () => {
  const { html } = await render(directive("uml", "../outside.puml"), FILES);
  const message = findElement(html, (element) => hasClass(element, "myst-diagram-file-message"));
  assert.equal(textContent(message!), "PlantUML file not found: ../outside.puml.");
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-021#S4
test("a chart file's relative data is read next to the file and handed to the page with the chart", async () => {
  const files = {
    "charts/c.vl.json": '{"data":{"url":"rows.csv"},"mark":"bar"}',
    "charts/rows.csv": "a,b\n1,2\n",
    "rows.csv": "NOT,THIS\n",
  };
  for (const text of [directive("vega-lite", "charts/c.vl.json"), "![chart](charts/c.vl.json)\n"]) {
    const { html, result, docs } = await render(text, files);
    const chart = diagrams(html)[0]!;
    assert.deepEqual(JSON.parse(attribute(chart, "data-myst-chart-files")!), { "rows.csv": "a,b\n1,2\n" });
    assert.equal(attribute(chart, "data-myst-chart-errors"), undefined);
    assert.ok(result.stage.dependencies.includes(path.join(docs, "charts", "rows.csv")));
    assert.deepEqual(messages(result), []);
  }
  // A fence has no file of its own: its relative data is next to the document.
  const fenced = await render(fence(KINDS[2]!, '{"data":{"url":"rows.csv"},"mark":"bar"}'), files);
  assert.deepEqual(JSON.parse(attribute(diagrams(fenced.html)[0]!, "data-myst-chart-files")!), { "rows.csv": "NOT,THIS\n" });
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-021#S4
test("a chart of a file with a data file that is missing reports it with the chart, as a fence does", async () => {
  const { html, result } = await render(directive("vega", "c.vg.json"), { "c.vg.json": '{"data":{"url":"nope.csv"},"marks":[]}' });
  const errors = JSON.parse(attribute(diagrams(html)[0]!, "data-myst-chart-errors")!) as Record<string, string>;
  assert.deepEqual(Object.keys(errors), ["nope.csv"]);
  assert.ok(messages(result).includes("Chart data file not found: nope.csv."));
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-015#S8
test("a PlantUML file reached by a directive or an image link makes its path the base of its includes, and the base is allowed", async () => {
  const text = `${directive("uml", "a.puml")}\n![link](a.puml)\n\n${fence(KINDS[1]!, "A -> B")}`;
  const { html, result, docs } = await render(text);
  const bases = diagrams(html).map((element) => attribute(element, "data-plantuml-base"));
  assert.deepEqual(bases, [path.join(docs, "a.puml"), path.join(docs, "a.puml"), undefined]);
  assert.deepEqual([...new Set(result.stage.plantUmlBases)], [path.join(docs, "a.puml")], "the host serves an include from the link's base");
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-015#S8
test("a .puml image link alone, with no directive, writes the base of its includes and reports it in plantUmlBases", async () => {
  const { html, result, docs } = await render("![link](a.puml)\n");
  const bases = diagrams(html).map((element) => attribute(element, "data-plantuml-base"));
  assert.deepEqual(bases, [path.join(docs, "a.puml")]);
  assert.deepEqual([...result.stage.plantUmlBases], bases);
  assert.deepEqual([...result.stage.plantUmlBases], [path.join(docs, "a.puml")]);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-015#S8
test("a PlantUML diagram of an included document takes that document as the base of its includes", async () => {
  const files = { "sub/part.md": "```plantuml\n!include styles.puml\nA -> B\n```\n\n```{uml} inner.puml\n```\n", "sub/inner.puml": "@startuml\nX\n@enduml" };
  const { html, result, docs } = await render("```{include} sub/part.md\n```\n", files);
  const bases = diagrams(html).map((element) => attribute(element, "data-plantuml-base"));
  assert.deepEqual(bases, [path.join(docs, "sub", "part.md"), path.join(docs, "sub", "inner.puml")]);
  assert.deepEqual([...result.stage.plantUmlBases].sort(), [path.join(docs, "sub", "inner.puml"), path.join(docs, "sub", "part.md")].sort());
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-042#S3
test("a {mermaid} directive with a path, options and no body gives no diagnostic of the parser, at every parse site", async () => {
  const options = ":alt: Words\n:width: 40%\n:align: right\n:caption: Cap\n:label: map-label\n";
  const files = { ...FILES, "inc.md": `${directive("mermaid", "a.mmd", ":label: included-one")}` };
  const text = [
    directive("mermaid", "a.mmd", options),
    "```{include} inc.md\n```\n",
    "````{note}",
    directive("mermaid", "a.mmd", ":label: nested-one").trimEnd(),
    "````\n",
  ].join("\n");
  const { html, result } = await render(text, files);
  assert.deepEqual(messages(result), []);
  assert.deepEqual(figures(html).map((figure) => attribute(figure, "id")), ["map-label", "included-one", "nested-one"]);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-042#S2
test("a diagram written in a version admonition or a raw details block gets the common markup, for every kind", async () => {
  for (const kind of KINDS) {
    const name = kind.directives[0]!;
    const { html } = await render([
      "````{versionadded} 1.0",
      fence(kind, kind.text).trimEnd(),
      directive(name, "", ":alt: In box", kind.text).trimEnd(),
      "````",
      "",
      "{deprecated} 2.0",
      "",
      "````{deprecated} 2.0",
      directive(name, "", "", kind.text).trimEnd(),
      "````",
      "",
      "<details>",
      "<summary>More</summary>",
      "",
      fence(kind, kind.text),
      "</details>",
      "",
    ].join("\n"));
    const found = figures(html);
    assert.equal(found.length, 4, `${kind.id}: a fence and a body in each place`);
    for (const figure of found) {
      assert.ok(hasClass(figure, `myst-${kind.css}-figure`));
      const diagram = findElement(figure, (element) => hasClass(element, "myst-diagram"))!;
      assert.ok(hasClass(diagram, `myst-${kind.css}-diagram`));
      assert.equal(attribute(diagram, "data-diagram-kind"), kind.id);
      assert.equal(attribute(diagram, "data-myst-chart-kind"), kind.css === "vega" ? kind.id : undefined);
      assert.equal(textContent(diagram), kind.text);
    }
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-035#S1
test("a diagram file named in a version admonition says it could not be read, for the file forms", async () => {
  for (const kind of KINDS.filter((candidate) => candidate.id !== "vega")) {
    const { html } = await render(`\`\`\`\`{versionadded} 1.0\n${directive(kind.directives[0]!, kind.file)}\`\`\`\`\n`);
    const message = findElement(html, (element) => hasClass(element, "myst-diagram-file-message"));
    assert.equal(textContent(message!), `${kind.label} file ${kind.file} could not be read.`);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-028#S1
// @tests_req SwRS-MDOKFSTUDIO-DIAG-028#S3
test("each engine script is asked for by a figure of its kind, whatever its form; the two chart kinds share one script", async () => {
  const forms: Array<[string, (kind: ShippedKind) => string]> = [
    ["a fence", (kind) => fence(kind, kind.text)],
    ["a directive with a path", (kind) => directive(kind.directives[0]!, kind.file)],
    ["an image link", (kind) => `![x](${kind.file})\n`],
  ];
  for (const [form, write] of forms) {
    for (const kind of KINDS) {
      const { source } = await render(write(kind));
      const scripts = diagramScripts(source, { plantUmlRenderer: "builtin" });
      const expected = kind.css === "vega" ? "vegaPreview.js" : kind.id === "mermaid" ? "mermaidPreview.js" : "plantumlPreview.js";
      assert.deepEqual(scripts.map((script) => script.bundle), [expected], `${kind.id}, ${form}`);
      assert.equal(scripts[0]!.type, kind.id === "mermaid" ? "module" : "classic");
    }
  }
  const both = await render(`${fence(KINDS[2]!, KINDS[2]!.text)}\n${fence(KINDS[3]!, KINDS[3]!.text)}`);
  assert.deepEqual(diagramScripts(both.source, { plantUmlRenderer: "builtin" }).map((script) => script.bundle), ["vegaPreview.js"]);
  const none = await render("No diagram here.\n");
  assert.deepEqual(diagramScripts(none.source, { plantUmlRenderer: "builtin" }), []);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-028#S1
test("PlantUML's script is asked for only with the built-in renderer", async () => {
  const { source } = await render(fence(KINDS[1]!, KINDS[1]!.text));
  assert.deepEqual(diagramScripts(source, { plantUmlRenderer: "builtin" }).map((script) => script.bundle), ["plantumlPreview.js"]);
  assert.deepEqual(diagramScripts(source, { plantUmlRenderer: "jar" }), []);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-001#S2
test("an empty Mermaid fence still produces a figure with an empty diagram element", async () => {
  const { result, html } = await render("```mermaid\n```");
  const figure = findElement(html, (element) => hasClass(element, "myst-mermaid-figure"));
  assert.ok(figure, "the figure is produced");
  const diagram = findElement(figure, (element) => hasClass(element, "myst-mermaid-diagram"));
  assert.ok(diagram);
  assert.equal(textContent(diagram), "");
  assert.equal(result.diagnostics.length, 0);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-006#S2
test("a PlantUML body without a @startuml line is the diagram text as written", async () => {
  const body = "Alice -> Bob: hello\nBob --> Alice";
  const { html } = await render(`\`\`\`{plantuml}\n${body}\n\`\`\``);
  const diagram = findElement(html, (element) => hasClass(element, "myst-plantuml-diagram"));
  assert.ok(diagram);
  assert.equal(textContent(diagram), body);
});
