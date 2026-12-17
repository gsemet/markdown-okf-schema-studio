import * as assert from "node:assert/strict";
import * as path from "node:path";
import { test } from "node:test";

import { buildHtmlExport } from "../../../src/core/export/htmlExport";
import { DISALLOWED_HTML_TAGS, isDisallowedHtmlTag } from "../../../src/core/render/disallowedHtml";
import { clearIncrementalRenderCache, INCREMENTAL_MIN_CHARS } from "../../../src/core/render/incrementalRender";
import { renderMyst } from "../../../src/core/render/mystRenderer";
import { rewriteSphinxHtml } from "../../../src/core/security/html-sanitizer";
import { ResourcePolicy } from "../../../src/core/security/resource-policy";
import { createNodeFileSystem } from "../../../src/node-services/nodeFileSystem";
import { findElements, parseHtml, textContent, type HtmlElement } from "./dom";

const workspaceRoot = path.resolve(__dirname, "../../../../../..");
const NAMES = ["title", "textarea", "style", "xmp", "iframe", "noembed", "noframes", "script", "plaintext"];

/** The page the reader gets: the rendered HTML after the sanitizer. */
function finalPage(html: string): string {
  return rewriteSphinxHtml(html, {
    outputRoot: workspaceRoot,
    policy: new ResourcePolicy(createNodeFileSystem(), []),
    nonce: "unit-nonce",
    resolveResource: () => undefined,
    resolveNavigation: () => ({ kind: "blocked" }),
  }).html;
}

function disallowedElements(html: string): HtmlElement[] {
  return findElements(parseHtml(html), (element) => NAMES.includes(element.tagName) && !isInsideHead(element));
}

function isInsideHead(element: HtmlElement): boolean {
  return element.tagName === "title" && element.parentNode?.nodeName === "head";
}

/** The page holds no such element, no event attribute and no script URL. */
function assertSafe(html: string, context: string): void {
  const document = parseHtml(html);
  assert.deepEqual(disallowedElements(html).map((e) => e.tagName), [], `${context}: an element is left`);
  const unsafe = findElements(document, (element) =>
    element.attrs.some((attr) => /^on/iu.test(attr.name) || /^\s*(?:javascript|vbscript):/iu.test(attr.value)));
  assert.deepEqual(unsafe.map((e) => e.tagName), [], `${context}: an unsafe attribute is left`);
}

