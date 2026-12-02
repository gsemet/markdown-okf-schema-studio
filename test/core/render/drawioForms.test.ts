/**
 * The draw.io forms with the shipped kind (no fake kind): which written forms give a figure, the
 * `:page:` option, the refusal texts and the files that stay plain images or plain links. The
 * shared pipeline itself is proved with a fake kind in `diagramFigures.test.ts`.
 */
import * as assert from "node:assert/strict";
import * as path from "node:path";
import { test } from "node:test";

import { diagramKinds } from "../../../src/core/render/diagramKinds";
import { attribute, findElement, findElements, hasClass, textContent, type HtmlDocument, type HtmlElement } from "./dom";
import { renderWithKinds, workspaceWith } from "./diagramKindFakes";

const MODEL = '<mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/></root></mxGraphModel>';
const FILE = `<mxfile><diagram name="One" id="1">${MODEL}</diagram><diagram name="Two" id="2">${MODEL}</diagram></mxfile>`;
const FILES = {
  "a.drawio": FILE,
  "dir/b.drawio": `<mxfile><diagram name="B" id="b">${MODEL}</diagram></mxfile>`,
  "a.drawio.svg": "<svg/>",
  "a.dio": FILE,
};

/** The shipped kinds, as the extension registers them. */
const render = (text: string, files: Readonly<Record<string, string>> = FILES) => renderWithKinds(text, { kinds: diagramKinds(), files });

const figures = (html: HtmlDocument): HtmlElement[] =>
  findElements(html, (element) => element.tagName === "figure" && hasClass(element, "myst-diagram-figure"));
const diagrams = (html: HtmlDocument): HtmlElement[] => findElements(html, (element) => hasClass(element, "myst-diagram"));
const fileErrors = (html: HtmlDocument): string[] =>
  findElements(html, (element) => hasClass(element, "myst-diagram-file-message")).map((element) => textContent(element));
const messages = (result: { diagnostics: readonly { message: string }[] }): string[] => result.diagnostics.map((diagnostic) => diagnostic.message);

