/**
 * The Excalidraw forms with the shipped kind (no fake kind): which written forms give a figure,
 * the shared options, the refusal texts and the plain images that stay plain images. The shared
 * pipeline itself is proved with a fake kind in `diagramFigures.test.ts`.
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { test } from "node:test";

import { diagramKinds } from "../../../src/core/render/diagramKinds";
import { attribute, findElement, findElements, hasClass, textContent, type HtmlDocument, type HtmlElement } from "./dom";
import { renderWithKinds, workspaceWith } from "./diagramKindFakes";

const SCENE = '{"type":"excalidraw","version":2,"elements":[]}';
const FILES = {
  "a.excalidraw": SCENE,
  "dir/b.excalidraw": '{"type":"excalidraw","version":2,"elements":[],"marker":"b"}',
  "sub/part.md": "```{excalidraw} inner.excalidraw\n```\n\n![inner link](inner.excalidraw)\n",
  "sub/inner.excalidraw": '{"type":"excalidraw","version":2,"elements":[],"marker":"inner"}',
  "a.excalidraw.svg": "<svg/>",
};

/** The shipped kinds, as the extension registers them. */
const render = (text: string, files: Readonly<Record<string, string>> = FILES) => renderWithKinds(text, { kinds: diagramKinds(), files });

const figures = (html: HtmlDocument): HtmlElement[] =>
  findElements(html, (element) => element.tagName === "figure" && hasClass(element, "myst-diagram-figure"));
const diagrams = (html: HtmlDocument): HtmlElement[] => findElements(html, (element) => hasClass(element, "myst-diagram"));
const fileErrors = (html: HtmlDocument): string[] =>
  findElements(html, (element) => hasClass(element, "myst-diagram-file-message")).map((element) => textContent(element));
const messages = (result: { diagnostics: readonly { message: string }[] }): string[] => result.diagnostics.map((diagnostic) => diagnostic.message);