async function shown(source: string, context = source): Promise<string> {
  const { html } = await renderMyst(source);
  const page = finalPage(html);
  assertSafe(html, `${context} (rendered)`);
  assertSafe(page, `${context} (final)`);
  return page;
}

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-012#S7
test("the shared list holds the nine names of the GFM tagfilter", () => {
  assert.deepEqual([...DISALLOWED_HTML_TAGS].sort(), [...NAMES].sort());
  for (const name of NAMES) assert.ok(isDisallowedHtmlTag(name) && isDisallowedHtmlTag(name.toUpperCase()), name);
  for (const name of ["object", "embed", "svg", "div", "details"]) assert.equal(isDisallowedHtmlTag(name), false, name);
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-012#S7
test("each of the nine tags is shown as text alone in a block, in a sentence and in nested form", async () => {
  for (const name of NAMES) {
    const alone = await shown(`Before\n\n<${name}>T</${name}>\n\nAfter\n`);
    assert.ok(textContent(parseHtml(alone)).includes(`<${name}>T</${name}>`), `${name} alone: ${alone}`);
    assert.match(textContent(parseHtml(alone)), /Before[\s\S]*After/u);

    const lines = await shown(`Before\n\n<${name}>\nT\n</${name}>\n\nAfter\n`);
    assert.ok(textContent(parseHtml(lines)).includes(`<${name}>`), `${name} on lines: ${lines}`);
    assert.ok(textContent(parseHtml(lines)).includes("After"), `${name} on lines swallowed the rest: ${lines}`);

    const sentence = await shown(`a <${name}>T</${name}> b\n`);
    assert.ok(textContent(parseHtml(sentence)).includes(`a <${name}>T</${name}> b`), `${name} in a sentence: ${sentence}`);

    const nested = await shown(`a <${name}><${name}>T</${name}></${name}> b\n`);
    assert.ok(textContent(parseHtml(nested)).includes(`<${name}><${name}>T</${name}></${name}>`), `${name} nested: ${nested}`);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-012#S7
test("mixed case, attributes and a lone unclosed tag are shown as text and keep the text after them", async () => {
  for (const name of NAMES) {
    const upper = name.toUpperCase();
    const mixed = await shown(`x <${upper}>T</${upper}> y\n`);
    assert.ok(textContent(parseHtml(mixed)).includes(`<${upper}>T</${upper}>`), mixed);

    const attributes = await shown(`x <${name} onclick="alert(1)" src="javascript:alert(1)">T</${name}> y\n`);
    assert.ok(textContent(parseHtml(attributes)).includes(`<${name} onclick="alert(1)"`), attributes);

    const unclosed = await shown(`first <${name}> kept\n\nsecond paragraph stays\n`);
    assert.match(textContent(parseHtml(unclosed)), /first[\s\S]*kept[\s\S]*second paragraph stays/u, `${name} unclosed: ${unclosed}`);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-012#S7
test("the nine tags are shown as text in a details element and in an included file", async () => {
  for (const name of NAMES) {
    const details = await shown(`<details>\n<summary>S</summary>\n\nbody <${name}>T</${name}> end\n\n</details>\n`);
    assert.ok(textContent(parseHtml(details)).includes(`<${name}>T</${name}> end`), `${name} in details: ${details}`);

    const { html } = await renderMyst("```{include} part.md\n```\n", {
      sourcePath: "/virtual/main.md",
      resolveInclude: (request) => (request === "part.md"
        ? { path: "/virtual/part.md", source: `Included <${name}>T</${name}> text.\n` }
        : undefined),
    });
    const page = finalPage(html);
    assertSafe(page, `${name} included`);
    assert.ok(textContent(parseHtml(page)).includes(`<${name}>T</${name}> text.`), `${name} included: ${page}`);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-017#S5
test("the nine tags are shown as text in a raw table cell and the rest of the table stays", async () => {
  for (const name of NAMES) {
    const page = await shown(
      `<table><tr><th>H</th></tr><tr><td>a <${name}>T</${name}> b</td></tr><tr><td>next row</td></tr></table>\n`,
    );
    const text = textContent(parseHtml(page));
    assert.ok(text.includes(`<${name}>T</${name}>`), `${name} in a cell: ${page}`);
    assert.ok(text.includes("next row"), `${name} dropped the next row: ${page}`);
    assert.equal(findElements(parseHtml(page), (e) => e.tagName === "td").length, 2, `${name}: ${page}`);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-012#S7
test("the other refused elements are still removed with their content", async () => {
  for (const name of ["object", "embed", "noscript", "template", "math", "frameset", "applet"]) {
    const html = (await renderMyst(`a\n\n<${name}>\nSECRET\n</${name}>\n\nb\n`)).html;
    assert.doesNotMatch(finalPage(html), /SECRET/u, name);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-012#S7
test("the shown tags keep their source line and the HTML export holds no such element", async () => {
  const { html } = await renderMyst("one\n\n<script>alert(1)</script>\n\nthree\n");
  assert.match(html, /<p[^>]*data-line="3"[^>]*>&#x3C;script>alert\(1\)&#x3C;\/script><\/p>/u);
  const page = finalPage(html);
  const exported = buildHtmlExport(
    {
      contentHtml: `<main id="sphinx-myst-preview-content">${page}</main>`,
      rootAttributes: { "data-sphinx-preview-theme": "2", "data-sphinx-preview-width": "fixed" },
      tokens: {},
      mathStyles: "",
      shownTabs: [],
    },
    { stem: "notes", maxContentWidth: 900, imageData: () => undefined },
  ).html;
  const body = exported.slice(exported.indexOf("<body"));
  assert.doesNotMatch(body, /<script/iu);
  assert.match(body, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/u);
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-012#S7
test("an incremental update of a large document shows the tags as text, as a whole render does", async () => {
  clearIncrementalRenderCache();
  const section = (index: number, extra = ""): string =>
    `## Section ${index}\n\n${"Some prose to fill the section. ".repeat(12)}${extra}\n\n`;
  const build = (extra: string): string => {
    let text = "";
    for (let index = 1; text.length < INCREMENTAL_MIN_CHARS * 2; index += 1) text += section(index, index === 5 ? extra : "");
    return text;
  };
  const first = build("a <script>T</script> b");
  const second = build("a <script>T</script> b and <style>x</style>");
  for (const source of [first, second]) {
    const { html } = await renderMyst(source);
    assertSafe(finalPage(html), "incremental");
    assert.ok(textContent(parseHtml(html)).includes("a <script>T</script> b"));
  }
  clearIncrementalRenderCache();
  const whole = await renderMyst(second);
  assert.ok(textContent(parseHtml(whole.html)).includes("<style>x</style>"));
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-012#S7
test("100 000 characters of unclosed tags stay linear: under 3 seconds", async () => {
  for (const unit of ["<script>", "<script ", "<xmp>x ", "</title>", "<textarea a=\"b"]) {
    const source = `${unit.repeat(Math.ceil(100_000 / unit.length))}\n`;
    const started = Date.now();
    await renderMyst(source);
    assert.ok(Date.now() - started < 3000, `${unit} took ${Date.now() - started} ms`);
    const table = `<table><tr><td>${source}</td></tr></table>\n`;
    const tableStarted = Date.now();
    await renderMyst(table);
    assert.ok(Date.now() - tableStarted < 3000, `${unit} in a table took ${Date.now() - tableStarted} ms`);
  }
});
