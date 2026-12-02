/**
 * The figure the common renderer writes for a registered diagram kind, proved with a fake kind
 * (`diagramKindFakes.ts`): the fence, the directive and the image forms, the options, the
 * refusals, and where a diagram may stand.
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { test } from "node:test";

import { needsSymlinks } from "../../shared/symlinks";
import { attribute, findElement, findElements, hasClass, textContent, type HtmlDocument, type HtmlElement } from "./dom";
import { renderWithKinds, SKETCH_KIND, workspaceWith } from "./diagramKindFakes";

const figures = (html: HtmlDocument): HtmlElement[] =>
  findElements(html, (element) => element.tagName === "figure" && hasClass(element, "myst-diagram-figure"));
const diagrams = (html: HtmlDocument): HtmlElement[] => findElements(html, (element) => hasClass(element, "myst-diagram"));
const fileErrors = (html: HtmlDocument): string[] =>
  findElements(html, (element) => hasClass(element, "myst-diagram-file-message")).map((element) => textContent(element));
const messages = (result: { diagnostics: readonly { message: string }[] }): string[] =>
  result.diagnostics.map((diagnostic) => diagnostic.message);

const FILES = { "a.sketch": '{"k":1}', "dir/b.sketch": "B", "sub/part.md": "```{sketch} inner.sketch\n```\n", "sub/inner.sketch": "INNER" };

test("a code block of a registered language is a figure with the common markup and a source panel", async () => {
  const { html } = await renderWithKinds("# Page\n\n```sketch\n{\"inline\": true}\n```\n");
  const [figure] = figures(html);
  assert.ok(figure);
  assert.equal(hasClass(figure, "myst-sketch-figure"), true);
  assert.equal(attribute(figure, "data-line"), "3");
  assert.equal(attribute(figure, "data-end-line"), "5");
  const [diagram] = diagrams(html);
  assert.ok(diagram);
  assert.equal(hasClass(diagram, "myst-sketch-diagram"), true);
  assert.equal(attribute(diagram, "data-diagram-kind"), "sketch");
  assert.equal(attribute(diagram, "aria-label"), "Sketch diagram");
  assert.equal(attribute(diagram, "data-render-state"), undefined, "the host never writes the render state");
  assert.equal(textContent(diagram), '{"inline": true}');
  const source = findElement(html, (element) => hasClass(element, "myst-diagram-source"));
  assert.ok(source);
  assert.equal(hasClass(source, "myst-sketch-source"), true);
  assert.equal(textContent(findElement(source, (element) => element.tagName === "summary")!), "Diagram source");
  assert.equal(findElement(source, (element) => element.tagName === "code" && hasClass(element, "language-json")) !== undefined, true);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-135#S1
test("a diagram directive with a body gives a figure with the shared options", async () => {
  const { html } = await renderWithKinds([
    "```{sketch}",
    ":style: bold",
    ":width: 50%",
    ":align: right",
    ":alt: A drawing",
    ":caption: A *caption*",
    ":label: fig-a",
    "",
    "body text",
    "```",
    "",
    "Look at {numref}`fig-a`.",
    "",
  ].join("\n"));
  const [figure] = figures(html);
  assert.ok(figure);
  assert.equal(attribute(figure, "id"), "fig-a");
  assert.equal(hasClass(figure, "align-right"), true);
  const [diagram] = diagrams(html);
  assert.ok(diagram);
  assert.equal(textContent(diagram), "body text");
  assert.equal(attribute(diagram, "data-okf-width"), "50%");
  assert.equal(attribute(diagram, "data-diagram-alt"), "A drawing");
  assert.deepEqual(JSON.parse(attribute(diagram, "data-diagram-options") ?? "null"), { style: "bold" });
  const caption = findElement(figure, (element) => element.tagName === "figcaption");
  assert.ok(caption);
  assert.match(textContent(caption), /^Figure 1A caption$/u);
  assert.equal(findElement(caption, (element) => element.tagName === "em") !== undefined, true);
  const reference = findElement(html, (element) => element.tagName === "a" && attribute(element, "href") === "#fig-a");
  assert.equal(textContent(reference!), "Figure 1");
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-134#S1
test("a diagram directive with a path reads the file and links the diagram to it", async () => {
  const { html, result, workspace } = await renderWithKinds("```{sketch} dir/b.sketch\n```\n", { files: FILES });
  const [figure] = figures(html);
  assert.ok(figure);
  const link = findElement(figure, (element) => hasClass(element, "myst-diagram-file"));
  assert.ok(link);
  assert.equal(link.tagName, "a");
  assert.equal(attribute(link, "href"), "dir/b.sketch");
  const [diagram] = diagrams(html);
  assert.equal(textContent(diagram!), "B");
  assert.equal(attribute(diagram!, "data-diagram-file"), "dir/b.sketch");
  assert.ok(findElement(figure, (element) => hasClass(element, "myst-diagram-source")), "the source panel follows the link");
  assert.deepEqual([...result.stage.dependencies], [path.join(workspace.docs, "dir", "b.sketch")]);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-134#S1
// @tests_req SwRS-MDOKFSTUDIO-DIAG-134#S2
test("a diagram image link that is alone in its paragraph is drawn, its text is the alternative", async () => {
  const { html } = await renderWithKinds("![the sketch](a.sketch)\n", { files: FILES });
  const [figure] = figures(html);
  assert.ok(figure);
  assert.equal(attribute(figure, "data-line"), "1");
  const [diagram] = diagrams(html);
  assert.equal(attribute(diagram!, "data-diagram-alt"), "the sketch");
  assert.equal(textContent(diagram!), '{"k":1}');
  assert.equal(attribute(findElement(figure, (element) => hasClass(element, "myst-diagram-file"))!, "href"), "a.sketch");
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-134#S2
test("a diagram image link inside a sentence, a plain image suffix and a remote URL stay as they are", async () => {
  const { html, result } = await renderWithKinds(
    "A sentence with ![inline](a.sketch) inside.\n\n![plain](a.plain.sketch)\n\n![remote](https://example.com/a.sketch)\n\n"
      + "| a |\n|---|\n| ![cell](a.sketch) |\n",
    { files: FILES },
  );
  assert.equal(figures(html).length, 0);
  const link = findElement(html, (element) => element.tagName === "a" && attribute(element, "href") === "a.sketch");
  assert.equal(textContent(link!), "inline");
  assert.deepEqual(findElements(html, (element) => element.tagName === "img").map((element) => attribute(element, "src")), [
    "a.plain.sketch",
    "https://example.com/a.sketch",
  ]);
  assert.equal(messages(result).filter((message) => /image link is drawn only when it is alone in its paragraph/u.test(message)).length, 2);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-134#S2
test("a {figure} of a diagram file is one figure with its number, caption, identifier and alignment", async () => {
  const { html } = await renderWithKinds("```{figure} dir/b.sketch\n:align: right\n:name: fig-b\n\nCaption of b\n```\n", { files: FILES });
  const all = figures(html);
  assert.equal(all.length, 1, "no figure in a figure");
  const [figure] = all;
  assert.equal(attribute(figure!, "id"), "fig-b");
  assert.equal(hasClass(figure!, "align-right"), true);
  assert.equal(hasClass(figure!, "myst-sketch-figure"), true);
  assert.match(textContent(findElement(figure!, (element) => element.tagName === "figcaption")!), /^Figure 1Caption of b$/u);
  assert.equal(textContent(diagrams(html)[0]!), "B");
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-134#S2
test("an {image} of a diagram file is a figure with its identifier and alignment, without a number", async () => {
  const { html } = await renderWithKinds("```{image} a.sketch\n:name: img-1\n:align: center\n```\n", { files: FILES });
  const [figure] = figures(html);
  assert.equal(attribute(figure!, "id"), "img-1");
  assert.equal(hasClass(figure!, "align-center"), true);
  assert.equal(findElement(figure!, (element) => element.tagName === "figcaption"), undefined);
});

test("a diagram written in a version admonition or in a raw details block is drawn", async () => {
  const { html } = await renderWithKinds([
    "````{versionadded} 1.0",
    "```sketch",
    "inside",
    "```",
    "````",
    "",
    "<details>",
    "<summary>More</summary>",
    "",
    "```sketch",
    "raw inside",
    "```",
    "",
    "</details>",
    "",
    "<details>",
    "<summary>One block</summary>",
    "```sketch",
    "x",
    "```",
    "</details>",
    "",
  ].join("\n"));
  assert.deepEqual(diagrams(html).map((element) => textContent(element)), ["inside", "raw inside", "x"]);
  const aside = findElement(html, (element) => element.tagName === "aside");
  assert.ok(findElement(aside!, (element) => hasClass(element, "myst-diagram-figure")));
  assert.equal(findElements(html, (element) => element.tagName === "details" && !hasClass(element, "myst-diagram-source")).length, 2);
});

test("a diagram file named in a version admonition says it could not be read", async () => {
  const { html } = await renderWithKinds("````{versionadded} 1.0\n```{sketch} a.sketch\n```\n````\n", { files: FILES });
  assert.deepEqual(fileErrors(html), ["Sketch file a.sketch could not be read."]);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-135#S2
test("a directive option it does not know, or a value it does not allow, warns and is ignored", async () => {
  const { html, result } = await renderWithKinds([
    "```{sketch}",
    ":unknown: x",
    ":style: wrong",
    ":align: middle",
    ":label: l1",
    ":name: n1",
    "",
    "body",
    "```",
    "",
  ].join("\n"));
  const [figure] = figures(html);
  assert.equal(attribute(figure!, "id"), "l1", ":label: wins over :name:");
  assert.equal(attribute(diagrams(html)[0]!, "data-diagram-options"), undefined);
  assert.equal(/align-/u.test(attribute(figure!, "class") ?? ""), false);
  assert.deepEqual(messages(result).filter((message) => message.startsWith("The {sketch}")), [
    "The {sketch} directive has no :unknown: option; it is ignored.",
    'The {sketch} directive does not allow "wrong" for :style:; it is ignored.',
    'The {sketch} directive does not allow "middle" for :align:; it is ignored.',
    "The {sketch} directive ignores :name: because :label: is given.",
  ]);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-135#S2
test("a kind's own option with no `values`, written with no value, warns and is dropped; one with `values` is checked against them", async () => {
  const { html, result } = await renderWithKinds("```{sketch} a.sketch\n:page:\n:style:\n```\n", { files: FILES });
  assert.equal(attribute(diagrams(html)[0]!, "data-diagram-options"), undefined);
  assert.deepEqual(messages(result).filter((message) => message.startsWith("The {sketch}")), [
    'The {sketch} directive does not allow "" for :page:; it is ignored.',
    'The {sketch} directive does not allow "true" for :style:; it is ignored.',
  ]);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-135#S1
test("a kind's own option with free values is kept, as the shared :name: alias is the figure's identifier", async () => {
  const { html } = await renderWithKinds("```{sketch} a.sketch\n:page: 2\n:name: via-name\n```\n", { files: FILES });
  assert.deepEqual(JSON.parse(attribute(diagrams(html)[0]!, "data-diagram-options") ?? "null"), { page: "2" });
  assert.equal(attribute(figures(html)[0]!, "id"), "via-name");
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-136#S1
test("a diagram file that is missing, refused or unreadable is replaced by the message, with one warning", async () => {
  const { html, result, workspace } = await renderWithKinds([
    "```{sketch} missing.sketch",
    "```",
    "",
    "```{sketch} ../../outside.sketch",
    "```",
    "",
    "```{sketch} https://example.com/a.sketch",
    "```",
    "",
    "```{sketch}",
    "```",
    "",
  ].join("\n"), { files: FILES });
  assert.equal(figures(html).length, 0);
  assert.deepEqual(fileErrors(html), [
    "Sketch file not found: missing.sketch.",
    "Sketch file ../../outside.sketch is outside the folders the preview reads "
      + "(the workspace, or only the document's folder in Restricted Mode).",
    "Sketch file https://example.com/a.sketch must be a relative path to a local file.",
    "The {sketch} directive needs a diagram file path or a diagram body.",
  ]);
  assert.equal(messages(result).filter((message) => /^Sketch file not found/u.test(message)).length, 1);
  assert.deepEqual([...result.stage.dependencies], [path.join(workspace.docs, "missing.sketch")], "a missing file is watched, a refused one is not");
  const messageParagraph = findElement(html, (element) => hasClass(element, "myst-diagram-file-error"));
  assert.equal(hasClass(messageParagraph!, "myst-sketch-file-error"), true);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-136#S1
test("an absolute path and an image link to a missing file are refused with the same texts", async () => {
  const workspace = workspaceWith(FILES);
  const absolute = path.join(workspace.docs, "a.sketch");
  const { html } = await renderWithKinds(`\`\`\`{sketch} ${absolute}\n\`\`\`\n\n![gone](gone.sketch)\n`, { workspace });
  assert.deepEqual(fileErrors(html), [
    `Sketch file ${absolute} must be a relative path to a local file.`,
    "Sketch file not found: gone.sketch.",
  ]);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-136#S1
test("a file larger than 5 MiB is refused; a file of exactly 5 MiB is read", async () => {
  const limit = 5 * 1024 * 1024;
  const workspace = workspaceWith({});
  fs.writeFileSync(path.join(workspace.docs, "big.sketch"), "x".repeat(limit + 1));
  fs.writeFileSync(path.join(workspace.docs, "exact.sketch"), "x".repeat(limit));
  const { html } = await renderWithKinds("```{sketch} big.sketch\n```\n\n```{sketch} exact.sketch\n```\n", { workspace });
  assert.deepEqual(fileErrors(html), ["Sketch file big.sketch is larger than the 5 MiB preview limit."]);
  assert.equal(diagrams(html).length, 1);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-136#S1
test("in Restricted Mode only the document's folder is read", async () => {
  const workspace = workspaceWith({ "a.sketch": "A" });
  fs.mkdirSync(path.join(workspace.workspaceRoot, "shared"));
  fs.writeFileSync(path.join(workspace.workspaceRoot, "shared", "s.sketch"), "S");
  const text = "```{sketch} ../shared/s.sketch\n```\n\n```{sketch} a.sketch\n```\n";
  const trusted = await renderWithKinds(text, { workspace });
  assert.deepEqual(diagrams(trusted.html).map((element) => textContent(element)), ["S", "A"]);
  const restricted = await renderWithKinds(text, { workspace, trusted: false, documentFolderOnly: true });
  assert.deepEqual(diagrams(restricted.html).map((element) => textContent(element)), ["A"]);
  assert.match(fileErrors(restricted.html)[0] ?? "", /outside the folders the preview reads/u);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-136#S2
test("a file created after a failed render is drawn by the next one, a changed file shows its new text", async () => {
  const workspace = workspaceWith({});
  const first = await renderWithKinds("```{sketch} late.sketch\n```\n", { workspace });
  assert.equal(diagrams(first.html).length, 0);
  assert.deepEqual([...first.result.stage.dependencies], [path.join(workspace.docs, "late.sketch")]);
  fs.writeFileSync(path.join(workspace.docs, "late.sketch"), "one");
  const second = await renderWithKinds("```{sketch} late.sketch\n```\n", { workspace });
  assert.equal(textContent(diagrams(second.html)[0]!), "one");
  fs.writeFileSync(path.join(workspace.docs, "late.sketch"), "two");
  const third = await renderWithKinds("```{sketch} late.sketch\n```\n", { workspace });
  assert.equal(textContent(diagrams(third.html)[0]!), "two");
});

test("a diagram file of an included document is read next to that document", async () => {
  const { html, result, workspace } = await renderWithKinds("```{include} sub/part.md\n```\n", { files: FILES });
  assert.equal(textContent(diagrams(html)[0]!), "INNER");
  assert.ok([...result.stage.dependencies].includes(path.join(workspace.docs, "sub", "inner.sketch")));
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-134#S3
test("the link of a diagram file of an included document leads, from the previewed document, to the file its text was read from", async () => {
  const files = {
    ...FILES,
    "sub/deeper/part.md": "![deep](../inner.sketch)\n\n```{sketch} leaf.sketch\n```\n",
    "sub/deeper/leaf.sketch": "LEAF",
    "sub/up.md": "```{include} deeper/part.md\n```\n",
  };
  const { html } = await renderWithKinds("```{include} sub/part.md\n```\n\n```{include} sub/up.md\n```\n\n```{sketch} a.sketch\n```\n", { files });
  assert.deepEqual(findElements(html, (element) => hasClass(element, "myst-diagram-file")).map((element) => attribute(element, "href")), [
    "sub/inner.sketch",
    "sub/inner.sketch",
    "sub/deeper/leaf.sketch",
    "a.sketch",
  ]);
});

test("a diagram inside a nested container is drawn too", async () => {
  const { html } = await renderWithKinds("````{note}\n```sketch\nn\n```\n````\n\n- item\n\n  ```sketch\n  l\n  ```\n");
  assert.deepEqual(diagrams(html).map((element) => textContent(element)), ["n", "l"]);
});

test("a {figure}'s :width: and :alt: reach the diagram element", async () => {
  const { html } = await renderWithKinds("```{figure} dir/b.sketch\n:width: 40%\n:alt: The alternative\n\nCaption\n```\n", { files: FILES });
  assert.equal(figures(html).length, 1);
  const [diagram] = diagrams(html);
  assert.equal(attribute(diagram!, "data-okf-width"), "40%");
  assert.equal(attribute(diagram!, "data-diagram-alt"), "The alternative");
});

test("a diagram of a {figure}'s body is drawn in the figure's own element, never in a figure of its own", async () => {
  const { html } = await renderWithKinds([
    "````{figure}",
    ":name: fig-body",
    "",
    "```{sketch}",
    ":width: 30%",
    "",
    "inside",
    "```",
    "````",
    "",
  ].join("\n"));
  const all = figures(html);
  assert.equal(all.length, 1);
  assert.equal(attribute(all[0]!, "id"), "fig-body");
  assert.equal(hasClass(all[0]!, "myst-sketch-figure"), true);
  const [diagram] = diagrams(html);
  assert.equal(textContent(diagram!), "inside");
  assert.equal(attribute(diagram!, "data-okf-width"), "30%");
});

test("a diagram with a label of its own inside a {figure} stays a figure of its own", async () => {
  const { html } = await renderWithKinds(
    "````{figure} dir/b.sketch\nCaption\n\n```{sketch}\n:label: inner\n\nx\n```\n````\n",
    { files: FILES },
  );
  assert.deepEqual(figures(html).map((figure) => attribute(figure, "id")), [undefined, "inner"]);
});

test("a diagram directive with a body is drawn in a version admonition and in a raw details block", async () => {
  const { html } = await renderWithKinds([
    "````{versionadded} 1.0",
    "```{sketch}",
    ":width: 20%",
    "",
    "in admonition",
    "```",
    "````",
    "",
    "<details>",
    "<summary>More</summary>",
    "",
    "```{sketch}",
    "in details",
    "```",
    "",
    "</details>",
    "",
    "<details>",
    "<summary>One block</summary>",
    "```{sketch}",
    "in one block",
    "```",
    "</details>",
    "",
  ].join("\n"));
  assert.deepEqual(diagrams(html).map((element) => textContent(element)), ["in admonition", "in details", "in one block"]);
  assert.equal(attribute(diagrams(html)[0]!, "data-okf-width"), "20%");
});

test("a diagram file named in a one-block raw details block says it could not be read; a several-block one reads it", async () => {
  const { html, result } = await renderWithKinds([
    "<details>",
    "<summary>More</summary>",
    "",
    "```{sketch} a.sketch",
    "```",
    "",
    "</details>",
    "",
    "<details>",
    "<summary>One block</summary>",
    "```{sketch} dir/b.sketch",
    "```",
    "</details>",
    "",
  ].join("\n"), { files: FILES });
  assert.deepEqual(diagrams(html).map((element) => textContent(element)), ['{"k":1}'], "the first block is part of the document's tree");
  assert.deepEqual(fileErrors(html), ["Sketch file dir/b.sketch could not be read."]);
  assert.equal(messages(result).filter((message) => /could not be read/u.test(message)).length, 1);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-134#S2
test("the plain image suffixes of a kind render exactly as they do without the kind", async () => {
  const kind = { ...SKETCH_KIND, plainImageSuffixes: [".plain.sketch", ".sketch.svg"] };
  const text = "![a](a.plain.sketch)\n\n![b](a.sketch.svg)\n\n![c](dir/b.sketch.svg){width=50%}\n";
  const base = await renderWithKinds(text, { kinds: [], files: FILES });
  const withKind = await renderWithKinds(text, { kinds: [kind], files: FILES });
  assert.equal(figures(withKind.html).length, 0);
  assert.equal(withKind.result.html, base.result.html);
  assert.deepEqual(messages(withKind.result), messages(base.result));
  assert.deepEqual([...withKind.result.stage.dependencies], [...base.result.stage.dependencies]);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-136#S1
test("the include budget spent before or by the read of a diagram file leaves the text, with one budget warning", async () => {
  const limit = 5 * 1024 * 1024;
  const workspace = workspaceWith({ "after.sketch": "after", "before.sketch": "before" });
  fs.writeFileSync(path.join(workspace.docs, "first.sketch"), "x".repeat(limit));
  fs.writeFileSync(path.join(workspace.docs, "second.sketch"), "x".repeat(limit));
  const text = ["first", "second", "after", "before"].map((name) => "```{sketch} " + name + ".sketch\n```\n").join("\n");
  const { html, result } = await renderWithKinds(text, { workspace });
  assert.equal(diagrams(html).length, 2);
  assert.deepEqual(fileErrors(html), [
    "Sketch file after.sketch was not read: the include budget of this render is exhausted.",
    "Sketch file before.sketch was not read: the include budget of this render is exhausted.",
  ]);
  assert.equal(messages(result).filter((message) => message.startsWith("Include budget exhausted")).length, 1);
  assert.equal(messages(result).filter((message) => /after\.sketch|before\.sketch/u.test(message)).length, 0, "no diagnostic of its own");
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-136#S1
test("a diagram file that is a symbolic link out of the folders is refused", needsSymlinks, async () => {
  const workspace = workspaceWith({});
  const outside = path.join(path.dirname(workspace.workspaceRoot), "secret.sketch");
  fs.writeFileSync(outside, "SECRET");
  fs.symlinkSync(outside, path.join(workspace.docs, "link.sketch"));
  const { html, result } = await renderWithKinds("```{sketch} link.sketch\n```\n", { workspace });
  assert.equal(diagrams(html).length, 0);
  assert.deepEqual(fileErrors(html), [
    "Sketch file link.sketch is outside the folders the preview reads "
      + "(the workspace, or only the document's folder in Restricted Mode).",
  ]);
  assert.equal(messages(result).filter((message) => /outside the folders/u.test(message)).length, 1);
});

test("the kinds of other registered descriptors do not leak into a render without them", async () => {
  const { html } = await renderWithKinds("```sketch\nx\n```\n", { kinds: [{ ...SKETCH_KIND, fences: ["other"] }] });
  assert.equal(figures(html).length, 0);
});