// @tests_req SwRS-MDOKFSTUDIO-DIAG-130#S1
test("an excalidraw fence is a figure with the common markup, its scene as text and a JSON source panel", async () => {
  const { html, result } = await render(`# Page\n\n\`\`\`excalidraw\n${SCENE}\n\`\`\`\n`);
  const [figure] = figures(html);
  assert.ok(figure);
  assert.equal(hasClass(figure, "myst-excalidraw-figure"), true);
  assert.equal(attribute(figure, "data-line"), "3");
  assert.equal(attribute(figure, "data-end-line"), "5");
  const [diagram] = diagrams(html);
  assert.ok(diagram);
  assert.equal(hasClass(diagram, "myst-excalidraw-diagram"), true);
  assert.equal(attribute(diagram, "data-diagram-kind"), "excalidraw");
  assert.equal(attribute(diagram, "aria-label"), "Excalidraw diagram");
  assert.equal(attribute(diagram, "data-render-state"), undefined, "the host never writes the render state");
  assert.equal(textContent(diagram), SCENE);
  const source = findElement(html, (element) => hasClass(element, "myst-diagram-source"));
  assert.ok(source);
  assert.equal(findElement(source, (element) => element.tagName === "code" && hasClass(element, "language-json")) !== undefined, true);
  assert.deepEqual(messages(result), []);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-130#S1
// @tests_req SwRS-MDOKFSTUDIO-DIAG-134#S1
test("an {excalidraw} directive takes its scene from its body or from a file, and the file is a dependency", async () => {
  const { html, result, workspace } = await render(`\`\`\`{excalidraw}\n${SCENE}\n\`\`\`\n\n\`\`\`{excalidraw} dir/b.excalidraw\n\`\`\`\n`);
  assert.equal(figures(html).length, 2);
  const [body, file] = diagrams(html);
  assert.equal(textContent(body!), SCENE);
  assert.match(textContent(file!), /"marker":"b"/u);
  assert.equal(attribute(file!, "data-diagram-file"), "dir/b.excalidraw");
  assert.equal(attribute(body!, "data-diagram-file"), undefined);
  const link = findElement(figures(html)[1]!, (element) => hasClass(element, "myst-diagram-file"));
  assert.equal(attribute(link!, "href"), "dir/b.excalidraw");
  assert.deepEqual([...result.stage.dependencies], [path.join(workspace.docs, "dir", "b.excalidraw")]);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-134#S2
test("an image link to a .excalidraw file alone in its paragraph is drawn, with the link text as its alternative", async () => {
  const { html, result } = await render("![The architecture](a.excalidraw)\n");
  const [figure] = figures(html);
  assert.ok(figure);
  assert.equal(hasClass(figure, "myst-excalidraw-figure"), true);
  assert.equal(attribute(diagrams(html)[0]!, "data-diagram-alt"), "The architecture");
  assert.equal(findElements(html, (element) => element.tagName === "img").length, 0, "no plain image is left");
  assert.deepEqual(messages(result), []);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-134#S2
test("an image link to a .excalidraw file inside a sentence stays a link and warns once, whatever the number of links", async () => {
  const { html, result } = await render("A sentence with ![inline](a.excalidraw) inside, and ![again](dir/b.excalidraw) too.\n");
  assert.equal(figures(html).length, 0);
  assert.equal(findElements(html, (element) => element.tagName === "a" && attribute(element, "href") === "a.excalidraw").length, 1);
  assert.deepEqual(messages(result), [
    "An Excalidraw image link is drawn only when it is alone in its paragraph.",
    "An Excalidraw image link is drawn only when it is alone in its paragraph.",
  ]);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-134#S2
test(".excalidraw.svg and .excalidraw.png are plain images, exactly as they render without the kind", async () => {
  const text = "![svg](a.excalidraw.svg)\n\n![png](dir/b.excalidraw.png)\n\n![sized](a.excalidraw.svg){width=50%}\n";
  const base = await renderWithKinds(text, { kinds: [], files: FILES });
  const withKind = await render(text);
  assert.equal(figures(withKind.html).length, 0);
  assert.equal(withKind.result.html, base.result.html);
  assert.deepEqual(messages(withKind.result), messages(base.result));
  assert.deepEqual(findElements(withKind.html, (element) => element.tagName === "img").map((element) => attribute(element, "src")), [
    "a.excalidraw.svg", "dir/b.excalidraw.png", "a.excalidraw.svg",
  ]);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-135#S1
test("a {figure} of an Excalidraw file is one figure with its number, caption, identifier, alignment and width", async () => {
  const { html } = await render("```{figure} dir/b.excalidraw\n:align: right\n:name: fig-b\n:width: 40%\n:alt: The alternative\n\nCaption of b\n```\n\nSee {numref}`fig-b`.\n");
  const all = figures(html);
  assert.equal(all.length, 1, "no figure in a figure");
  const [figure] = all;
  assert.equal(attribute(figure!, "id"), "fig-b");
  assert.equal(hasClass(figure!, "align-right"), true);
  assert.equal(hasClass(figure!, "myst-excalidraw-figure"), true);
  assert.match(textContent(findElement(figure!, (element) => element.tagName === "figcaption")!), /^Figure 1Caption of b$/u);
  const [diagram] = diagrams(html);
  assert.equal(attribute(diagram!, "data-okf-width"), "40%");
  assert.equal(attribute(diagram!, "data-diagram-alt"), "The alternative");
  const reference = findElement(html, (element) => element.tagName === "a" && attribute(element, "href") === "#fig-b");
  assert.ok(reference, "the reference resolves to the label");
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-135#S1
test("an {image} of an Excalidraw file gives its figure its identifier and alignment, without a number", async () => {
  const { html } = await render("```{image} a.excalidraw\n:name: img-1\n:align: center\n```\n");
  const [figure] = figures(html);
  assert.equal(attribute(figure!, "id"), "img-1");
  assert.equal(hasClass(figure!, "align-center"), true);
  assert.equal(findElement(figure!, (element) => element.tagName === "figcaption"), undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-135#S1
test("the shared options of an {excalidraw} directive reach its figure: alt, width, align, caption, label and name", async () => {
  const { html, result } = await render([
    "```{excalidraw} a.excalidraw",
    ":alt: A drawing",
    ":width: 50%",
    ":align: left",
    ":caption: A *caption*",
    ":label: fig-d",
    "```",
    "",
    "Look at {numref}`fig-d` and {ref}`fig-d`.",
    "",
    "```{excalidraw} dir/b.excalidraw",
    ":name: via-name",
    "```",
    "",
  ].join("\n"));
  const [first, second] = figures(html);
  assert.equal(attribute(first!, "id"), "fig-d");
  assert.equal(hasClass(first!, "align-left"), true);
  assert.equal(textContent(findElement(first!, (element) => element.tagName === "figcaption")!), "Figure 1A caption");
  const [diagram] = diagrams(html);
  assert.equal(attribute(diagram!, "data-diagram-alt"), "A drawing");
  assert.equal(attribute(diagram!, "data-okf-width"), "50%");
  assert.equal(attribute(second!, "id"), "via-name", ":name: is the alias of :label:");
  assert.equal(findElements(html, (element) => element.tagName === "a" && attribute(element, "href") === "#fig-d").length, 2);
  assert.deepEqual(messages(result), []);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-135#S2
test("an option the {excalidraw} directive does not have warns and is ignored, and :label: wins over :name:", async () => {
  const { html, result } = await render("```{excalidraw} a.excalidraw\n:unknown: x\n:style: bold\n:align: middle\n:label: l1\n:name: n1\n```\n");
  const [figure] = figures(html);
  assert.equal(attribute(figure!, "id"), "l1");
  assert.equal(attribute(diagrams(html)[0]!, "data-diagram-options"), undefined, "the kind has no option of its own");
  assert.deepEqual(messages(result).filter((message) => message.startsWith("The {excalidraw}")), [
    "The {excalidraw} directive has no :unknown: option; it is ignored.",
    "The {excalidraw} directive has no :style: option; it is ignored.",
    'The {excalidraw} directive does not allow "middle" for :align:; it is ignored.',
    "The {excalidraw} directive ignores :name: because :label: is given.",
  ]);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-130#S2
test("a drawing written in an admonition or in a raw details block is drawn, and its file there says it could not be read", async () => {
  const { html } = await render([
    ":::{note}",
    "```excalidraw",
    SCENE,
    "```",
    ":::",
    "",
    "<details><summary>More</summary>",
    "",
    "```excalidraw",
    SCENE,
    "```",
    "",
    "</details>",
    "",
  ].join("\n"));
  assert.equal(figures(html).length, 2);
  assert.deepEqual(fileErrors(html), []);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-136#S1
test("a file that is missing or refused, an absolute path and an empty directive give the Excalidraw texts", async () => {
  const workspace = workspaceWith({});
  const absolute = path.join(workspace.docs, "a.excalidraw");
  const { html, result } = await renderWithKinds([
    "```{excalidraw} missing.excalidraw",
    "```",
    "",
    "```{excalidraw} ../../outside.excalidraw",
    "```",
    "",
    "```{excalidraw} https://example.com/a.excalidraw",
    "```",
    "",
    "```{excalidraw}",
    "```",
    "",
    `\`\`\`{excalidraw} ${absolute}`,
    "```",
    "",
    "![gone](gone.excalidraw)",
    "",
  ].join("\n"), { kinds: diagramKinds(), workspace });
  assert.equal(figures(html).length, 0);
  assert.deepEqual(fileErrors(html), [
    "Excalidraw file not found: missing.excalidraw.",
    "Excalidraw file ../../outside.excalidraw is outside the folders the preview reads (the workspace, or only the document's folder in Restricted Mode).",
    "Excalidraw file https://example.com/a.excalidraw must be a relative path to a local file.",
    "The {excalidraw} directive needs a diagram file path or a diagram body.",
    `Excalidraw file ${absolute} must be a relative path to a local file.`,
    "Excalidraw file not found: gone.excalidraw.",
  ]);
  assert.equal(messages(result).filter((message) => /^Excalidraw file not found/u.test(message)).length, 2);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-136#S2
test("an Excalidraw file created after a failed render is drawn by the next render, and a changed file shows its new text", async () => {
  const workspace = workspaceWith({});
  const text = ["```{excalidraw} late.excalidraw", "```", ""].join("\n");
  const first = await renderWithKinds(text, { kinds: diagramKinds(), workspace });
  assert.equal(diagrams(first.html).length, 0);
  assert.deepEqual(fileErrors(first.html), ["Excalidraw file not found: late.excalidraw."]);
  assert.deepEqual([...first.result.stage.dependencies], [path.join(workspace.docs, "late.excalidraw")], "the missing file is watched");
  fs.writeFileSync(path.join(workspace.docs, "late.excalidraw"), '{"type":"excalidraw","version":2,"elements":[],"marker":"one"}');
  const second = await renderWithKinds(text, { kinds: diagramKinds(), workspace });
  assert.deepEqual(fileErrors(second.html), []);
  assert.match(textContent(diagrams(second.html)[0]!), /"marker":"one"/u);
  fs.writeFileSync(path.join(workspace.docs, "late.excalidraw"), '{"type":"excalidraw","version":2,"elements":[],"marker":"two"}');
  const third = await renderWithKinds(text, { kinds: diagramKinds(), workspace });
  assert.match(textContent(diagrams(third.html)[0]!), /"marker":"two"/u);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-134#S3
test("the file of a drawing in an included document is read next to that document, and its link names that same file", async () => {
  const { html, result, workspace } = await render("# Main\n\n```{include} sub/part.md\n```\n");
  assert.deepEqual(diagrams(html).map((element) => /"marker":"(\w+)"/u.exec(textContent(element))?.[1]), ["inner", "inner"]);
  assert.ok([...result.stage.dependencies].includes(path.join(workspace.docs, "sub", "inner.excalidraw")));
  const hrefs = findElements(html, (element) => hasClass(element, "myst-diagram-file")).map((element) => attribute(element, "href"));
  assert.deepEqual(hrefs, ["sub/inner.excalidraw", "sub/inner.excalidraw"], "the link resolves, from the main document, to the file the text came from");
});
