/**
 * CR-720: the HTML comments that start with an entry of `markdownOkfSchemaStudio.preview.hiddenComments`
 * stay hidden, like a tool comment.
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";

import { renderedPage } from "../../../src/core/comments/inFilePlacement";
import { clearIncrementalRenderCache } from "../../../src/core/render/incrementalRender";
import { renderMyst } from "../../../src/core/render/mystRenderer";
import { createMystRenderContext } from "../../../src/core/render/mystRenderContext";
import { renderPreviewSource, type SourceRenderInput } from "../../../src/core/render/renderPipeline";
import { createNodeFileSystem } from "../../../src/node-services/nodeFileSystem";
import { createWorkerRenderer } from "../../../src/node-services/renderWorker";
import { attribute, findElement, findElements, hasClass, parseHtml, textContent } from "./dom";
import { documentOfChunks } from "./cacheBoundSupport";

const LIST = ["markspec:"];
const DIRECTORY = os.tmpdir();

/** A render context of a document in the temporary folder, with its list of hidden comments. */
function contextOf(hiddenComments?: readonly string[]) {
  return createMystRenderContext({
    documentPath: path.join(DIRECTORY, "doc.md"), workspaceRoot: DIRECTORY, restrictedReads: false,
    ...(hiddenComments ? { hiddenComments } : {}),
  }, createNodeFileSystem());
}

async function render(source: string, hiddenComments: readonly string[] = LIST) {
  const { html } = await renderMyst(source, contextOf(hiddenComments));
  return { html, doc: parseHtml(html) };
}

const chips = (doc: ReturnType<typeof parseHtml>) => findElements(doc, (e) => hasClass(e, "okf-chip"));
const wrappers = (doc: ReturnType<typeof parseHtml>) => findElements(doc, (e) => hasClass(e, "okf-comment"));
const titles = (doc: ReturnType<typeof parseHtml>) => chips(doc).map((chip) => attribute(chip, "title"));
/** The page as the reader sees it: a comment left in the HTML shows nothing. */
const visible = (html: string): string => html.replace(/<!--[\s\S]*?-->/gu, "").replace(/\n+/gu, "\n").trim();

