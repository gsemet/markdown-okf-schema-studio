import * as assert from "node:assert/strict";
import * as path from "node:path";
import { test } from "node:test";

import { renderMyst } from "../../../src/core/render/mystRenderer";
import { rewriteSphinxHtml } from "../../../src/core/security/html-sanitizer";
import { ResourcePolicy } from "../../../src/core/security/resource-policy";
import {
  attribute,
  findElement,
  findElements,
  hasClass,
  parseHtml,
  textContent,
  type HtmlElement,
} from "./dom";
import { createNodeFileSystem } from "../../../src/node-services/nodeFileSystem";

const workspaceRoot = path.resolve(__dirname, "../../../../../..");

function checkboxes(html: string): HtmlElement[] {
  return findElements(parseHtml(html), (element) =>
    element.tagName === "input" && hasClass(element, "myst-checkbox"));
}

function position(element: HtmlElement): string {
  return `${attribute(element, "data-myst-checkbox-line")}:${attribute(element, "data-myst-checkbox-column")}`
    + `:${attribute(element, "checked") !== undefined ? "x" : " "}`;
}

// @tests_req SwRS-MDOKFSTUDIO-GFM-016#S3
// @tests_req SwRS-MDOKFSTUDIO-MDEXT-002#S1
test("task lists, paragraphs and table cells render interactive checkboxes mapped to the source", async () => {
  const source = [
    "---",
    "title: Tasks",
    "---",
    "- [ ] open task",
    "- [x] done task",
    "  - [X] nested task",
    "",
    "Inline [ ] box and *[x] emphasised*.",
    "",
    "| Task | Done |",
    "|------|------|",
    "| Ship | [x] |",
    "| Test | [ ] |",
    "",
    "> 1. [ ] quoted ordered task",
    "",
  ].join("\n");
  const { html } = await renderMyst(source);
  assert.deepEqual(checkboxes(html).map(position), [
    "4:2: ", "5:2:x", "6:4:x", "8:7: ", "8:20:x", "12:9:x", "13:9: ", "15:5: ",
  ]);
  const document = parseHtml(html);
  const items = findElements(document, (element) => element.tagName === "li");
  assert.ok(items.slice(0, 3).every((item) => hasClass(item, "task-list-item")));
  const lists = findElements(document, (element) => element.tagName === "ul" || element.tagName === "ol");
  assert.ok(lists.every((list) => hasClass(list, "contains-task-list")));
  assert.equal(findElements(document, (element) =>
    element.tagName === "input" && attribute(element, "disabled") !== undefined).length, 0,
  "the parser's read-only task checkboxes are replaced");
  const firstItem = findElement(document, (element) => element.tagName === "p" && attribute(element, "data-line") === "4");
  assert.ok(firstItem);
  assert.equal(textContent(firstItem), " open task");
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-016#S2
// @tests_req SwRS-MDOKFSTUDIO-MDEXT-002#S2
test("CRLF documents keep exact columns", async () => {
  const source = "Before\r\n\r\n| a [ ] | [x] |\r\n|---|---|\r\n| [ ] | b |\r\n\r\n- [ ] listed\r\n- [x] done\r\n";
  for (const text of [source, source.replaceAll("\r\n", "\n")]) {
    const { html } = await renderMyst(text);
    assert.deepEqual(checkboxes(html).map(position), ["3:4: ", "3:10:x", "5:2: ", "7:2: ", "8:2:x"]);
  }
});

// Raw HTML blocks are dropped by the writer; the case only checks that no placeholder leaks.
// @tests_req SwRS-MDOKFSTUDIO-MDEXT-002#S3
test("markers stay literal in code, math, diagrams, links, headings, directive arguments and raw HTML", async () => {
  const source = [
    "# Heading [ ]",
    "",
    "`[ ]` and [label [x] text](target.md) and [x](https://example.com) and $a[x]b$.",
    "",
    "```text",
    "- [ ] fenced",
    "```",
    "",
    "```mermaid",
    "flowchart LR",
    "  A[x] --> B[ ]",
    "```",
    "",
    "<div>[ ] raw</div>",
    "",
    ":::{figure} plan[ ].png",
    "A caption.",
    ":::",
    "",
  ].join("\n");
  const { html } = await renderMyst(source);
  assert.deepEqual(checkboxes(html), []);
  assert.match(html, /Heading \[ \]/u);
  assert.match(html, /<code>\[ \]<\/code>/u);
  assert.match(html, />label \[x\] text<\/a>/u);
  assert.match(html, /- \[ \] fenced/u);
  assert.match(html, /A\[x\] --(?:>|&gt;) B\[ \]/u);
  assert.match(html, /a\[x\]b/u);
  assert.match(html, /<img src="plan\[ \]\.png"/u);
  assert.doesNotMatch(html, /[-]/u, "no placeholder may leak into the output");
});

test("markers inside directives and their titles become checkboxes", async () => {
  const { html } = await renderMyst(":::{note} Plan [ ]\n- [x] inside\n:::\n");
  assert.deepEqual(checkboxes(html).map(position), ["1:15: ", "2:2:x"]);
});

// @tests_req SwRS-MDOKFSTUDIO-MDEXT-002#S4
test("a defined [x] reference label renders [x] as a link and [ ] as a checkbox", async () => {
  const { html } = await renderMyst("See [x] and [ ].\n\n[x]: https://example.com\n");
  assert.deepEqual(checkboxes(html).map(position), ["1:12: "]);
  const links = findElements(parseHtml(html), (element) => element.tagName === "a");
  assert.deepEqual(links.map((link) => [attribute(link, "href"), textContent(link)]), [["https://example.com", "x"]]);
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-016#S6
// @tests_req SwRS-MDOKFSTUDIO-MDEXT-002#S5
test("the webview sanitizer keeps checkbox inputs and their source attributes", async () => {
  const { html } = await renderMyst("- [x] keep me\n- [ ] and me\n");
  const rewritten = rewriteSphinxHtml(html, {
    outputRoot: workspaceRoot,
    policy: new ResourcePolicy(createNodeFileSystem(), []),
    nonce: "unit-nonce",
    resolveResource: () => undefined,
    resolveNavigation: () => ({ kind: "blocked" }),
  });
  const [checkbox] = checkboxes(rewritten.html);
  assert.ok(checkbox, "the sanitizer removed the checkbox");
  assert.equal(attribute(checkbox, "type"), "checkbox");
  assert.deepEqual(checkboxes(rewritten.html).map(position), ["1:2:x", "2:2: "]);
});