// @tests_req SwRS-MDOKFSTUDIO-DIAG-138#S1
test("a drawio fence is a figure with the common markup, its XML as text and an XML source panel", async () => {
  const { html, result } = await render(`# Page\n\n\`\`\`drawio\n${MODEL}\n\`\`\`\n`);
  const [figure] = figures(html);
  assert.ok(figure);
  assert.equal(hasClass(figure, "myst-drawio-figure"), true);
  assert.equal(attribute(figure, "data-line"), "3");
  assert.equal(attribute(figure, "data-end-line"), "5");
  const [diagram] = diagrams(html);
  assert.ok(diagram);
  assert.equal(hasClass(diagram, "myst-drawio-diagram"), true);
  assert.equal(attribute(diagram, "data-diagram-kind"), "drawio");
  assert.equal(attribute(diagram, "aria-label"), "draw.io diagram");
  assert.equal(attribute(diagram, "data-render-state"), undefined, "the host never writes the render state");
  assert.equal(attribute(diagram, "data-diagram-options"), undefined, "a fence has no option and shows the first page");
  assert.equal(textContent(diagram), MODEL);
  const source = findElement(html, (element) => hasClass(element, "myst-diagram-source"));
  assert.ok(source);
  assert.equal(findElement(source, (element) => element.tagName === "code" && hasClass(element, "language-xml")) !== undefined, true);
  assert.deepEqual(messages(result), []);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-138#S1
// @tests_req SwRS-MDOKFSTUDIO-DIAG-134#S1
test("a {drawio} directive takes its diagram from its body or from a file, and the file is a dependency", async () => {
  const { html, result, workspace } = await render(`\`\`\`{drawio}\n${MODEL}\n\`\`\`\n\n\`\`\`{drawio} dir/b.drawio\n\`\`\`\n`);
  assert.equal(figures(html).length, 2);
  const [body, file] = diagrams(html);
  assert.equal(textContent(body!), MODEL);
  assert.match(textContent(file!), /name="B"/u);
  assert.equal(attribute(file!, "data-diagram-file"), "dir/b.drawio");
  assert.equal(attribute(body!, "data-diagram-file"), undefined);
  const link = findElement(figures(html)[1]!, (element) => hasClass(element, "myst-diagram-file"));
  assert.equal(attribute(link!, "href"), "dir/b.drawio");
  assert.deepEqual([...result.stage.dependencies], [path.join(workspace.docs, "dir", "b.drawio")]);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-134#S2
test("an image link to a .drawio file alone in its paragraph is drawn, with the link text as its alternative", async () => {
  const { html, result } = await render("![The flow](a.drawio)\n");
  const [figure] = figures(html);
  assert.ok(figure);
  assert.equal(hasClass(figure, "myst-drawio-figure"), true);
  assert.equal(attribute(diagrams(html)[0]!, "data-diagram-alt"), "The flow");
  assert.equal(findElements(html, (element) => element.tagName === "img").length, 0, "no plain image is left");
  assert.deepEqual(messages(result), []);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-134#S2
test("an image link to a .drawio file inside a sentence stays a link and warns, once per link", async () => {
  const { html, result } = await render("A sentence with ![inline](a.drawio) inside, and ![again](dir/b.drawio) too.\n");
  assert.equal(figures(html).length, 0);
  assert.equal(findElements(html, (element) => element.tagName === "a" && attribute(element, "href") === "a.drawio").length, 1);
  assert.deepEqual(messages(result), [
    "A draw.io image link is drawn only when it is alone in its paragraph.",
    "A draw.io image link is drawn only when it is alone in its paragraph.",
  ]);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-134#S2
test(".drawio.svg and .drawio.png are plain images, exactly as without the kind, and .dio stays a plain link", async () => {
  const text = "![svg](a.drawio.svg)\n\n![png](dir/b.drawio.png)\n\n![sized](a.drawio.svg){width=50%}\n\n![dio](a.dio)\n";
  const base = await renderWithKinds(text, { kinds: [], files: FILES });
  const withKind = await render(text);
  assert.equal(figures(withKind.html).length, 0);
  assert.equal(withKind.result.html, base.result.html);
  assert.deepEqual(messages(withKind.result), messages(base.result));
  assert.deepEqual(findElements(withKind.html, (element) => element.tagName === "img").map((element) => attribute(element, "src")), [
    "a.drawio.svg", "dir/b.drawio.png", "a.drawio.svg", "a.dio",
  ]);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-134#S2
test("a {figure} and an {image} of a draw.io file are one figure each, with the shared options of the base", async () => {
  const { html } = await render("```{figure} dir/b.drawio\n:align: right\n:name: fig-b\n:width: 40%\n\nCaption of b\n```\n\n```{image} a.drawio\n:name: img-1\n```\n");
  const [figure, image] = figures(html);
  assert.equal(figures(html).length, 2, "no figure in a figure");
  assert.equal(attribute(figure!, "id"), "fig-b");
  assert.equal(hasClass(figure!, "align-right"), true);
  assert.match(textContent(findElement(figure!, (element) => element.tagName === "figcaption")!), /^Figure 1Caption of b$/u);
  assert.equal(attribute(diagrams(html)[0]!, "data-okf-width"), "40%");
  assert.equal(attribute(image!, "id"), "img-1");
  assert.equal(findElement(image!, (element) => element.tagName === "figcaption"), undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-135#S1
// @tests_req SwRS-MDOKFSTUDIO-DIAG-141#S2
test("the :page: option of a {drawio} directive is kept as written, by name or by number, next to the shared options", async () => {
  const { html, result } = await render([
    "```{drawio} a.drawio",
    ":page: Two",
    ":alt: The second page",
    ":caption: A *caption*",
    ":label: fig-two",
    "```",
    "",
    "```{drawio} a.drawio",
    ":page: 2",
    ":align: right",
    ":width: 40%",
    "```",
    "",
    "```{drawio} a.drawio",
    "```",
    "",
  ].join("\n"));
  const [named, numbered, first] = diagrams(html);
  assert.deepEqual(JSON.parse(attribute(named!, "data-diagram-options") ?? "null"), { page: "Two" });
  assert.deepEqual(JSON.parse(attribute(numbered!, "data-diagram-options") ?? "null"), { page: "2" });
  assert.equal(attribute(first!, "data-diagram-options"), undefined, "no :page: shows the first page");
  assert.equal(attribute(named!, "data-diagram-alt"), "The second page");
  assert.equal(attribute(figures(html)[0]!, "id"), "fig-two");
  assert.equal(hasClass(figures(html)[1]!, "align-right"), true);
  assert.deepEqual(messages(result), []);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-135#S2
test("an empty :page: of a {drawio} directive warns and is ignored, in the body form and the option form", async () => {
  const { html, result } = await render(["```{drawio} a.drawio", ":page:", "```", "", "```{drawio} a.drawio", ":page:   ", ":alt: Kept", "```", ""].join("\n"));
  const [bare, spaced] = diagrams(html);
  assert.equal(attribute(bare!, "data-diagram-options"), undefined, "an empty :page: is dropped, the first page shows");
  assert.equal(attribute(spaced!, "data-diagram-options"), undefined);
  assert.equal(attribute(spaced!, "data-diagram-alt"), "Kept", "the other options still apply");
  assert.deepEqual(
    messages(result).filter((message) => message.startsWith("The {drawio}")),
    ['The {drawio} directive does not allow "" for :page:; it is ignored.', 'The {drawio} directive does not allow "" for :page:; it is ignored.'],
  );
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-135#S2
// @tests_req SwRS-MDOKFSTUDIO-DIAG-141#S2
test("a {figure} and an {image} take no :page: (the first page shows) and an unknown option of {drawio} warns", async () => {
  const { html, result } = await render("```{figure} a.drawio\n:page: Two\n```\n\n```{drawio} a.drawio\n:sheet: Two\n```\n");
  assert.equal(attribute(diagrams(html)[0]!, "data-diagram-options"), undefined, "a {figure} shows the first page");
  assert.equal(attribute(diagrams(html)[1]!, "data-diagram-options"), undefined);
  assert.deepEqual(messages(result).filter((message) => message.startsWith("The {drawio}")), ["The {drawio} directive has no :sheet: option; it is ignored."]);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-136#S1
test("a file that is missing, refused or an empty directive give the draw.io texts", async () => {
  const workspace = workspaceWith({});
  const absolute = path.join(workspace.docs, "a.drawio");
  const { html, result } = await renderWithKinds([
    "```{drawio} missing.drawio",
    "```",
    "",
    "```{drawio} ../../outside.drawio",
    "```",
    "",
    "```{drawio} https://example.com/a.drawio",
    "```",
    "",
    "```{drawio}",
    "```",
    "",
    `\`\`\`{drawio} ${absolute}`,
    "```",
    "",
    "![gone](gone.drawio)",
    "",
  ].join("\n"), { kinds: diagramKinds(), workspace });
  assert.equal(figures(html).length, 0);
  assert.deepEqual(fileErrors(html), [
    "draw.io file not found: missing.drawio.",
    "draw.io file ../../outside.drawio is outside the folders the preview reads (the workspace, or only the document's folder in Restricted Mode).",
    "draw.io file https://example.com/a.drawio must be a relative path to a local file.",
    "The {drawio} directive needs a diagram file path or a diagram body.",
    `draw.io file ${absolute} must be a relative path to a local file.`,
    "draw.io file not found: gone.drawio.",
  ]);
  assert.equal(messages(result).filter((message) => /^draw\.io file not found/u.test(message)).length, 2);
});