const MARKERS = [
  "<!-- markspec:begin table -->",
  "",
  "A paragraph between the markers.",
  "",
  "<!-- markspec:end -->",
  "<!-- markspec:end-list -->",
  "",
].join("\n");

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-024#S1
test("CR-720 C1: an empty list gives the page of no list, markers as gray chips", async () => {
  const empty = await render(MARKERS, []);
  assert.equal(empty.html, (await renderMyst(MARKERS)).html);
  assert.equal(chips(empty.doc).length, 3, empty.html);
  assert.ok(chips(empty.doc).every((chip) => textContent(chip) === "comment" && !hasClass(chip, "okf-chip--todo")));
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-024#S10
test("CR-720 C2: a listed comment has no chip and no wrapper, wherever it is written", async () => {
  const sources = [
    MARKERS,
    "Text <!-- markspec:begin --> in a paragraph <!-- markspec:end --> goes on.\n",
    "# Title <!-- markspec:x -->\n",
    "- item <!-- markspec:x -->\n",
    "| a |\n| - |\n| b <!-- markspec:x --> |\n",
  ];
  for (const source of sources) {
    const { doc, html } = await render(source);
    assert.equal(chips(doc).length, 0, html);
    assert.equal(wrappers(doc).length, 0, html);
    assert.doesNotMatch(visible(html), /markspec/u, html);
  }
  assert.match((await render(MARKERS)).html, /A paragraph between the markers\./u);
  const beside = await render("a <!-- markspec:begin --> b <!-- a note --> c\n");
  assert.deepEqual(titles(beside.doc), ["a note"], beside.html);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-024#S10
test("CR-720 C3: a listed comment leaves no empty row, like a built-in tool comment", async () => {
  const lines = (first: string, second: string, third: string): string => [
    "# Title", "", first, "", "Paragraph one.", second, "", "- a", "- b", "", third, "Paragraph two.", "",
    "| a |", "| - |", "| b |", "", "<!--", "markspec:end", "-->", "", "Last.", "",
  ].join("\n");
  const listed = await render(lines("<!-- markspec:begin -->", "<!-- markspec:end -->", "<!-- markspec:begin -->"));
  const tool = await render(
    lines("<!-- toc -->", "<!-- /toc -->", "<!-- toc -->").replace("markspec:end\n", "toc\n"),
  );
  assert.equal(visible(listed.html), visible(tool.html));
  assert.equal(wrappers(listed.doc).length, 0, listed.html);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-024#S11
test("CR-720 C4: only a comment that starts with an entry is hidden, as literal text with its case", async () => {
  const source = [
    "<!-- see markspec:begin -->", "", "<!-- MarkSpec:begin -->", "", "<!-- markspec:* -->", "",
    "<!-- markspec:begin -->", "", "<!-- markspec:end-list -->", "",
  ].join("\n");
  const shown = async (list: string[]) => titles((await render(source, list)).doc);
  assert.deepEqual(await shown(["markspec:"]), ["see markspec:begin", "MarkSpec:begin"]);
  assert.deepEqual(await shown(["markspec:*"]), [
    "see markspec:begin", "MarkSpec:begin", "markspec:begin", "markspec:end-list",
  ]);
  assert.deepEqual(await shown(["markspec:end-list"]), [
    "see markspec:begin", "MarkSpec:begin", "markspec:*", "markspec:begin",
  ]);
  // The entry `note ` (normalized: `note`) is a plain prefix.
  assert.equal(chips((await render("<!-- notebook -->\n", ["note"])).doc).length, 0);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-024#S12
test("CR-720 C5: TODO chips and review threads render as with an empty list", async () => {
  const source = [
    "<!-- TODO: cite -->", "", "A TODO in prose and an inline <!-- TODO inline --> one.", "",
    "<!-- THREAD", "Ada (2026-10-16 10:47):", "  first line", "-->", "",
    "Some <!-- COMMENT:t_1:start -->marked words<!-- COMMENT:t_1:end --> here.", "",
    "<!-- COMMENT:t_1:thread", '<comment id="c_1" name="Ada" date="2026-12-03T13:00:00.000Z">', "body",
    "</comment>", "-->", "",
  ].join("\n");
  const list = ["TODO", "THREAD", "COMMENT:"];
  const listed = await render(source, list);
  assert.equal(listed.html, (await render(source, [])).html);
  assert.ok(findElement(listed.doc, (e) => hasClass(e, "okf-chip--thread")), listed.html);
  assert.ok(findElement(listed.doc, (e) => hasClass(e, "okf-chip--todo")), listed.html);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-024#S11
test("CR-720 C6: the built-in tool comments stay hidden whatever the list holds", async () => {
  const source = "<!-- markdownlint-disable MD013 -->\n\n<!-- prettier-ignore -->\n\n<!-- toc -->\n\n<!-- vale off -->\n";
  assert.equal(chips((await render(source)).doc).length, 0);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-024#S10
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-024#S12
test("CR-720 C7: code shows its markers and a marker of an included file is hidden", async (context) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "hidden-comments-"));
  context.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.writeFileSync(path.join(root, "part.md"), "Included.\n\n<!-- markspec:in-include -->\n\n<!-- kept -->\n");
  const source: SourceRenderInput = {
    text: "`<!-- markspec:inline -->`\n\n```text\n<!-- markspec:fenced -->\n```\n\n```{include} part.md\n```\n",
    documentPath: path.join(root, "doc.md"),
    workspaceRoot: root,
    restrictedReads: false,
    hiddenComments: LIST,
  };
  const output = await renderPreviewSource(source, createNodeFileSystem());
  const html = output.html!;
  const doc = parseHtml(html);
  assert.match(textContent(doc), /<!-- markspec:inline -->/u);
  assert.match(textContent(doc), /<!-- markspec:fenced -->/u);
  assert.match(html, /Included\./u);
  assert.deepEqual(titles(doc), ["kept"], html);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-024#S16
test("CR-720 C9: the chunk cache keys on the list of hidden comments", async () => {
  clearIncrementalRenderCache();
  const source = `${documentOfChunks(150)}<!-- markspec:begin -->\n`;
  const listed = await renderMyst(source, contextOf(LIST));
  assert.ok((listed as { htmlChunks?: unknown }).htmlChunks !== undefined, "the document is rendered in chunks");
  assert.equal(chips(parseHtml(listed.html)).length, 0);
  assert.equal(chips(parseHtml((await renderMyst(source, contextOf())).html)).length, 1);
  assert.equal(chips(parseHtml((await renderMyst(source, contextOf(LIST))).html)).length, 0);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-024#S16
test("CR-720 C9: a page held for the placement check keys on the list of hidden comments", async () => {
  const text = "Held <!-- markspec:held --> page.\n";
  assert.equal(chips(parseHtml(await renderedPage(text, contextOf(LIST)))).length, 0);
  assert.equal(chips(parseHtml(await renderedPage(text, contextOf()))).length, 1);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-024#S10
test("CR-720 C14: the list reaches a render in the worker thread", async (context) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "hidden-comments-"));
  context.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const renderer = createWorkerRenderer();
  context.after(() => renderer.dispose());
  const { html } = await renderer.render({
    text: "<!-- markspec:begin -->\n\n<!-- kept -->\n",
    documentPath: path.join(root, "doc.md"),
    workspaceRoot: root,
    restrictedReads: false,
    hiddenComments: LIST,
  });
  assert.deepEqual(titles(parseHtml(html!)), ["kept"], html);
  assert.equal(renderer.stats().workerRenders, 1);
});
